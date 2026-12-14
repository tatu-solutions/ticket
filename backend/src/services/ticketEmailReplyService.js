import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { Comment, Attachment, Organization, OrganizationUser, ClientUser, User } from '../modules/models/index.js';
import emailRouterService from './emailRouterService.js';
import { sendTenantEmail } from './tenantEmailService.js';
import { resolveTenantEmailTemplate, renderEmailTemplate } from './emailTemplateService.js';
import { escapeHtml, formatSafeHtmlText } from '../utils/emailInboundUtils.js';
import {
  formatTicketStatus,
  formatTicketPriority,
  renderBadgePill,
  formatEmailDate,
  formatFileSize,
  resolveOrganizationLogoUrl,
  sanitizeBrandColor,
  buildTicketMetadataCardHtml,
  loadTicketEmailContext,
} from './emailLayoutBuilder.js';
import logger from '../config/logger.js';

const MAX_OUTBOUND_ATTACHMENTS_BYTES = 10 * 1024 * 1024; // 10 MB total por email

/**
 * Resolve o email e nome do solicitante de um ticket (suportando requester polimórfico + legado).
 */
const resolveTicketRequester = async (ticket, explicitRequester = null) => {
  if (explicitRequester?.email) {
    return {
      name: explicitRequester.name || 'Cliente',
      email: explicitRequester.email,
      type: ticket.requesterType || 'client',
    };
  }

  if (ticket.requesterType === 'client' && ticket.requesterClientUserId) {
    const cu = await ClientUser.findByPk(ticket.requesterClientUserId, { attributes: ['id', 'name', 'email'] });
    if (cu?.email) return { name: cu.name, email: cu.email, type: 'client' };
  }

  if (ticket.requesterType === 'organization' && ticket.requesterOrgUserId) {
    const ou = await OrganizationUser.findByPk(ticket.requesterOrgUserId, { attributes: ['id', 'name', 'email'] });
    if (ou?.email) return { name: ou.name, email: ou.email, type: 'organization' };
  }

  if (ticket.requesterUserId || ticket.requesterId) {
    const u = await User.findByPk(ticket.requesterUserId || ticket.requesterId, { attributes: ['id', 'name', 'email'] });
    if (u?.email) return { name: u.name, email: u.email, type: 'provider' };
  }

  return null;
};

/**
 * Carrega anexos seguros de um comentário (limitado a 10 MB no total) para envio por email.
 */
const loadCommentAttachmentsForEmail = async (commentId) => {
  if (!commentId) return [];
  try {
    const records = await Attachment.findAll({
      where: { commentId },
      attributes: ['id', 'filename', 'originalName', 'mimetype', 'size', 'path'],
    });

    const attachments = [];
    let totalBytes = 0;

    for (const rec of records) {
      if (!rec.path || !fs.existsSync(rec.path)) continue;
      const fileSize = Number(rec.size) || fs.statSync(rec.path).size || 0;
      if (totalBytes + fileSize > MAX_OUTBOUND_ATTACHMENTS_BYTES) {
        logger.warn(`Anexo omitido do email por exceder limite de 10 MB: ${rec.originalName || rec.filename}`);
        continue;
      }
      totalBytes += fileSize;
      attachments.push({
        filename: rec.originalName || rec.filename,
        path: rec.path,
        contentType: rec.mimetype || 'application/octet-stream',
        size: fileSize,
      });
    }

    return attachments;
  } catch (error) {
    logger.warn('Não foi possível carregar anexos do comentário para envio por email:', error.message);
    return [];
  }
};

/**
 * Envia email de confirmação de abertura de ticket criado pelo Portal com Message-ID RFC 5322
 * e Reply-To da unidade organizacional, permitindo responder diretamente por email.
 */
