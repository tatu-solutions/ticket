import { Op } from 'sequelize';
import Notification from './notificationModel.js';
import { OrganizationUser, ClientUser, Ticket, Organization } from '../models/index.js';
import logger from '../../config/logger.js';
import { sendEmail } from '../../config/email.js';
import emailRouterService from '../../services/emailRouterService.js';
import { escapeHtml, formatSafeHtmlText } from '../../utils/emailInboundUtils.js';
import {
  formatTicketStatus,
  buildTicketMetadataCardHtml,
  buildMessageBlockHtml,
  renderEnterpriseEmail,
  loadTicketEmailContext,
} from '../../services/emailLayoutBuilder.js';
import { emitNotification } from '../../socket/index.js';

export const resolveTicketRequester = (ticket) => {
  if (!ticket) return null;
  if (ticket.requesterClientUserId) {
    return { id: ticket.requesterClientUserId, type: 'client' };
  }
  if (ticket.requesterOrgUserId) {
    return { id: ticket.requesterOrgUserId, type: 'organization' };
  }
  if (ticket.requesterId) {
    const type =
      ticket.requesterType === 'organization'
        ? 'organization'
        : ticket.requesterType === 'client'
          ? 'client'
          : 'client';
    return { id: ticket.requesterId, type };
  }
  return null;
};

/**
 * Resolve a URL base correta do portal conforme o tipo de destinatário.
 */
export const resolvePortalBaseUrl = (recipientType, env = process.env) => {
  if (recipientType === 'organization') {
    return (env.ORGANIZATION_PORTAL_URL || env.FRONTEND_URL || 'https://tdesk-organizacao.tatusolutions.com').replace(/\/+$/, '');
  }
  if (recipientType === 'provider') {
    return (env.BACKOFFICE_PORTAL_URL || 'https://tdesk-backoffice.tatusolutions.com').replace(/\/+$/, '');
  }
  return (env.CLIENT_PORTAL_URL || 'https://tdesk-cliente.tatusolutions.com').replace(/\/+$/, '');
};

/**
 * Criar notificação
 */
export const createNotification = async (notificationData) => {
  try {
    const notification = await Notification.create(notificationData);
    
    logger.info(`Notificação criada: ${notification.type} para ${notificationData.recipientType} ${notificationData.recipientId}`);
    
    // Enviar e-mail se necessário
    if (notificationData.sendEmail !== false) {
      await sendNotificationEmail(notification);
    }
    
    // Emitir via WebSocket em tempo real
    emitNotification(notificationData.recipientId, {
      ...notification.toJSON(),
      recipientType: notificationData.recipientType
    });
    
    return notification;
  } catch (error) {
    logger.error('Erro ao criar notificação:', error);
    throw error;
  }
};

/**
 * Criar notificações em massa
 */
export const createBulkNotifications = async (notifications) => {
  try {
    const created = await Notification.bulkCreate(notifications);
    logger.info(`${created.length} notificações criadas em massa`);
    
    // Enviar e-mails em background (respeitando flag sendEmail: false para evitar emails duplicados)
    created.forEach((notification, index) => {
      const originalData = notifications[index];
      if (originalData?.sendEmail === false) {
        return;
      }
      sendNotificationEmail(notification).catch(err => 
        logger.error('Erro ao enviar e-mail de notificação:', err)
      );
    });
    
    // Emitir cada notificação via WebSocket
    created.forEach(notification => {
      const originalData = notifications.find(n => n.recipientId === notification.recipientId && n.recipientType === notification.recipientType);
      emitNotification(notification.recipientId, {
        ...notification.toJSON(),
        recipientType: originalData?.recipientType || 'client'
      });
    });
    
    return created;
  } catch (error) {
    logger.error('Erro ao criar notificações em massa:', error);
    throw error;
  }
};

/**
 * Buscar notificações do usuário
 */
