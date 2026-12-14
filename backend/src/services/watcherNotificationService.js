/**
 * Serviço de Notificações para Watchers
 * Gerencia notificações para observadores de tickets
 */

import { createNotification } from '../modules/notifications/notificationService.js';
import { OrganizationUser } from '../modules/models/index.js';
import logger from '../config/logger.js';
import { sendEmail } from '../config/email.js';
import emailRouterService from './emailRouterService.js';
import { escapeHtml } from '../utils/emailInboundUtils.js';
import {
  formatTicketStatus,
  buildTicketMetadataCardHtml,
  buildMessageBlockHtml,
  renderEnterpriseEmail,
  loadTicketEmailContext,
} from './emailLayoutBuilder.js';

/**
 * Notificar todos os watchers sobre criação/atualização de ticket
 */
export const notifyTicketWatchers = async (ticket, eventType = 'created', additionalData = {}) => {
  try {
    logger.info(`🔔 Iniciando notificação de watchers para ticket ${ticket.ticketNumber}`);
    logger.info(`🎫 Dados do ticket:`, {
      id: ticket.id,
      ticketNumber: ticket.ticketNumber,
      requesterType: ticket.requesterType,
      requesterEmail: ticket.requester?.email,
      assigneeEmail: ticket.assignee?.email,
      clientWatchers: ticket.clientWatchers,
      orgWatchers: ticket.orgWatchers
    });

    const isInternalNote = Boolean(additionalData?.isInternal);
    const isInternalTimerEvent = ['timer_started', 'timer_paused', 'timer_stopped', 'time_added_manually'].includes(eventType);
    const promises = [];

    // 1. NOTIFICAR CLIENT WATCHERS (emails externos) - NUNCA enviar em notas internas ou eventos de cronómetro interno
    if (!isInternalNote && !isInternalTimerEvent && ticket.clientWatchers && ticket.clientWatchers.length > 0) {
      logger.info(`📧 Notificando ${ticket.clientWatchers.length} client watchers por email`);
      
      for (const email of ticket.clientWatchers) {
        // Enviar apenas email (não criar notificação no sistema pois não são usuários registrados)
        promises.push(sendWatcherEmail(email, ticket, eventType, 'client', additionalData));
      }
    }

    // 2. NOTIFICAR ORG WATCHERS (usuários da organização)
    if (ticket.orgWatchers && ticket.orgWatchers.length > 0) {
      logger.info(`👥 Notificando ${ticket.orgWatchers.length} org watchers no sistema`);
      
      for (const userId of ticket.orgWatchers) {
        // Criar notificação no sistema + email
        promises.push(createOrgWatcherNotification(userId, ticket, eventType, additionalData));
      }
    }

    // 3. NOTIFICAR ASSIGNEE (se existir e não estiver nos watchers)
    if (ticket.assigneeId) {
      const isAlreadyWatcher = ticket.orgWatchers?.includes(ticket.assigneeId);
      if (!isAlreadyWatcher) {
        promises.push(createOrgWatcherNotification(ticket.assigneeId, ticket, eventType, additionalData));
      }
    }

    const clientRequesterEmail =
      ticket.requester?.email ||
      ticket.requesterClientUser?.email ||
      null;

    // 4. NOTIFICAR REQUESTER
    if (ticket.requesterType === 'organization' && ticket.requesterOrgUserId) {
      // Se for usuário da organização
      const isAlreadyWatcher = ticket.orgWatchers?.includes(ticket.requesterOrgUserId);
      if (!isAlreadyWatcher) {
        promises.push(createOrgWatcherNotification(ticket.requesterOrgUserId, ticket, eventType, additionalData));
      }
    } else if (!isInternalNote && !isInternalTimerEvent && !additionalData?.skipClientRequesterEmail && ticket.requesterType === 'client' && clientRequesterEmail) {
      // Se for cliente, enviar email direto (exceto quando já enviado via email de resposta com threading)
      const isAlreadyWatcher = ticket.clientWatchers?.includes(clientRequesterEmail);
      if (!isAlreadyWatcher) {
        logger.info(`📧 Notificando requester cliente: ${clientRequesterEmail}`);
        promises.push(sendWatcherEmail(clientRequesterEmail, ticket, eventType, 'client_requester', additionalData));
      }
    }

    await Promise.all(promises);
    logger.info(`✅ Todas as notificações de watchers enviadas para ticket ${ticket.ticketNumber}`);

  } catch (error) {
    logger.error(`❌ Erro ao notificar watchers do ticket ${ticket.ticketNumber}:`, error);
    throw error;
  }
};

