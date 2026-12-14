import { sendEmail } from '../config/email.js';
import emailRouterService from './emailRouterService.js';
import { escapeHtml } from '../utils/emailInboundUtils.js';
import {
  formatTicketStatus,
  formatTicketPriority,
  renderBadgePill,
  buildTicketMetadataCardHtml,
  buildChangesListHtml,
  buildMessageBlockHtml,
  renderEnterpriseEmail,
  loadTicketEmailContext,
} from './emailLayoutBuilder.js';
import logger from '../config/logger.js';

const getOrgPortalUrl = () =>
  (process.env.ORGANIZATION_PORTAL_URL || process.env.FRONTEND_URL || 'https://tdesk-organizacao.tatusolutions.com').replace(/\/+$/, '');

const getClientPortalUrl = () =>
  (process.env.CLIENT_PORTAL_URL || 'https://tdesk-cliente.tatusolutions.com').replace(/\/+$/, '');

const getBackofficePortalUrl = () =>
  (process.env.BACKOFFICE_PORTAL_URL || 'https://tdesk-backoffice.tatusolutions.com').replace(/\/+$/, '');

const getSaasPortalUrl = () =>
  (process.env.SAAS_PORTAL_URL || 'https://tdesk.tatusolutions.com').replace(/\/+$/, '');

const loadOrgBranding = async (organizationId) => {
  const fallback = {
    organizationName: process.env.SYSTEM_NAME || 'T-Desk',
    primaryColor: '#2563eb',
    logoUrl: null,
  };
  if (!organizationId) return fallback;
  try {
    const { Organization } = await import('../modules/models/index.js');
    const org = await Organization.findByPk(organizationId, {
      attributes: ['id', 'name', 'logo', 'primaryColor'],
    });
    if (!org) return fallback;
    return {
      organizationName: org.name || fallback.organizationName,
      primaryColor: org.primaryColor || fallback.primaryColor,
      logoUrl: org.logo || null,
    };
  } catch {
    return fallback;
  }
};

/**
 * Notificar criação de novo ticket
 */
export const notifyNewTicket = async (ticket, requester, assignee) => {
  try {
    const ticketUrl = `${getOrgPortalUrl()}/tickets/${ticket.id}`;
    const [replyTo, ctx] = await Promise.all([
      emailRouterService.getTicketReplyToAddress(ticket),
      loadTicketEmailContext(ticket),
    ]);

    const priorityMeta = formatTicketPriority(ticket.priority);
    const metadataHtml = buildTicketMetadataCardHtml(ticket, {
      ...ctx,
      requesterName: requester?.name || ctx.requesterName,
      assigneeName: assignee?.name || ctx.assigneeName,
      showUnassigned: true,
    });

    const descriptionHtml = ticket.description
      ? buildMessageBlockHtml({
          authorName: requester?.name || ctx.requesterName || 'Solicitante',
          authorRole: requester?.email || '',
          timestamp: ticket.createdAt || new Date(),
          content: ticket.description,
          accentColor: ctx.primaryColor,
          timezone: ctx.timezone,
        })
      : '';

    const html = renderEnterpriseEmail({
      preheader: `Novo ticket #${ticket.ticketNumber} (${priorityMeta.label}): ${ticket.subject || 'Sem assunto'}`,
      organizationName: ctx.organizationName,
      logoUrl: ctx.logoUrl,
      primaryColor: ctx.primaryColor,
      badgeText: 'Novo Ticket',
      badgeTone: 'info',
      title: `Novo Ticket #${ticket.ticketNumber}`,
      subtitle: ticket.subject || 'Sem assunto',
      greeting: `Olá${assignee?.name ? ` <strong>${escapeHtml(assignee.name)}</strong>` : ''},`,
      introHtml: `Um novo pedido de suporte foi aberto${assignee ? ' e atribuído a si' : ''}:`,
      bodyHtml: descriptionHtml,
      ticketMetadataHtml: metadataHtml,
      ctaLabel: `Abrir Ticket #${ticket.ticketNumber}`,
      ctaUrl: ticketUrl,
      canReplyByEmail: Boolean(replyTo),
      replyToAddress: replyTo || '',
      showReplyAboveLine: Boolean(replyTo),
      footerReason: 'Recebeu este email porque é o responsável ou membro da equipa deste ticket.',
    });

    const recipients = [];
    if (assignee?.email) {
      recipients.push(assignee.email);
    }

    for (const email of recipients) {
      await sendEmail({
        organizationId: ticket.organizationId || null,
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        replyTo: replyTo || undefined,
        to: email,
        subject: `[#${ticket.ticketNumber}] Novo Ticket — ${ticket.subject}`,
        headers: { 'X-TDesk-Auto-Generated': 'true', 'X-TDesk-Ticket-Number': ticket.ticketNumber },
        html,
        text: `Novo ticket #${ticket.ticketNumber}: ${ticket.subject}\nPrioridade: ${priorityMeta.label}\nSolicitante: ${requester?.name || ''} (${requester?.email || ''})\n\nDescrição:\n${ticket.description || ''}\n\nAbrir ticket: ${ticketUrl}`,
      });
    }

    logger.info(`Notificação de novo ticket enviada: #${ticket.ticketNumber}`);
  } catch (error) {
    logger.error('Erro ao enviar notificação de novo ticket:', error);
  }
};