export const getUserNotifications = async (recipientId, recipientType, options = {}) => {
  const { limit = 50, offset = 0, unreadOnly = false } = options;

  try {
    const where = { recipientId, recipientType };
    if (unreadOnly) {
      where.isRead = false;
    }

    logger.info(`🔍 [getUserNotifications] Buscando notificações:`, {
      recipientId,
      recipientType,
      where,
      limit,
      offset
    });

    const notifications = await Notification.findAll({
      where,
      order: [['createdAt', 'DESC']],
      limit,
      offset
    });

    const unreadCount = await Notification.count({
      where: { recipientId, recipientType, isRead: false }
    });

    const total = await Notification.count({ where: { recipientId, recipientType } });

    logger.info(`📊 [getUserNotifications] Resultado:`, {
      found: notifications.length,
      unreadCount,
      total
    });

    return {
      notifications,
      unreadCount,
      total
    };
  } catch (error) {
    logger.error('Erro ao buscar notificações:', error);
    throw error;
  }
};

/**
 * Marcar notificação como lida
 */
export const markAsRead = async (notificationId, recipientId, recipientType) => {
  try {
    const notification = await Notification.findOne({
      where: { id: notificationId, recipientId, recipientType }
    });

    if (!notification) {
      throw new Error('Notificação não encontrada');
    }

    await notification.update({
      isRead: true,
      readAt: new Date()
    });

    return notification;
  } catch (error) {
    logger.error('Erro ao marcar notificação como lida:', error);
    throw error;
  }
};

/**
 * Marcar todas como lidas
 */
export const markAllAsRead = async (recipientId, recipientType) => {
  try {
    const updated = await Notification.update(
      {
        isRead: true,
        readAt: new Date()
      },
      {
        where: { recipientId, recipientType, isRead: false }
      }
    );

    logger.info(`${updated[0]} notificações marcadas como lidas para ${recipientType} ${recipientId}`);
    return updated[0];
  } catch (error) {
    logger.error('Erro ao marcar todas como lidas:', error);
    throw error;
  }
};

/**
 * Deletar notificação
 */
export const deleteNotification = async (notificationId, recipientId, recipientType) => {
  try {
    const deleted = await Notification.destroy({
      where: { id: notificationId, recipientId, recipientType }
    });

    return deleted > 0;
  } catch (error) {
    logger.error('Erro ao deletar notificação:', error);
    throw error;
  }
};

/**
 * Limpar notificações antigas
 */
export const cleanOldNotifications = async (daysOld = 30) => {
  try {
    const date = new Date();
    date.setDate(date.getDate() - daysOld);

    const deleted = await Notification.destroy({
      where: {
        createdAt: {
          [Op.lt]: date
        },
        isRead: true
      }
    });

    logger.info(`${deleted} notificações antigas deletadas`);
    return deleted;
  } catch (error) {
    logger.error('Erro ao limpar notificações antigas:', error);
    throw error;
  }
};

/**
 * Enviar e-mail de notificação
 */
