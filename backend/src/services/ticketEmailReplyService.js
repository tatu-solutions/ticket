import { v4 as uuidv4 } from 'uuid';
import { Comment, Organization, OrganizationUser, ClientUser, User } from '../modules/models/index.js';
import emailRouterService from './emailRouterService.js';
import { sendTenantEmail } from './tenantEmailService.js';
import { resolveTenantEmailTemplate, renderEmailTemplate } from './emailTemplateService.js';
import { escapeHtml, formatSafeHtmlText } from '../utils/emailInboundUtils.js';
import logger from '../config/logger.js';

/**
 * Resolve o email e nome do solicitante de um ticket (suportando requester polimórfico + legado).
 */
const resolveTicketRequester = async (ticket) => {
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
 * Envia email de resposta pública quando um agente/staff responde a um ticket no portal,
 * com cabeçalhos RFC 5322 (Message-ID, In-Reply-To, References) e Reply-To da unidade organizacional.
 */
export const sendTicketPublicReplyEmail = async ({ ticket, comment, authorName, authorEmail, authorType }) => {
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

    const [org, replyToUnitEmail, previousComments] = await Promise.all([
      Organization.findByPk(ticket.organizationId, { attributes: ['id', 'name', 'slug', 'primaryColor', 'settings'] }),
      emailRouterService.getTicketReplyToAddress(ticket),
      Comment.findAll({
        where: { ticketId: ticket.id },
        attributes: ['id', 'emailMessageId'],
        order: [['createdAt', 'ASC']],
      }),
    ]);

    const references = previousComments
      .map((c) => c.emailMessageId)
      .filter((mid) => Boolean(mid) && mid !== comment.emailMessageId);

    const lastMessageId = references.length > 0 ? references[references.length - 1] : null;
    const domain = (org?.slug ? `${org.slug}.tdesk.local` : 't-desk.com');
    const newMessageId = `<ticket-${ticket.ticketNumber}-${uuidv4()}@${domain}>`;

    const portalBaseUrl =
      requester.type === 'client'
        ? (process.env.CLIENT_PORTAL_URL || 'https://tdesk-cliente.tatusolutions.com')
        : (process.env.ORGANIZATION_PORTAL_URL || 'https://tdesk-organizacao.tatusolutions.com');

    const ticketUrl = `${portalBaseUrl.replace(/\/+$/, '')}/tickets/${ticket.id}`;
    const orgName = org?.name || 'T-Desk';
    const primaryColor = org?.primaryColor || '#2563eb';
    const escapedContent = formatSafeHtmlText(comment.content || '');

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
      requesterName: requester.name || 'Cliente',
      authorName: authorName || 'Equipa de Suporte',
      organizationName: orgName,
    };

    const htmlVars = {
      ticketNumber: escapeHtml(ticket.ticketNumber),
      subject: escapeHtml(ticket.subject),
      requesterName: escapeHtml(requester.name || 'Cliente'),
      authorName: escapeHtml(authorName || 'Equipa de Suporte'),
      messageHtml: escapedContent,
      organizationName: escapeHtml(orgName),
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
      html: renderEmailTemplate(tpl.html, htmlVars),
      text: `${authorName || 'Equipa de Suporte'} respondeu ao ticket #${ticket.ticketNumber}:\n\n${comment.content}\n\nVer no portal: ${ticketUrl}`,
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
  sendTicketPublicReplyEmail,
};