/**
 * Notificar novo comentário
 */
export const notifyNewComment = async (ticket, comment, author, recipients) => {
  try {
    const ticketUrl = `${getOrgPortalUrl()}/tickets/${ticket.id}`;
    const [replyTo, ctx] = await Promise.all([
      emailRouterService.getTicketReplyToAddress(ticket),
      loadTicketEmailContext(ticket),
    ]);

    const commentBlock = buildMessageBlockHtml({
      authorName: author?.name || 'Utilizador',
      timestamp: comment.createdAt || new Date(),
      content: comment.content || '',
      isInternal: Boolean(comment.isInternal),
      accentColor: ctx.primaryColor,
      timezone: ctx.timezone,
    });
    const metadataHtml = buildTicketMetadataCardHtml(ticket, ctx);
    const canReply = !comment.isInternal && Boolean(replyTo);

    const html = renderEnterpriseEmail({
      preheader: `${author?.name || 'Utilizador'} comentou no ticket #${ticket.ticketNumber}: ${String(comment.content || '').slice(0, 90)}`,
      organizationName: ctx.organizationName,
      logoUrl: ctx.logoUrl,
      primaryColor: ctx.primaryColor,
      badgeText: comment.isInternal ? 'Nota Interna' : 'Novo Comentário',
      badgeTone: comment.isInternal ? 'warning' : 'primary',
      title: comment.isInternal
        ? `Nova Nota Interna — #${ticket.ticketNumber}`
        : `Novo Comentário — #${ticket.ticketNumber}`,
      subtitle: ticket.subject || 'Sem assunto',
      greeting: 'Olá,',
      introHtml: `<strong>${escapeHtml(author?.name || 'Um utilizador')}</strong> adicionou ${comment.isInternal ? 'uma nota interna' : 'um comentário'} ao ticket:`,
      bodyHtml: commentBlock,
      ticketMetadataHtml: metadataHtml,
      ctaLabel: `Ver Ticket #${ticket.ticketNumber}`,
      ctaUrl: ticketUrl,
      canReplyByEmail: canReply,
      replyToAddress: replyTo || '',
      showReplyAboveLine: canReply,
      footerReason: comment.isInternal
        ? 'Nota interna visível apenas para membros da equipa.'
        : 'Recebeu este email por estar associado a este ticket.',
    });

    for (const email of recipients) {
      await sendEmail({
        organizationId: ticket.organizationId || null,
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        replyTo: canReply ? replyTo : undefined,
        to: email,
        subject: `[#${ticket.ticketNumber}] ${comment.isInternal ? '🔒 Nota interna' : 'Novo comentário'} — ${ticket.subject || 'Ticket'}`,
        headers: { 'X-TDesk-Auto-Generated': 'true', 'X-TDesk-Ticket-Number': ticket.ticketNumber },
        html,
        text: `${author?.name || 'Utilizador'} comentou no ticket #${ticket.ticketNumber} (${ticket.subject}):\n\n${comment.content}\n\nVer ticket: ${ticketUrl}`,
      });
    }

    logger.info(`Notificação de comentário enviada para ticket #${ticket.ticketNumber}`);
  } catch (error) {
    logger.error('Erro ao enviar notificação de comentário:', error);
  }
};