const sendNotificationEmail = async (notification) => {
  try {
    // Buscar dados do destinatário
    let recipient;
    if (notification.recipientType === 'organization') {
      recipient = await OrganizationUser.findByPk(notification.recipientId);
    } else {
      recipient = await ClientUser.findByPk(notification.recipientId);
    }

    if (!recipient || !recipient.email) {
      logger.warn(`Destinatário não encontrado ou sem e-mail: ${notification.recipientId}`);
      return;
    }

    const portalBaseUrl = resolvePortalBaseUrl(notification.recipientType);
    const fullLink = notification.link ? `${portalBaseUrl}${notification.link}` : '';

    // Resolver contexto do ticket e branding da organização
    let replyTo;
    let ticket = null;
    let ticketNumber = notification.data?.ticketNumber || null;
    let org = null;

    if (notification.organizationId) {
      org = await Organization.findByPk(notification.organizationId, {
        attributes: ['id', 'name', 'slug', 'logo', 'primaryColor', 'settings'],
      }).catch(() => null);
    }

    if (notification.ticketId) {
      ticket = await Ticket.findByPk(notification.ticketId, {
        attributes: [
          'id',
          'ticketNumber',
          'subject',
          'status',
          'priority',
          'organizationId',
          'clientId',
          'assigneeId',
          'requesterType',
          'requesterId',
          'requesterUserId',
          'requesterOrgUserId',
          'requesterClientUserId',
          'catalogCategoryId',
          'directionId',
          'departmentId',
          'sectionId',
          'createdAt',
        ],
      }).catch(() => null);
      if (ticket) {
        ticketNumber = ticketNumber || ticket.ticketNumber;
        replyTo = (await emailRouterService.getTicketReplyToAddress(ticket)) || undefined;
      }
    }

    const ticketCtx = ticket
      ? await loadTicketEmailContext(ticket, { organization: org })
      : {
          organizationName: org?.name || process.env.SYSTEM_NAME || 'T-Desk',
          primaryColor: org?.primaryColor || '#2563eb',
          logoUrl: org?.logo || null,
          timezone: org?.settings?.timezone || 'Africa/Luanda',
        };

    const badgeByType = {
      ticket_created: { text: 'Novo Ticket', tone: 'info' },
      ticket_assigned: { text: 'Atribuição', tone: 'primary' },
      ticket_status_changed: { text: 'Estado Alterado', tone: 'warning' },
      ticket_approved: { text: 'Aprovado', tone: 'success' },
      ticket_rejected: { text: 'Rejeitado', tone: 'danger' },
      ticket_resolved: { text: 'Resolvido', tone: 'success' },
      ticket_closed: { text: 'Fechado', tone: 'neutral' },
      ticket_reopened: { text: 'Reaberto', tone: 'warning' },
      comment_added: { text: 'Novo Comentário', tone: 'primary' },
      sla_warning: { text: 'Aviso SLA', tone: 'warning' },
      sla_breached: { text: 'SLA Violado', tone: 'danger' },
      sla_violated: { text: 'SLA Violado', tone: 'danger' },
      ticket_updated: { text: 'Atualização', tone: 'info' },
    };
    const eventBadge = badgeByType[notification.type] || {
      text: notification.priority === 'high' ? 'Prioritário' : 'Notificação',
      tone: notification.priority === 'high' ? 'danger' : 'info',
    };

    const messageBlockHtml = buildMessageBlockHtml({
      contentHtml: `<p style="margin:0 0 6px 0;font-weight:700;color:#111827;">${escapeHtml(notification.title)}</p><div>${formatSafeHtmlText(notification.message || '')}</div>`,
      accentColor: notification.priority === 'high' ? '#dc2626' : ticketCtx.primaryColor,
      timezone: ticketCtx.timezone,
    });

    const ticketMetadataHtml = ticket
      ? buildTicketMetadataCardHtml(ticket, {
          ...ticketCtx,
          showUnassigned: notification.recipientType === 'organization',
        })
      : '';

    const canReply = Boolean(replyTo && ticket);
    const html = renderEnterpriseEmail({
      preheader: `${notification.title} — ${String(notification.message || '').slice(0, 100)}`,
      organizationName: ticketCtx.organizationName,
      logoUrl: ticketCtx.logoUrl,
      primaryColor: ticketCtx.primaryColor,
      badgeText: eventBadge.text,
      badgeTone: eventBadge.tone,
      title: notification.title,
      subtitle: ticket ? `Ticket #${ticket.ticketNumber} — ${ticket.subject || 'Sem assunto'}` : '',
      greeting: `Olá <strong>${escapeHtml(recipient.name)}</strong>,`,
      bodyHtml: messageBlockHtml,
      ticketMetadataHtml,
      ctaLabel: ticket ? `Abrir Ticket #${ticket.ticketNumber}` : 'Ver Detalhes no Portal',
      ctaUrl: fullLink,
      canReplyByEmail: canReply,
      replyToAddress: replyTo || '',
      showReplyAboveLine: canReply,
      footerReason: `Notificação enviada para ${recipient.email} através de ${ticketCtx.organizationName}.`,
    });

    const text = [
      notification.title,
      '',
      notification.message,
      ticket ? `\nTicket: #${ticket.ticketNumber} — ${ticket.subject || ''}` : '',
      fullLink ? `\nVer detalhes: ${fullLink}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    // Enviar email usando o servidor configurado da organização (multi-tenant)
    const result = await sendEmail({
      organizationId: notification.organizationId || null,
      ticketId: notification.ticketId || null,
      ticketNumber,
      replyTo,
      to: recipient.email,
      subject: ticketNumber && !String(notification.title || '').includes(ticketNumber)
        ? `[#${ticketNumber}] ${notification.title}`
        : notification.title,
      headers: {
        'X-TDesk-Auto-Generated': 'true',
        ...(ticketNumber ? { 'X-TDesk-Ticket-Number': ticketNumber } : {}),
      },
      html,
      text
    });

    if (result.success) {
      // Marcar como enviado
      await notification.update({
        emailSent: true,
        emailSentAt: new Date()
      });

      logger.info(`✅ E-mail de notificação enviado para ${recipient.email} - ${notification.title}`);
    } else {
      logger.error(`❌ Falha ao enviar e-mail para ${recipient.email}: ${result.error}`);
      
      // Registrar erro
      await notification.update({
        emailError: result.error || 'Erro desconhecido'
      });
    }
  } catch (error) {
    logger.error('Erro ao enviar e-mail de notificação:', error);
    
    // Registrar erro
    try {
      await notification.update({
        emailError: error.message
      });
    } catch (err) {
      logger.error('Erro ao registrar falha de e-mail:', err);
    }
  }
};