export const sendTicketCreatedConfirmationEmail = async ({ ticket, requester: explicitRequester = null }) => {
  try {
    if (!ticket) return { skipped: true, reason: 'missing_ticket' };

    const requester = await resolveTicketRequester(ticket, explicitRequester);
    if (!requester?.email) {
      return { skipped: true, reason: 'requester_email_missing' };
    }

    const [org, replyToUnitEmail] = await Promise.all([
      Organization.findByPk(ticket.organizationId, { attributes: ['id', 'name', 'slug', 'logo', 'primaryColor', 'settings'] }),
      emailRouterService.getTicketReplyToAddress(ticket),
    ]);

    const emailConfig = org?.settings?.email || {};
    if (emailConfig.autoReplyEnabled === false) {
      return { skipped: true, reason: 'auto_reply_disabled' };
    }

    const ctx = await loadTicketEmailContext(ticket, { organization: org });
    const domain = org?.slug ? `${org.slug}.tdesk.local` : 't-desk.com';
    const messageId = `<ticket-created-${ticket.ticketNumber}-${uuidv4()}@${domain}>`;
    const portalBaseUrl = (
      requester.type === 'client'
        ? (process.env.CLIENT_PORTAL_URL || 'https://tdesk-cliente.tatusolutions.com')
        : (process.env.ORGANIZATION_PORTAL_URL || 'https://tdesk-organizacao.tatusolutions.com')
    ).replace(/\/+$/, '');

    const orgName = ctx.organizationName;
    const primaryColor = sanitizeBrandColor(ctx.primaryColor);
    const logoUrl = resolveOrganizationLogoUrl(ctx.logoUrl);
    const organizationHeader = logoUrl
      ? `<img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(orgName)}" style="max-height:34px;max-width:170px;display:block;border:0;" />`
      : escapeHtml(orgName);

    const tpl = await resolveTenantEmailTemplate('auto_response', {
      organizationId: ticket.organizationId,
      organization: org,
    });

    const statusMeta = formatTicketStatus(ticket.status);
    const priorityMeta = formatTicketPriority(ticket.priority);
    const unitDisplay = [ctx.directionName, ctx.departmentName, ctx.sectionName].filter(Boolean).join(' › ');
    const createdAtStr = formatEmailDate(ticket.createdAt || new Date(), ctx.timezone);

    const extraRows = [];
    if (unitDisplay) {
      extraRows.push(`<tr><td style="padding:9px 14px;width:130px;font-size:12px;font-weight:600;color:#6b7280;text-transform:uppercase;border-top:1px solid #e5e7eb;">Unidade</td><td style="padding:9px 14px;font-size:14px;color:#1f2937;border-top:1px solid #e5e7eb;">${escapeHtml(unitDisplay)}</td></tr>`);
    }
    if (ctx.categoryName) {
      extraRows.push(`<tr><td style="padding:9px 14px;width:130px;font-size:12px;font-weight:600;color:#6b7280;text-transform:uppercase;border-top:1px solid #e5e7eb;">Categoria</td><td style="padding:9px 14px;font-size:14px;color:#1f2937;border-top:1px solid #e5e7eb;">${escapeHtml(ctx.categoryName)}</td></tr>`);
    }
    if (createdAtStr) {
      extraRows.push(`<tr><td style="padding:9px 14px;width:130px;font-size:12px;font-weight:600;color:#6b7280;text-transform:uppercase;border-top:1px solid #e5e7eb;">Aberto em</td><td style="padding:9px 14px;font-size:14px;color:#1f2937;border-top:1px solid #e5e7eb;">${escapeHtml(createdAtStr)}</td></tr>`);
    }

    const subjectVars = {
      ticketNumber: ticket.ticketNumber,
      subject: ticket.subject,
      status: statusMeta.label,
      priority: priorityMeta.label,
      requesterName: requester.name || 'Cliente',
      unitName: unitDisplay,
      createdAt: createdAtStr,
      organizationName: orgName,
    };
    const htmlVars = {
      ticketNumber: escapeHtml(ticket.ticketNumber),
      ticketId: ticket.id,
      subject: escapeHtml(ticket.subject),
      status: renderBadgePill(statusMeta.label, statusMeta),
      priority: renderBadgePill(priorityMeta.label, priorityMeta),
      requesterName: escapeHtml(requester.name || 'Cliente'),
      unitName: escapeHtml(unitDisplay),
      createdAt: escapeHtml(createdAtStr),
      organizationName: escapeHtml(orgName),
      organizationHeader,
      extraMetadataRows: extraRows.join(''),
      primaryColor,
      portalUrl: portalBaseUrl,
    };

    const result = await sendTenantEmail({
      organizationId: ticket.organizationId,
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      to: requester.email,
      replyTo: replyToUnitEmail || undefined,
      subject: renderEmailTemplate(tpl.subject, subjectVars),
      headers: {
        'Message-ID': messageId,
        'Auto-Submitted': 'auto-replied',
        'X-TDesk-Auto-Generated': 'true',
        'X-TDesk-Ticket-Number': ticket.ticketNumber,
        'X-TDesk-Ticket-ID': ticket.id,
      },
      html: renderEmailTemplate(tpl.html, htmlVars),
      text: `Olá ${requester.name || 'Cliente'},\n\nRecebemos a sua solicitação e criámos o ticket #${ticket.ticketNumber}: ${ticket.subject}.\nEstado: ${statusMeta.label} | Prioridade: ${priorityMeta.label}\nAcompanhe no portal: ${portalBaseUrl}/tickets/${ticket.id}\n\nPode responder diretamente a este email para adicionar informações.`,
    });

    return { ...result, messageId };
  } catch (error) {
    logger.error('Erro ao enviar email de confirmação de ticket criado:', error);
    return { success: false, error: error.message };
  }
};