/**
 * Notificar mudança de status
 */
export const notifyStatusChange = async (ticket, oldStatus, newStatus, changedBy, recipients) => {
  try {
    const ticketUrl = `${getOrgPortalUrl()}/tickets/${ticket.id}`;
    const [replyTo, ctx] = await Promise.all([
      emailRouterService.getTicketReplyToAddress(ticket),
      loadTicketEmailContext(ticket),
    ]);

    const oldMeta = formatTicketStatus(oldStatus);
    const newMeta = formatTicketStatus(newStatus);

    const changesHtml = buildChangesListHtml([
      {
        label: 'Estado',
        fromHtml: renderBadgePill(oldMeta.label, oldMeta),
        toHtml: renderBadgePill(newMeta.label, newMeta),
      },
      ...(changedBy?.name ? [{ label: 'Alterado por', to: changedBy.name }] : []),
    ]);
    const metadataHtml = buildTicketMetadataCardHtml({ ...ticket, status: newStatus }, ctx);

    const html = renderEnterpriseEmail({
      preheader: `Estado alterado de ${oldMeta.label} para ${newMeta.label} no ticket #${ticket.ticketNumber}`,
      organizationName: ctx.organizationName,
      logoUrl: ctx.logoUrl,
      primaryColor: ctx.primaryColor,
      badgeText: newMeta.label,
      badgeTone: newStatus === 'resolvido' ? 'success' : 'info',
      title: `Estado Atualizado — #${ticket.ticketNumber}`,
      subtitle: ticket.subject || 'Sem assunto',
      greeting: 'Olá,',
      introHtml: `O estado do ticket foi atualizado${changedBy?.name ? ` por <strong>${escapeHtml(changedBy.name)}</strong>` : ''}:`,
      highlightHtml: changesHtml,
      ticketMetadataHtml: metadataHtml,
      ctaLabel: `Ver Ticket #${ticket.ticketNumber}`,
      ctaUrl: ticketUrl,
      canReplyByEmail: Boolean(replyTo),
      replyToAddress: replyTo || '',
      footerReason: 'Recebeu este email por acompanhar este ticket.',
    });

    for (const email of recipients) {
      await sendEmail({
        organizationId: ticket.organizationId || null,
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        replyTo: replyTo || undefined,
        to: email,
        subject: `[#${ticket.ticketNumber}] Estado: ${newMeta.label} — ${ticket.subject || 'Ticket'}`,
        headers: { 'X-TDesk-Auto-Generated': 'true', 'X-TDesk-Ticket-Number': ticket.ticketNumber },
        html,
        text: `O ticket #${ticket.ticketNumber} (${ticket.subject}) teve o seu estado alterado de ${oldMeta.label} para ${newMeta.label}.\n\nVer ticket: ${ticketUrl}`,
      });
    }

    logger.info(`Notificação de mudança de status enviada para ticket #${ticket.ticketNumber}`);
  } catch (error) {
    logger.error('Erro ao enviar notificação de mudança de status:', error);
  }
};

/**
 * Notificar atribuição de ticket
 */