// ==================== HELPERS PARA EVENTOS DE TICKETS ====================

/**
 * Notificar quando um ticket é criado
 */
export const notifyTicketCreated = async (ticket, creatorId, creatorType) => {
  try {
    const notifications = [];

    // 1. Notificar o CLIENTE que criou o ticket (in-app/WebSocket; email rico com threading é enviado por sendTicketCreatedConfirmationEmail)
    if (creatorType === 'client' && creatorId) {
      notifications.push({
        recipientId: creatorId,
        recipientType: 'client',
        organizationId: ticket.organizationId,
        type: 'ticket_created',
        title: 'Ticket Criado com Sucesso',
        message: `Seu ticket #${ticket.ticketNumber} foi criado: ${ticket.subject}`,
        ticketId: ticket.id,
        link: `/tickets/${ticket.id}`,
        priority: 'normal',
        sendEmail: false,
        data: {
          ticketNumber: ticket.ticketNumber,
          subject: ticket.subject,
          priority: ticket.priority,
          status: ticket.status
        },
        actorId: creatorId,
        actorType: creatorType,
        actorName: ticket.requesterName || 'Você'
      });
    }

    // 2. Notificar organização (admins e managers)
    const orgUsers = await OrganizationUser.findAll({
      where: {
        organizationId: ticket.organizationId,
        role: {
          [Op.in]: ['org-admin', 'org-manager']
        }
      }
    });

    orgUsers
      .filter(user => user.id !== creatorId)
      .forEach(user => {
        notifications.push({
          recipientId: user.id,
          recipientType: 'organization',
          organizationId: ticket.organizationId,
          type: 'ticket_created',
          title: 'Novo Ticket Criado',
          message: `Ticket #${ticket.ticketNumber}: ${ticket.subject}`,
          ticketId: ticket.id,
          link: `/tickets/${ticket.id}`,
          priority: ticket.priority === 'crítica' || ticket.priority === 'alta' ? 'high' : 'normal',
          data: {
            ticketNumber: ticket.ticketNumber,
            subject: ticket.subject,
            priority: ticket.priority,
            status: ticket.status
          },
          actorId: creatorId,
          actorType: creatorType,
          actorName: ticket.requesterName || 'Sistema'
        });
      });

    if (notifications.length > 0) {
      await createBulkNotifications(notifications);
      logger.info(`✅ ${notifications.length} notificações enviadas para criação do ticket ${ticket.ticketNumber}`);
    }
  } catch (error) {
    logger.error('Erro ao notificar criação de ticket:', error);
  }
};