/**
 * Criar notificação para usuário da organização
 */
const createOrgWatcherNotification = async (userId, ticket, eventType, additionalData = {}) => {
  try {
    const user = await OrganizationUser.findByPk(userId);
    if (!user) {
      logger.warn(`Usuário org ${userId} não encontrado para notificação`);
      return;
    }

    await createNotification({
      organizationId: ticket.organizationId,
      recipientId: userId,
      recipientType: 'organization',
      type: getNotificationType(eventType),
      title: getNotificationTitle(ticket, eventType),
      message: getNotificationMessage(ticket, eventType, additionalData),
      ticketId: ticket.id,
      link: `/tickets/${ticket.id}`,
      data: {
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        eventType: eventType,
        ...additionalData
      }
    });

    logger.info(`📬 Notificação criada para org user ${user.name} (${user.email})`);

  } catch (error) {
    logger.error(`Erro ao criar notificação para org user ${userId}:`, error);
  }
};

/**
 * Enviar email para watcher externo
 */
const sendWatcherEmail = async (email, ticket, eventType, watcherType, additionalData = {}) => {
  try {
    const ticketSubject = ticket.subject || 'Sem assunto';
    const eventLabel = getEmailSubject(eventType);
    const subject = `[#${ticket.ticketNumber}] ${eventLabel} — ${ticketSubject}`;
    const [replyTo, ctx] = await Promise.all([
      emailRouterService.getTicketReplyToAddress(ticket),
      loadTicketEmailContext(ticket),
    ]);

    const html = generateWatcherEmailBody(ticket, eventType, watcherType, additionalData, {
      ...ctx,
      replyTo: replyTo || '',
    });

    const isClientPortal = watcherType === 'client' || watcherType === 'client_requester';
    const portalBase = (
      isClientPortal
        ? (process.env.CLIENT_PORTAL_URL || 'https://tdesk-cliente.tatusolutions.com')
        : (process.env.ORGANIZATION_PORTAL_URL || 'https://tdesk-organizacao.tatusolutions.com')
    ).replace(/\/+$/, '');
    const ticketUrl = `${portalBase}/tickets/${ticket.id}`;

    const result = await sendEmail({
      organizationId: ticket.organizationId,
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      to: email,
      replyTo: replyTo || undefined,
      subject,
      headers: {
        'X-TDesk-Auto-Generated': 'true',
        'X-TDesk-Ticket-Number': ticket.ticketNumber,
      },
      html,
      text: `${subject}\n\n${getNotificationMessage(ticket, eventType, additionalData)}\n\nVer ticket: ${ticketUrl}`
    });

    if (result.success) {
      logger.info(`📧 Email enviado com sucesso para watcher ${email}`);
    } else {
      logger.error(`❌ Falha ao enviar email para ${email}: ${result.message || result.error}`);
    }

  } catch (error) {
    logger.error(`Erro ao enviar email para ${email}:`, error);
  }
};

/**
 * Obter tipo de notificação baseado no evento
 */
const getNotificationType = (eventType) => {
  const types = {
    created: 'ticket_created',
    updated: 'ticket_updated',
    commented: 'comment_added',
    status_changed: 'ticket_status_changed',
    assigned: 'ticket_assigned',
    resolved: 'ticket_resolved',
    timer_started: 'ticket_updated',
    timer_paused: 'ticket_updated',
    timer_stopped: 'ticket_updated',
    time_added_manually: 'ticket_updated'
  };
  return types[eventType] || 'ticket_updated';
};

/**
 * Obter título da notificação
 */
const getNotificationTitle = (ticket, eventType) => {
  const titles = {
    created: `Novo ticket criado: ${ticket.ticketNumber}`,
    updated: `Ticket atualizado: ${ticket.ticketNumber}`,
    commented: `Novo comentário: ${ticket.ticketNumber}`,
    status_changed: `Status alterado: ${ticket.ticketNumber}`,
    assigned: `Ticket atribuído: ${ticket.ticketNumber}`,
    resolved: `Ticket resolvido: ${ticket.ticketNumber}`,
    timer_started: `Cronômetro iniciado: ${ticket.ticketNumber}`,
    timer_paused: `Cronômetro pausado: ${ticket.ticketNumber}`,
    timer_stopped: `Cronômetro parado: ${ticket.ticketNumber}`
  };
  return titles[eventType] || `Ticket ${ticket.ticketNumber}`;
};