export const notifyTicketAssignment = async (ticket, assignee, assignedBy) => {
  try {
    if (!assignee?.email) return;

    const ticketUrl = `${getOrgPortalUrl()}/tickets/${ticket.id}`;
    const [replyTo, ctx] = await Promise.all([
      emailRouterService.getTicketReplyToAddress(ticket),
      loadTicketEmailContext(ticket),
    ]);

    const priorityMeta = formatTicketPriority(ticket.priority);
    const changesHtml = buildChangesListHtml([
      { label: 'Responsável', to: assignee.name },
      ...(assignedBy?.name ? [{ label: 'Atribuído por', to: assignedBy.name }] : []),
    ]);
    const descriptionHtml = ticket.description
      ? buildMessageBlockHtml({
          authorName: ctx.requesterName || 'Descrição inicial',
          content: ticket.description,
          accentColor: ctx.primaryColor,
          timezone: ctx.timezone,
        })
      : '';
    const metadataHtml = buildTicketMetadataCardHtml(ticket, {
      ...ctx,
      assigneeName: assignee.name,
    });

    const html = renderEnterpriseEmail({
      preheader: `Ticket #${ticket.ticketNumber} (${priorityMeta.label}) atribuído a si — ${ticket.subject}`,
      organizationName: ctx.organizationName,
      logoUrl: ctx.logoUrl,
      primaryColor: ctx.primaryColor,
      badgeText: 'Atribuído a Si',
      badgeTone: 'primary',
      title: `Ticket Atribuído — #${ticket.ticketNumber}`,
      subtitle: ticket.subject || 'Sem assunto',
      greeting: `Olá <strong>${escapeHtml(assignee.name)}</strong>,`,
      introHtml: `Um ticket foi atribuído a si${assignedBy?.name ? ` por <strong>${escapeHtml(assignedBy.name)}</strong>` : ''}:`,
      highlightHtml: changesHtml,
      bodyHtml: descriptionHtml,
      ticketMetadataHtml: metadataHtml,
      ctaLabel: `Atender Ticket #${ticket.ticketNumber}`,
      ctaUrl: ticketUrl,
      canReplyByEmail: Boolean(replyTo),
      replyToAddress: replyTo || '',
      footerReason: 'Recebeu este email porque este ticket foi atribuído à sua fila.',
    });

    await sendEmail({
      organizationId: ticket.organizationId || null,
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      replyTo: replyTo || undefined,
      to: assignee.email,
      subject: `[#${ticket.ticketNumber}] Ticket atribuído a si — ${ticket.subject || 'Ticket'}`,
      headers: { 'X-TDesk-Auto-Generated': 'true', 'X-TDesk-Ticket-Number': ticket.ticketNumber },
      html,
      text: `O ticket #${ticket.ticketNumber} (${ticket.subject}) foi atribuído a si.\nPrioridade: ${priorityMeta.label}\n\nAbrir ticket: ${ticketUrl}`,
    });

    logger.info(`Notificação de atribuição enviada para ${assignee.email}`);
  } catch (error) {
    logger.error('Erro ao enviar notificação de atribuição:', error);
  }
};

/**
 * Notificar solicitante sobre resposta
 */