/**
 * Notificar quando um ticket é atribuído
 */
export const notifyTicketAssigned = async (ticket, assigneeId, assignedById, assignedByName) => {
  if (!assigneeId || assigneeId === assignedById) return;

  try {
    await createNotification({
      recipientId: assigneeId,
      recipientType: 'organization',
      organizationId: ticket.organizationId,
      type: 'ticket_assigned',
      title: 'Ticket Atribuído a Você',
      message: `Ticket #${ticket.ticketNumber} foi atribuído a você`,
      ticketId: ticket.id,
      link: `/tickets/${ticket.id}`,
      priority: 'high',
      data: {
        ticketNumber: ticket.ticketNumber,
        subject: ticket.subject,
        priority: ticket.priority
      },
      actorId: assignedById,
      actorType: 'organization',
      actorName: assignedByName
    });
  } catch (error) {
    logger.error('Erro ao notificar atribuição de ticket:', error);
  }
};

/**
 * Notificar mudança de status
 */
export const notifyStatusChange = async (ticket, oldStatus, newStatus, changedById, changedByName) => {
  try {
    const recipients = [];

    // Notificar responsável
    if (ticket.assigneeId && ticket.assigneeId !== changedById) {
      recipients.push({
        recipientId: ticket.assigneeId,
        recipientType: 'organization'
      });
    }

    // Notificar solicitante (suportando tickets polimórficos com requesterId=null)
    const requester = resolveTicketRequester(ticket);
    if (requester && requester.id !== changedById) {
      recipients.push({
        recipientId: requester.id,
        recipientType: requester.type
      });
    }

    const oldStatusLabel = formatTicketStatus(oldStatus).label;
    const newStatusLabel = formatTicketStatus(newStatus).label;

    const notifications = recipients.map(recipient => ({
      ...recipient,
      organizationId: ticket.organizationId,
      type: 'ticket_status_changed',
      title: 'Estado do Ticket Alterado',
      message: `Ticket #${ticket.ticketNumber}: ${oldStatusLabel} → ${newStatusLabel}`,
      ticketId: ticket.id,
      link: `/tickets/${ticket.id}`,
      priority: 'normal',
      data: {
        ticketNumber: ticket.ticketNumber,
        subject: ticket.subject,
        oldStatus,
        newStatus
      },
      actorId: changedById,
      actorType: 'organization',
      actorName: changedByName
    }));

    if (notifications.length > 0) {
      await createBulkNotifications(notifications);
    }
  } catch (error) {
    logger.error('Erro ao notificar mudança de status:', error);
  }
};

/**
 * Notificar novo comentário
 */