/**
 * Envia email de resposta pública quando um agente/staff responde a um ticket no portal,
 * com cabeçalhos RFC 5322 (Message-ID, In-Reply-To, References), anexos e Reply-To da unidade organizacional.
 */
export const sendTicketPublicReplyEmail = async ({
  ticket,
  comment,
  authorName,
  authorEmail,
  authorType,
  attachments: explicitAttachments = null,
}) => {
  try {
    // Nunca enviar notas internas para o solicitante
    if (!ticket || !comment || comment.isInternal) {
      return { skipped: true, reason: 'internal_comment' };
    }

    // Apenas disparar email de resposta ao solicitante quando a resposta vem da equipa técnica/organização
    if (authorType === 'client') {
      return { skipped: true, reason: 'client_comment' };
    }

    const requester = await resolveTicketRequester(ticket);
    if (!requester?.email) {
      return { skipped: true, reason: 'requester_email_missing' };
    }

    // Não enviar para o próprio autor se o agente respondeu ao seu próprio ticket
    if (authorEmail && requester.email.toLowerCase() === authorEmail.toLowerCase()) {
      return { skipped: true, reason: 'self_reply' };
    }

    const [org, replyToUnitEmail, previousComments, dbAttachments] = await Promise.all([
      Organization.findByPk(ticket.organizationId, { attributes: ['id', 'name', 'slug', 'logo', 'primaryColor', 'settings'] }),
      emailRouterService.getTicketReplyToAddress(ticket),
      Comment.findAll({
        where: { ticketId: ticket.id },
        attributes: ['id', 'emailMessageId'],
        order: [['createdAt', 'ASC']],
      }),
      explicitAttachments ? Promise.resolve(explicitAttachments) : loadCommentAttachmentsForEmail(comment.id),
    ]);

    const ctx = await loadTicketEmailContext(ticket, { organization: org });
    const references = previousComments
      .map((c) => c.emailMessageId)
      .filter((mid) => Boolean(mid) && mid !== comment.emailMessageId);

    const lastMessageId = references.length > 0 ? references[references.length - 1] : null;
    const domain = org?.slug ? `${org.slug}.tdesk.local` : 't-desk.com';
    const newMessageId = `<ticket-${ticket.ticketNumber}-${uuidv4()}@${domain}>`;

    const portalBaseUrl = (
      requester.type === 'client'
        ? (process.env.CLIENT_PORTAL_URL || 'https://tdesk-cliente.tatusolutions.com')
        : (process.env.ORGANIZATION_PORTAL_URL || 'https://tdesk-organizacao.tatusolutions.com')
    ).replace(/\/+$/, '');

    const ticketUrl = `${portalBaseUrl}/tickets/${ticket.id}`;
    const orgName = ctx.organizationName;
    const primaryColor = sanitizeBrandColor(ctx.primaryColor);
    const logoUrl = resolveOrganizationLogoUrl(ctx.logoUrl);
    const organizationHeader = logoUrl
      ? `<img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(orgName)}" style="max-height:34px;max-width:170px;display:block;border:0;" />`
      : escapeHtml(orgName);

    const statusMeta = formatTicketStatus(ticket.status);
    const priorityMeta = formatTicketPriority(ticket.priority);

    const attachmentsNotice =
      dbAttachments.length > 0
        ? `<div style="margin-top:12px;padding-top:10px;border-top:1px dashed #cbd5e1;font-size:12px;color:#475569;">📎 <strong>Anexos (${dbAttachments.length}):</strong> ${dbAttachments
            .map((a) => {
              const sizeStr = formatFileSize(a.size);
              return sizeStr ? `${escapeHtml(a.filename)} (${escapeHtml(sizeStr)})` : escapeHtml(a.filename);
            })
            .join(' • ')}</div>`
        : '';
    const escapedContent = `${formatSafeHtmlText(comment.content || '')}${attachmentsNotice}`;
    const metadataCardHtml = buildTicketMetadataCardHtml(ticket, {
      ...ctx,
      requesterName: requester.name || ctx.requesterName,
    });

    const headers = {
      'Message-ID': newMessageId,
      'X-TDesk-Ticket-Number': ticket.ticketNumber,
      'X-TDesk-Ticket-ID': ticket.id,
    };
    if (lastMessageId) {
      headers['In-Reply-To'] = lastMessageId;
      headers['References'] = references.join(' ');
    }

    const tpl = await resolveTenantEmailTemplate('ticket_reply', {
      organizationId: ticket.organizationId,
      organization: org,
    });

    const subjectVars = {
      ticketNumber: ticket.ticketNumber,
      subject: ticket.subject,
      status: statusMeta.label,
      priority: priorityMeta.label,
      requesterName: requester.name || 'Cliente',
      authorName: authorName || 'Equipa de Suporte',
      organizationName: orgName,
    };

    const htmlVars = {
      ticketNumber: escapeHtml(ticket.ticketNumber),
      subject: escapeHtml(ticket.subject),
      status: escapeHtml(statusMeta.label),
      priority: renderBadgePill(priorityMeta.label, priorityMeta),
      requesterName: escapeHtml(requester.name || 'Cliente'),
      authorName: escapeHtml(authorName || 'Equipa de Suporte'),
      messageHtml: escapedContent,
      metadataCardHtml,
      organizationName: escapeHtml(orgName),
      organizationHeader,
      primaryColor,
      ticketUrl,
    };

    const result = await sendTenantEmail({
      organizationId: ticket.organizationId,
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      to: requester.email,
      replyTo: replyToUnitEmail || undefined,
      subject: renderEmailTemplate(tpl.subject, subjectVars),
      headers,
      attachments: dbAttachments,
      html: renderEmailTemplate(tpl.html, htmlVars),
      text: `${authorName || 'Equipa de Suporte'} respondeu ao ticket #${ticket.ticketNumber} (${ticket.subject}):\n\n${comment.content}\n\nEstado: ${statusMeta.label} | Prioridade: ${priorityMeta.label}\nVer no portal: ${ticketUrl}`,
    });

    // Guardar o Message-ID gerado no comentário para garantir threading quando o cliente responder
    if (result.success && comment.update) {
      await comment.update({ emailMessageId: newMessageId }).catch(() => {});
    }

    return result;
  } catch (error) {
    logger.error('Erro ao enviar email de resposta pública do ticket:', error);
    return { success: false, error: error.message };
  }
};

export default {
  sendTicketCreatedConfirmationEmail,
  sendTicketPublicReplyEmail,
};