export const notifyRequesterResponse = async (ticket, comment, agent) => {
  try {
    if (!ticket.requester?.email || comment.isInternal) return;

    const ticketUrl = `${getClientPortalUrl()}/tickets/${ticket.id}`;
    const [replyTo, ctx] = await Promise.all([
      emailRouterService.getTicketReplyToAddress(ticket),
      loadTicketEmailContext(ticket),
    ]);

    const responseBlock = buildMessageBlockHtml({
      authorName: agent?.name || 'Equipa de Suporte',
      authorRole: 'Suporte',
      timestamp: comment.createdAt || new Date(),
      content: comment.content || '',
      accentColor: ctx.primaryColor,
      timezone: ctx.timezone,
    });
    const metadataHtml = buildTicketMetadataCardHtml(ticket, {
      ...ctx,
      requesterName: ticket.requester.name || ctx.requesterName,
    });

    const html = renderEnterpriseEmail({
      preheader: `${agent?.name || 'Suporte'} respondeu ao seu ticket #${ticket.ticketNumber}: ${String(comment.content || '').slice(0, 90)}`,
      organizationName: ctx.organizationName,
      logoUrl: ctx.logoUrl,
      primaryColor: ctx.primaryColor,
      badgeText: 'Nova Resposta',
      badgeTone: 'primary',
      title: `Nova resposta no Ticket #${ticket.ticketNumber}`,
      subtitle: ticket.subject || 'Sem assunto',
      greeting: `Olá <strong>${escapeHtml(ticket.requester.name || 'Cliente')}</strong>,`,
      introHtml: `<strong>${escapeHtml(agent?.name || 'A nossa equipa')}</strong> respondeu ao seu pedido de suporte:`,
      bodyHtml: responseBlock,
      ticketMetadataHtml: metadataHtml,
      ctaLabel: `Ver Ticket #${ticket.ticketNumber}`,
      ctaUrl: ticketUrl,
      canReplyByEmail: Boolean(replyTo),
      replyToAddress: replyTo || '',
      showReplyAboveLine: Boolean(replyTo),
      footerReason: 'Recebeu este email porque é o solicitante deste ticket.',
    });

    await sendEmail({
      organizationId: ticket.organizationId || null,
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      replyTo: replyTo || undefined,
      to: ticket.requester.email,
      subject: `Re: [#${ticket.ticketNumber}] ${ticket.subject || 'Nova resposta no seu ticket'}`,
      headers: { 'X-TDesk-Auto-Generated': 'true', 'X-TDesk-Ticket-Number': ticket.ticketNumber },
      html,
      text: `Olá ${ticket.requester.name || 'Cliente'},\n\n${agent?.name || 'A equipa de suporte'} respondeu ao ticket #${ticket.ticketNumber} (${ticket.subject}):\n\n${comment.content}\n\nVer ticket: ${ticketUrl}`,
    });

    logger.info(`Notificação de resposta enviada para solicitante: ${ticket.requester.email}`);
  } catch (error) {
    logger.error('Erro ao enviar notificação para solicitante:', error);
  }
};

/**
 * Enviar email de verificação para onboarding SaaS
 */
export const sendEmailVerification = async (email, name, token, organizationName) => {
  try {
    const verificationUrl = `${getSaasPortalUrl()}/onboarding?verify=${encodeURIComponent(token)}&email=${encodeURIComponent(email)}`;

    const codeBoxHtml = `
      <div style="background-color:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:22px;text-align:center;margin:20px 0;">
        <p style="margin:0 0 8px 0;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#64748b;">Código de Verificação</p>
        <p style="margin:0;color:#0f172a;font-size:30px;font-weight:800;letter-spacing:8px;font-family:'Courier New',monospace;">${escapeHtml(token)}</p>
        <p style="margin:10px 0 0 0;color:#64748b;font-size:12px;">Válido por 24 horas</p>
      </div>
      <p style="margin:0;font-size:13px;color:#6b7280;line-height:1.55;">
        Se não solicitou este registo, pode ignorar este email em segurança.
      </p>
    `;

    const html = renderEnterpriseEmail({
      preheader: `Código de verificação ${token} para concluir o registo de ${organizationName}`,
      organizationName: process.env.SYSTEM_NAME || 'T-Desk',
      primaryColor: '#2563eb',
      badgeText: 'Verificação',
      badgeTone: 'info',
      title: 'Verifique o seu email',
      subtitle: `Ativação da organização ${organizationName}`,
      greeting: `Olá <strong>${escapeHtml(name)}</strong>,`,
      introHtml: `Bem-vindo ao <strong>T-Desk</strong>! Para concluir o registo da organização <strong>${escapeHtml(organizationName)}</strong>, introduza o código abaixo ou clique no botão:`,
      bodyHtml: codeBoxHtml,
      ctaLabel: 'Verificar Email Agora',
      ctaUrl: verificationUrl,
      canReplyByEmail: false,
      footerReason: 'Email de segurança gerado durante o onboarding da sua conta.',
    });

    await sendEmail({
      to: email,
      subject: `Verifique o seu email — ${organizationName} | T-Desk`,
      html,
      text: `Código de verificação: ${token}. Use este código ou aceda a ${verificationUrl} para concluir o registo da organização ${organizationName} no T-Desk.`,
    });

    logger.info(`Email de verificação enviado para: ${email} (${organizationName})`);
    return { success: true };
  } catch (error) {
    logger.error('Erro ao enviar email de verificação:', error);
    return { success: false, error: error.message };
  }
};