export const notifyNewComment = async (ticket, comment, authorId, authorType, authorName) => {
  try {
    const recipients = [];

    logger.info(`🔔 [notifyNewComment] Iniciando notificação para ticket ${ticket.ticketNumber}`);
    logger.info(`🔔 [notifyNewComment] Autor: ${authorName} (${authorId}, tipo: ${authorType})`);
    logger.info(`🔔 [notifyNewComment] Ticket assigneeId: ${ticket.assigneeId}, requesterId: ${ticket.requesterId}`);
    logger.info(`🔔 [notifyNewComment] Comentário interno: ${comment.isInternal}`);

    // Notificar responsável
    if (ticket.assigneeId && ticket.assigneeId !== authorId) {
      recipients.push({
        recipientId: ticket.assigneeId,
        recipientType: 'organization'
      });
      logger.info(`✅ [notifyNewComment] Adicionado assignee: ${ticket.assigneeId}`);
    }

    // Notificar solicitante (se não for comentário interno) - suportando requester polimórfico
    const requester = resolveTicketRequester(ticket);
    if (!comment.isInternal && requester && requester.id !== authorId) {
      recipients.push({
        recipientId: requester.id,
        recipientType: requester.type,
        // Quando um agente responde publicamente, sendTicketPublicReplyEmail já envia o email completo com threading RFC 5322
        sendEmail: authorType === 'client',
      });
      logger.info(`✅ [notifyNewComment] Adicionado requester: ${requester.id} (tipo: ${requester.type})`);
    } else {
      logger.info(`⚠️ [notifyNewComment] Requester não notificado - interno: ${comment.isInternal}, requesterId: ${requester?.id || null}, é autor: ${requester?.id === authorId}`);
    }

    logger.info(`📊 [notifyNewComment] Total de recipients: ${recipients.length}`);

    const notifications = recipients.map(recipient => ({
      ...recipient,
      organizationId: ticket.organizationId,
      type: 'comment_added',
      title: 'Novo Comentário',
      message: `Novo comentário no ticket #${ticket.ticketNumber}`,
      ticketId: ticket.id,
      link: `/tickets/${ticket.id}`,
      priority: 'normal',
      data: {
        ticketNumber: ticket.ticketNumber,
        subject: ticket.subject,
        commentPreview: comment.content.substring(0, 100),
        isInternal: comment.isInternal
      },
      actorId: authorId,
      actorType: authorType,
      actorName: authorName
    }));

    if (notifications.length > 0) {
      await createBulkNotifications(notifications);
      logger.info(`✅ [notifyNewComment] ${notifications.length} notificações criadas`);
    } else {
      logger.warn(`⚠️ [notifyNewComment] Nenhuma notificação criada`);
    }
  } catch (error) {
    logger.error('Erro ao notificar novo comentário:', error);
  }
};

/**
 * Notificar quando ticket é aprovado
 */
export const notifyTicketApproved = async (ticket, approvedById, approvedByName) => {
  try {
    const recipients = [];

    // Notificar criador (suportando requester polimórfico)
    const requester = resolveTicketRequester(ticket);
    if (requester) {
      recipients.push({
        recipientId: requester.id,
        recipientType: requester.type
      });
    }

    // Notificar responsável se houver
    if (ticket.assigneeId && ticket.assigneeId !== approvedById && ticket.assigneeId !== requester?.id) {
      recipients.push({
        recipientId: ticket.assigneeId,
        recipientType: 'organization'
      });
    }

    const notifications = recipients.map(recipient => ({
      ...recipient,
      organizationId: ticket.organizationId,
      type: 'ticket_approved',
      title: 'Solicitação Aprovada',
      message: `O ticket #${ticket.ticketNumber} (${ticket.subject || 'Solicitação'}) foi aprovado${approvedByName ? ` por ${approvedByName}` : ''}.${ticket.approvalComments ? ` Comentário: ${ticket.approvalComments}` : ''}`,
      ticketId: ticket.id,
      link: `/tickets/${ticket.id}`,
      priority: 'high',
      data: {
        ticketNumber: ticket.ticketNumber,
        subject: ticket.subject,
        approvalComments: ticket.approvalComments || null
      },
      actorId: approvedById,
      actorType: 'organization',
      actorName: approvedByName
    }));

    if (notifications.length > 0) {
      await createBulkNotifications(notifications);
    }
  } catch (error) {
    logger.error('Erro ao notificar aprovação de ticket:', error);
  }
};

/**
 * Notificar quando ticket é rejeitado
 */
