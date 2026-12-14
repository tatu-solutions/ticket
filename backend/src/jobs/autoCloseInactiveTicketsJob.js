import cron from 'node-cron';
import { Op } from 'sequelize';
import { Ticket, Organization, OrganizationUser, ClientUser, User } from '../modules/models/index.js';
import emailRouterService from '../services/emailRouterService.js';
import { sendTenantEmail } from '../services/tenantEmailService.js';
import { escapeHtml } from '../utils/emailInboundUtils.js';
import {
  buildTicketMetadataCardHtml,
  renderEnterpriseEmail,
  loadTicketEmailContext,
} from '../services/emailLayoutBuilder.js';
import logger from '../config/logger.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Decide a ação de inatividade para um ticket em `aguardando_cliente`.
 * Retorna: 'close' | 'remind' | 'none'
 */
export const evaluateTicketInactivity = (ticket, emailConfig = {}, nowMs = Date.now()) => {
  if (!ticket || ticket.status !== 'aguardando_cliente') return 'none';
  if (emailConfig?.autoCloseEnabled === false) return 'none';

  const reminderDays = Math.max(Number(emailConfig?.inactivityReminderDays ?? 3), 1);
  const closeDays = Math.max(Number(emailConfig?.autoCloseDays ?? 7), reminderDays + 1);

  const lastActivityRef = ticket.updatedAt || ticket.createdAt;
  if (!lastActivityRef) return 'none';

  const inactiveDays = (nowMs - new Date(lastActivityRef).getTime()) / DAY_MS;

  if (inactiveDays >= closeDays) {
    return 'close';
  }

  if (inactiveDays >= reminderDays && !ticket.metadata?.inactivityReminderSentAt) {
    return 'remind';
  }

  return 'none';
};

const resolveRequester = async (ticket) => {
  if (ticket.requesterType === 'client' && ticket.requesterClientUserId) {
    const u = await ClientUser.findByPk(ticket.requesterClientUserId, { attributes: ['name', 'email'] });
    if (u?.email) return u;
  }
  if (ticket.requesterType === 'organization' && ticket.requesterOrgUserId) {
    const u = await OrganizationUser.findByPk(ticket.requesterOrgUserId, { attributes: ['name', 'email'] });
    if (u?.email) return u;
  }
  if (ticket.requesterUserId || ticket.requesterId) {
    const u = await User.findByPk(ticket.requesterUserId || ticket.requesterId, { attributes: ['name', 'email'] });
    if (u?.email) return u;
  }
  return null;
};

let isRunning = false;