/**
 * Enviar email de boas-vindas após verificação
 */
export const sendWelcomeEmail = async (email, name, organizationName, portalUrl, _adminPassword, options = {}) => {
  try {
    const safePortalUrl = portalUrl || getOrgPortalUrl();
    const supportEmail = process.env.SUPPORT_EMAIL || process.env.SMTP_FROM || 'suporte@tatusolutions.com';
    const planText = options.planName
      ? `${options.planName}${options.trialDays ? ` (Trial de ${options.trialDays} dias)` : ''}`
      : 'Ativo conforme plano selecionado';

    const bodyHtml = `
      <div style="background-color:#ecfdf5;border:1px solid #a7f3d0;border-left:4px solid #10b981;border-radius:8px;padding:18px;margin:18px 0;">
        <p style="margin:0 0 10px 0;font-size:14px;font-weight:700;color:#065f46;">🚀 Detalhes de Acesso</p>
        <p style="margin:4px 0;font-size:14px;color:#1f2937;"><strong>Portal:</strong> <a href="${escapeHtml(safePortalUrl)}" style="color:#047857;">${escapeHtml(safePortalUrl)}</a></p>
        <p style="margin:4px 0;font-size:14px;color:#1f2937;"><strong>Email:</strong> ${escapeHtml(email)}</p>
        <p style="margin:4px 0;font-size:14px;color:#1f2937;"><strong>Plano:</strong> ${escapeHtml(planText)}</p>
      </div>
      <p style="margin:16px 0 8px 0;font-size:14px;font-weight:700;color:#111827;">Próximos passos recomendados:</p>
      <ul style="margin:0 0 16px 0;padding-left:20px;font-size:14px;color:#374151;line-height:1.8;">
        <li>Aceda ao seu portal organizacional e personalize a marca (logo e cores)</li>
        <li>Configure departamentos, equipas e canais de email de atendimento</li>
        <li>Convide os técnicos e registe os seus clientes</li>
      </ul>
      <div style="background-color:#f8fafc;border-left:4px solid #2563eb;padding:14px 16px;border-radius:6px;font-size:13px;color:#475569;">
        <strong>Precisa de apoio?</strong> Contacte a nossa equipa através de <a href="mailto:${escapeHtml(supportEmail)}" style="color:#2563eb;">${escapeHtml(supportEmail)}</a>.
      </div>
    `;

    const html = renderEnterpriseEmail({
      preheader: `A sua organização ${organizationName} está pronta no T-Desk!`,
      organizationName: process.env.SYSTEM_NAME || 'T-Desk',
      primaryColor: '#2563eb',
      badgeText: 'Conta Ativa',
      badgeTone: 'success',
      title: 'Bem-vindo ao T-Desk!',
      subtitle: `${organizationName} pronta para operar`,
      greeting: `Olá <strong>${escapeHtml(name)}</strong>,`,
      introHtml: `🎉 <strong>Parabéns!</strong> O ambiente da organização <strong>${escapeHtml(organizationName)}</strong> já foi provisionado e está pronto a utilizar.`,
      bodyHtml,
      ctaLabel: 'Aceder ao Portal',
      ctaUrl: safePortalUrl,
      canReplyByEmail: false,
      footerReason: 'Email de boas-vindas da plataforma T-Desk.',
    });

    await sendEmail({
      to: email,
      subject: `Bem-vindo ao T-Desk — ${organizationName}`,
      html,
      text: `Bem-vindo ao T-Desk! A sua organização ${organizationName} está pronta.\nAceda ao portal: ${safePortalUrl}\nEmail: ${email}`,
    });

    logger.info(`Email de boas-vindas enviado para: ${email} (${organizationName})`);
    return { success: true };
  } catch (error) {
    logger.error('Erro ao enviar email de boas-vindas:', error);
    return { success: false, error: error.message };
  }
};