export const notifyTicketRejected = async (ticket, rejectedById, rejectedByName, reason = '') => {
  try {
    const recipients = [];

    const requester = resolveTicketRequester(ticket);
    if (requester) {
      recipients.push({
        recipientId: requester.id,
        recipientType: requester.type
      });
    }

    if (ticket.assigneeId && ticket.assigneeId !== rejectedById && ticket.assigneeId !== requester?.id) {
      recipients.push({
        recipientId: ticket.assigneeId,
        recipientType: 'organization'
      });
    }

    const reasonText = reason || ticket.rejectionReason || '';
    const notifications = recipients.map(recipient => ({
      ...recipient,
      organizationId: ticket.organizationId,
      type: 'ticket_rejected',
      title: 'Solicitação Rejeitada',
      message: `O ticket #${ticket.ticketNumber} (${ticket.subject || 'Solicitação'}) foi rejeitado${rejectedByName ? ` por ${rejectedByName}` : ''}.${reasonText ? ` Motivo: ${reasonText}` : ''}`,
      ticketId: ticket.id,
      link: `/tickets/${ticket.id}`,
      priority: 'high',
      data: {
        ticketNumber: ticket.ticketNumber,
        subject: ticket.subject,
        rejectionReason: reasonText
      },
      actorId: rejectedById,
      actorType: 'organization',
      actorName: rejectedByName
    }));

    if (notifications.length > 0) {
      await createBulkNotifications(notifications);
    }
  } catch (error) {
    logger.error('Erro ao notificar rejeição de ticket:', error);
  }
};

/**
 * Notificar quando ticket é resolvido
 */
export const notifyTicketResolved = async (ticket, resolvedById, resolvedByName) => {
  try {
    const recipients = [];

    const requester = resolveTicketRequester(ticket);
    if (requester) {
      recipients.push({
        recipientId: requester.id,
        recipientType: requester.type
      });
    }

    const notifications = recipients.map(recipient => ({
      ...recipient,
      organizationId: ticket.organizationId,
      type: 'ticket_resolved',
      title: 'Ticket Resolvido',
      message: `Ticket #${ticket.ticketNumber} foi resolvido`,
      ticketId: ticket.id,
      link: `/tickets/${ticket.id}`,
      priority: 'high',
      data: {
        ticketNumber: ticket.ticketNumber,
        subject: ticket.subject,
        resolution: ticket.resolution
      },
      actorId: resolvedById,
      actorType: 'organization',
      actorName: resolvedByName
    }));

    if (notifications.length > 0) {
      await createBulkNotifications(notifications);
    }
  } catch (error) {
    logger.error('Erro ao notificar resolução de ticket:', error);
  }
};

/**
 * Notificar quando ticket é fechado
 */
export const notifyTicketClosed = async (ticket, closedById, closedByName) => {
  try {
    const recipients = [];

    const requester = resolveTicketRequester(ticket);
    if (requester) {
      recipients.push({
        recipientId: requester.id,
        recipientType: requester.type
      });
    }

    const notifications = recipients.map(recipient => ({
      ...recipient,
      organizationId: ticket.organizationId,
      type: 'ticket_closed',
      title: 'Ticket Fechado',
      message: `Ticket #${ticket.ticketNumber} foi fechado`,
      ticketId: ticket.id,
      link: `/tickets/${ticket.id}`,
      priority: 'normal',
      data: {
        ticketNumber: ticket.ticketNumber,
        subject: ticket.subject
      },
      actorId: closedById,
      actorType: 'organization',
      actorName: closedByName
    }));

    if (notifications.length > 0) {
      await createBulkNotifications(notifications);
    }
  } catch (error) {
    logger.error('Erro ao notificar fechamento de ticket:', error);
  }
};

export default {
  createNotification,
  createBulkNotifications,
  getUserNotifications,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  cleanOldNotifications,
  resolveTicketRequester,
  // Helpers
  notifyTicketCreated,
  notifyTicketAssigned,
  notifyStatusChange,
  notifyNewComment,
  notifyTicketApproved,
  notifyTicketRejected,
  notifyTicketResolved,
  notifyTicketClosed
};