/**
 * Obter mensagem da notificação
 */
const getNotificationMessage = (ticket, eventType, additionalData = {}) => {
  const subject = ticket.subject || 'Sem assunto';
  
  const messages = {
    created: `O ticket "${subject}" foi criado e você está sendo notificado como observador.`,
    updated: `O ticket "${subject}" foi atualizado.`,
    commented: `Um novo comentário foi adicionado ao ticket "${subject}".`,
    status_changed: `O estado do ticket "${subject}" foi alterado para ${formatTicketStatus(ticket.status).label}.`,
    assigned: `O ticket "${subject}" foi atribuído.`,
    resolved: `O ticket "${subject}" foi resolvido.`,
    timer_started: `${additionalData.startedBy || 'Um técnico'} iniciou o cronômetro no ticket "${subject}".`,
    timer_paused: `${additionalData.pausedBy || 'Um técnico'} pausou o cronômetro no ticket "${subject}".`,
    timer_stopped: `${additionalData.stoppedBy || 'Um técnico'} parou o cronômetro no ticket "${subject}"${additionalData.totalHours ? ` após ${additionalData.totalHours}h trabalhadas` : ''}.`
  };
  
  return messages[eventType] || `O ticket "${subject}" foi modificado.`;
};

/**
 * Obter assunto do email
 */
const getEmailSubject = (eventType) => {
  const subjects = {
    created: 'Novo Ticket Criado',
    updated: 'Ticket Atualizado',
    commented: 'Novo Comentário',
    status_changed: 'Status Alterado',
    assigned: 'Ticket Atribuído',
    resolved: 'Ticket Resolvido',
    timer_started: 'Cronômetro Iniciado',
    timer_paused: 'Cronômetro Pausado',
    timer_stopped: 'Cronômetro Parado'
  };
  return subjects[eventType] || 'Notificação de Ticket';
};

/**
 * Gerar corpo do email para watchers (Layout Enterprise + proteção XSS + portal correto)
 */
export const generateWatcherEmailBody = (ticket, eventType, watcherType, additionalData = {}, context = {}) => {
  const isClientPortal = watcherType === 'client' || watcherType === 'client_requester';
  const baseUrl = (
    isClientPortal
      ? (process.env.CLIENT_PORTAL_URL || 'https://tdesk-cliente.tatusolutions.com')
      : (process.env.ORGANIZATION_PORTAL_URL || 'https://tdesk-organizacao.tatusolutions.com')
  ).replace(/\/+$/, '');
  const ticketUrl = `${baseUrl}/tickets/${ticket.id}`;

  const eventToneMap = {
    created: 'info',
    commented: 'primary',
    status_changed: 'warning',
    assigned: 'info',
    resolved: 'success',
    updated: 'info',
  };

  const message = getNotificationMessage(ticket, eventType, additionalData);
  const commentText = additionalData?.comment || additionalData?.content || '';
  const bodyHtml = commentText
    ? buildMessageBlockHtml({
        authorName: additionalData?.authorName || additionalData?.author || '',
        content: commentText,
        accentColor: context.primaryColor,
        timezone: context.timezone,
      })
    : '';

  const metadataHtml = buildTicketMetadataCardHtml(ticket, context);
  const canReply = Boolean(context.replyTo);

  return renderEnterpriseEmail({
    preheader: `${getEmailSubject(eventType)} — Ticket #${ticket.ticketNumber}: ${ticket.subject || 'Sem assunto'}`,
    organizationName: context.organizationName || process.env.SYSTEM_NAME || 'T-Desk',
    logoUrl: context.logoUrl || null,
    primaryColor: context.primaryColor || '#2563eb',
    badgeText: getEmailSubject(eventType),
    badgeTone: eventToneMap[eventType] || 'info',
    title: getNotificationTitle(ticket, eventType),
    subtitle: ticket.subject || 'Sem assunto',
    introHtml: escapeHtml(message),
    bodyHtml,
    ticketMetadataHtml: metadataHtml,
    ctaLabel: `Ver Ticket #${ticket.ticketNumber}`,
    ctaUrl: ticketUrl,
    canReplyByEmail: canReply,
    replyToAddress: context.replyTo || '',
    showReplyAboveLine: canReply,
    footerReason:
      watcherType === 'client_requester'
        ? 'Recebeu este email porque é o solicitante deste ticket.'
        : 'Recebeu este email porque foi adicionado como observador deste ticket.',
  });
};

export default {
  notifyTicketWatchers,
  generateWatcherEmailBody,
};