export const sendClientAdminWelcomeEmail = async ({ email, name, clientName, tenantName, portalUrl, organizationId = null }) => {
  try {
    const accessUrl = portalUrl || getClientPortalUrl();
    const branding = await loadOrgBranding(organizationId);
    const providerOrgName = tenantName || branding.organizationName;

    const bodyHtml = `
      <div style="background-color:#eff6ff;border:1px solid #bfdbfe;border-left:4px solid ${branding.primaryColor};border-radius:8px;padding:18px;margin:18px 0;">
        <p style="margin:0 0 10px 0;font-size:14px;font-weight:700;color:#1e40af;">🔐 Acesso ao Portal do Cliente</p>
        <p style="margin:4px 0;font-size:14px;color:#1f2937;"><strong>Portal:</strong> <a href="${escapeHtml(accessUrl)}" style="color:#1d4ed8;">${escapeHtml(accessUrl)}</a></p>
        <p style="margin:4px 0;font-size:14px;color:#1f2937;"><strong>Email de acesso:</strong> ${escapeHtml(email)}</p>
        <p style="margin:4px 0;font-size:14px;color:#1f2937;"><strong>Empresa:</strong> ${escapeHtml(clientName)}</p>
      </div>
      <p style="margin:16px 0 8px 0;font-size:14px;font-weight:700;color:#111827;">O que pode fazer no portal:</p>
      <ul style="margin:0 0 16px 0;padding-left:20px;font-size:14px;color:#374151;line-height:1.8;">
        <li>Abrir e acompanhar tickets e projetos em tempo real</li>
        <li>Configurar departamentos e gerir utilizadores da sua empresa</li>
        <li>Consultar a base de conhecimento e aprovar solicitações de serviço</li>
      </ul>
    `;

    const html = renderEnterpriseEmail({
      preheader: `O Portal do Cliente para ${clientName} já está disponível`,
      organizationName: providerOrgName,
      logoUrl: branding.logoUrl,
      primaryColor: branding.primaryColor,
      badgeText: 'Portal do Cliente',
      badgeTone: 'success',
      title: 'Acesso ao Portal do Cliente',
      subtitle: clientName,
      greeting: `Olá <strong>${escapeHtml(name)}</strong>,`,
      introHtml: `A empresa <strong>${escapeHtml(clientName)}</strong> foi configurada no portal de suporte por <strong>${escapeHtml(providerOrgName)}</strong>.`,
      bodyHtml,
      ctaLabel: 'Entrar no Portal do Cliente',
      ctaUrl: accessUrl,
      canReplyByEmail: false,
      footerReason: `Convite de acesso enviado em nome de ${providerOrgName}.`,
    });

    await sendEmail({
      organizationId,
      to: email,
      subject: `Bem-vindo ao Portal do Cliente — ${clientName}`,
      html,
      text: `Portal do Cliente disponível para ${clientName}. Aceda a ${accessUrl} com o email ${email}.`,
    });

    logger.info(`Email de boas-vindas do portal do cliente enviado para: ${email} (${clientName})`);
    return { success: true };
  } catch (error) {
    logger.error('Erro ao enviar email de boas-vindas do portal do cliente:', error);
    return { success: false, error: error.message };
  }
};