export const processInactiveTickets = async () => {
  if (isRunning) return { skipped: true };
  isRunning = true;

  try {
    const tickets = await Ticket.findAll({
      where: { status: 'aguardando_cliente' },
      order: [['updatedAt', 'ASC']],
      limit: 200,
    });

    if (tickets.length === 0) return { reminded: 0, closed: 0 };

    const orgIds = [...new Set(tickets.map((t) => t.organizationId).filter(Boolean))];
    const orgs = await Organization.findAll({
      where: { id: { [Op.in]: orgIds } },
      attributes: ['id', 'name', 'logo', 'primaryColor', 'settings'],
    });
    const orgMap = new Map(orgs.map((o) => [o.id, o]));

    const nowMs = Date.now();
    let reminded = 0;
    let closed = 0;

    for (const ticket of tickets) {
      const org = orgMap.get(ticket.organizationId);
      const emailConfig = org?.settings?.email || {};
      const action = evaluateTicketInactivity(ticket, emailConfig, nowMs);

      if (action === 'none') continue;

      const requester = await resolveRequester(ticket);
      const [replyTo, ctx] = await Promise.all([
        emailRouterService.getTicketReplyToAddress(ticket),
        loadTicketEmailContext(ticket, { organization: org }),
      ]);
      const portalBase = (
        ticket.requesterType === 'client'
          ? (process.env.CLIENT_PORTAL_URL || 'https://tdesk-cliente.tatusolutions.com')
          : (process.env.ORGANIZATION_PORTAL_URL || 'https://tdesk-organizacao.tatusolutions.com')
      ).replace(/\/+$/, '');
      const ticketUrl = `${portalBase}/tickets/${ticket.id}`;

      if (action === 'remind') {
        const closeDays = Math.max(Number(emailConfig?.autoCloseDays ?? 7), 2);
        await ticket.update({
          metadata: {
            ...(ticket.metadata || {}),
            inactivityReminderSentAt: new Date().toISOString(),
          },
        }, { silent: true });

        if (requester?.email) {
          const metadataHtml = buildTicketMetadataCardHtml(ticket, {
            ...ctx,
            requesterName: requester.name || ctx.requesterName,
          });
          const html = renderEnterpriseEmail({
            preheader: `O ticket #${ticket.ticketNumber} (${ticket.subject}) aguarda a sua resposta antes do encerramento automático.`,
            organizationName: ctx.organizationName,
            logoUrl: ctx.logoUrl,
            primaryColor: ctx.primaryColor,
            badgeText: 'Aguardando Resposta',
            badgeTone: 'warning',
            title: `Aguardamos o seu retorno — #${ticket.ticketNumber}`,
            subtitle: ticket.subject || 'Sem assunto',
            greeting: `Olá <strong>${escapeHtml(requester.name || 'Cliente')}</strong>,`,
            introHtml: `O seu pedido de suporte encontra-se no estado <strong>Aguardando Cliente</strong>. Caso não recebamos resposta após <strong>${closeDays} dias</strong> de inatividade, o ticket será encerrado automaticamente.`,
            ticketMetadataHtml: metadataHtml,
            ctaLabel: `Responder ao Ticket #${ticket.ticketNumber}`,
            ctaUrl: ticketUrl,
            canReplyByEmail: Boolean(replyTo),
            replyToAddress: replyTo || '',
            showReplyAboveLine: Boolean(replyTo),
            footerReason: 'Lembrete automático de inatividade de ticket.',
          });

          await sendTenantEmail({
            organizationId: ticket.organizationId,
            ticketId: ticket.id,
            ticketNumber: ticket.ticketNumber,
            to: requester.email,
            replyTo: replyTo || undefined,
            subject: `[#${ticket.ticketNumber}] Lembrete: aguardamos a sua resposta — ${ticket.subject || 'Ticket'}`,
            headers: {
              'Auto-Submitted': 'auto-generated',
              'X-TDesk-Auto-Generated': 'true',
              'X-TDesk-Ticket-Number': ticket.ticketNumber,
            },
            html,
            text: `O ticket #${ticket.ticketNumber} (${ticket.subject}) está a aguardar a sua resposta. Responda a este email ou aceda a ${ticketUrl} para dar continuidade.`,
          });
        }
        reminded += 1;
      } else if (action === 'close') {
        const nowIso = new Date().toISOString();
        await ticket.update({
          status: 'fechado',
          closedAt: new Date(),
          metadata: {
            ...(ticket.metadata || {}),
            autoClosedAt: nowIso,
            autoCloseReason: 'inactivity_waiting_client',
          },
        });

        if (requester?.email) {
          const reopenDays = Number(emailConfig?.reopenWindowDays ?? 7);
          const metadataHtml = buildTicketMetadataCardHtml(
            { ...ticket.toJSON?.(), ...ticket, status: 'fechado' },
            {
              ...ctx,
              requesterName: requester.name || ctx.requesterName,
            }
          );
          const reopenNote =
            reopenDays > 0
              ? `Se ainda precisar de ajuda, basta responder a este email nos próximos <strong>${reopenDays} dias</strong> para reabrir o ticket automaticamente.`
              : 'Se precisar de apoio adicional, pode abrir um novo ticket no portal a qualquer momento.';

          const html = renderEnterpriseEmail({
            preheader: `O ticket #${ticket.ticketNumber} (${ticket.subject}) foi encerrado automaticamente por inatividade.`,
            organizationName: ctx.organizationName,
            logoUrl: ctx.logoUrl,
            primaryColor: '#4b5563',
            badgeText: 'Encerrado',
            badgeTone: 'neutral',
            title: `Ticket Encerrado — #${ticket.ticketNumber}`,
            subtitle: ticket.subject || 'Sem assunto',
            greeting: `Olá <strong>${escapeHtml(requester.name || 'Cliente')}</strong>,`,
            introHtml: `O ticket <strong>"${escapeHtml(ticket.subject)}"</strong> foi encerrado automaticamente por ausência de resposta.<br/><br/>${reopenNote}`,
            ticketMetadataHtml: metadataHtml,
            ctaLabel: `Ver Ticket #${ticket.ticketNumber}`,
            ctaUrl: ticketUrl,
            canReplyByEmail: Boolean(replyTo && reopenDays > 0),
            replyToAddress: replyTo || '',
            footerReason: 'Encerramento automático por política de inatividade.',
          });

          await sendTenantEmail({
            organizationId: ticket.organizationId,
            ticketId: ticket.id,
            ticketNumber: ticket.ticketNumber,
            to: requester.email,
            replyTo: replyTo || undefined,
            subject: `[#${ticket.ticketNumber}] Ticket encerrado por inatividade — ${ticket.subject || 'Ticket'}`,
            headers: {
              'Auto-Submitted': 'auto-generated',
              'X-TDesk-Auto-Generated': 'true',
              'X-TDesk-Ticket-Number': ticket.ticketNumber,
            },
            html,
            text: `O ticket #${ticket.ticketNumber} (${ticket.subject}) foi encerrado automaticamente por inatividade. Ver ticket: ${ticketUrl}`,
          });
        }
        closed += 1;
      }
    }

    if (reminded > 0 || closed > 0) {
      logger.info(`🧹 [AutoCloseInactiveTickets] Concluído: ${reminded} lembrete(s), ${closed} ticket(s) encerrado(s)`);
    }

    return { reminded, closed };
  } catch (error) {
    logger.warn('⚠️ Erro no job de fecho automático por inatividade:', error.message);
    return { reminded: 0, closed: 0, error: error.message };
  } finally {
    isRunning = false;
  }
};

export const startAutoCloseInactiveTicketsJob = () => {
  // Executa a cada 6 horas
  cron.schedule('0 */6 * * *', async () => {
    await processInactiveTickets();
  });
  logger.info('✅ Job de fecho automático de tickets inativos iniciado (a cada 6 horas)');
};

export default {
  evaluateTicketInactivity,
  processInactiveTickets,
  startAutoCloseInactiveTicketsJob,
};