export const sendPasswordResetEmail = async ({ email, name, token, portalType = 'organization', portalUrl, organizationId = null }) => {
  try {
    const normalizedPortalType = ['client', 'organization', 'provider'].includes(portalType)
      ? portalType
      : 'organization';

    const fallbackPortalUrl =
      normalizedPortalType === 'client'
        ? getClientPortalUrl()
        : normalizedPortalType === 'provider'
          ? getBackofficePortalUrl()
          : getOrgPortalUrl();

    const portalLabel =
      normalizedPortalType === 'client'
        ? 'Portal do Cliente'
        : normalizedPortalType === 'provider'
          ? 'Portal Backoffice'
          : 'Portal da Organização';

    const baseUrl = (portalUrl || fallbackPortalUrl).replace(/\/$/, '');
    const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(token)}&email=${encodeURIComponent(email)}&type=${normalizedPortalType}`;

    const effectiveOrgId = normalizedPortalType === 'provider' ? null : organizationId;
    const branding = await loadOrgBranding(effectiveOrgId);

    const bodyHtml = `
      <div style="background-color:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:22px;text-align:center;margin:20px 0;">
        <p style="margin:0 0 8px 0;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#64748b;">Token de Recuperação</p>
        <p style="margin:0;color:#0f172a;font-size:24px;font-weight:800;letter-spacing:3px;font-family:'Courier New',monospace;word-break:break-all;">${escapeHtml(token)}</p>
        <p style="margin:10px 0 0 0;color:#64748b;font-size:12px;">Válido por 60 minutos • Uso único</p>
      </div>
      <div style="background-color:#fffbeb;border:1px solid #fde68a;border-left:4px solid #f59e0b;border-radius:6px;padding:12px 14px;font-size:13px;color:#92400e;line-height:1.5;">
        🔒 <strong>Dica de segurança:</strong> se não solicitou esta redefinição de senha, ignore este email — a sua senha atual permanece protegida.
      </div>
    `;

    const html = renderEnterpriseEmail({
      preheader: `Pedido de recuperação de senha para ${portalLabel} (válido por 60 minutos)`,
      organizationName: branding.organizationName,
      logoUrl: branding.logoUrl,
      primaryColor: branding.primaryColor,
      badgeText: 'Segurança',
      badgeTone: 'warning',
      title: 'Recuperação de Senha',
      subtitle: portalLabel,
      greeting: `Olá <strong>${escapeHtml(name || 'utilizador')}</strong>,`,
      introHtml: `Recebemos um pedido para redefinir a senha da sua conta no <strong>${escapeHtml(portalLabel)}</strong>. Utilize o código abaixo ou clique no botão para definir uma nova senha:`,
      bodyHtml,
      ctaLabel: 'Redefinir Minha Senha',
      ctaUrl: resetUrl,
      canReplyByEmail: false,
      footerReason: 'Mensagem de segurança solicitada no ecrã de recuperação de acesso.',
    });

    const result = await sendEmail({
      to: email,
      subject: `Recuperação de senha — ${branding.organizationName}`,
      html,
      text: `Olá ${name || 'utilizador'},\n\nUtilize este token para redefinir a sua senha no ${portalLabel}: ${token}\nOu aceda diretamente a: ${resetUrl}\n\nEste token expira em 60 minutos.`,
      organizationId: effectiveOrgId,
    });

    if (!result?.success) {
      logger.error(`Falha ao enviar email de recuperação para ${email}:`, result?.error || result?.message);
      return { success: false, error: result?.error || result?.message || 'Falha no envio SMTP' };
    }

    logger.info(`Email de recuperação enviado para: ${email}`);
    return { success: true, messageId: result.messageId };
  } catch (error) {
    logger.error('Erro ao enviar email de recuperação de senha:', error);
    return { success: false, error: error.message };
  }
};

export default {
  notifyNewTicket,
  notifyNewComment,
  notifyStatusChange,
  notifyTicketAssignment,
  notifyRequesterResponse,
  sendEmailVerification,
  sendWelcomeEmail,
  sendClientAdminWelcomeEmail,
  sendPasswordResetEmail,
};
