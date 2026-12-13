import cron from 'node-cron';
import { Op } from 'sequelize';
import { Ticket, Organization, OrganizationUser, ClientUser, User } from '../modules/models/index.js';
import emailRouterService from '../services/emailRouterService.js';
import { sendTenantEmail } from '../services/tenantEmailService.js';
import { escapeHtml } from '../utils/emailInboundUtils.js';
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
      attributes: ['id', 'name', 'primaryColor', 'settings'],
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
      const replyTo = (await emailRouterService.getTicketReplyToAddress(ticket)) || undefined;
      const primaryColor = org?.primaryColor || '#2563eb';
      const orgName = org?.name || 'T-Desk';

      if (action === 'remind') {
        const closeDays = Math.max(Number(emailConfig?.autoCloseDays ?? 7), 2);
        await ticket.update({
          metadata: {
            ...(ticket.metadata || {}),
            inactivityReminderSentAt: new Date().toISOString(),
          },
        }, { silent: true });

        if (requester?.email) {
          await sendTenantEmail({
            organizationId: ticket.organizationId,
            ticketId: ticket.id,
            ticketNumber: ticket.ticketNumber,
            to: requester.email,
            replyTo,
            subject: `[#${ticket.ticketNumber}] Lembrete: aguardamos a sua resposta`,
            headers: {
              'Auto-Submitted': 'auto-generated',
              'X-TDesk-Auto-Generated': 'true',
              'X-TDesk-Ticket-Number': ticket.ticketNumber,
            },
            html: `
              <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                <div style="background: ${primaryColor}; color: #fff; padding: 20px 24px; border-radius: 8px 8px 0 0;">
                  <h2 style="margin:0; font-size:18px;">Aguardamos o seu retorno — #${escapeHtml(ticket.ticketNumber)}</h2>
                </div>
                <div style="background: #f9fafb; padding: 24px; border: 1px solid #e5e7eb; border-top: none; border-radius: 0 0 8px 8px;">
                  <p>Olá <strong>${escapeHtml(requester.name || 'Cliente')}</strong>,</p>
                  <p>O ticket <strong>"${escapeHtml(ticket.subject)}"</strong> encontra-se a aguardar a sua resposta.</p>
                  <p>Basta responder diretamente a este email para dar continuidade. Caso não haja resposta após ${closeDays} dias de inatividade, o ticket será encerrado automaticamente.</p>
                  <p style="font-size:13px; color:#6b7280; margin-top:20px;">Atenciosamente,<br/><strong>${escapeHtml(orgName)}</strong></p>
                </div>
              </div>
            `,
            text: `O ticket #${ticket.ticketNumber} (${ticket.subject}) está a aguardar a sua resposta. Responda a este email para continuar.`,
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
          await sendTenantEmail({
            organizationId: ticket.organizationId,
            ticketId: ticket.id,
            ticketNumber: ticket.ticketNumber,
            to: requester.email,
            replyTo,
            subject: `[#${ticket.ticketNumber}] Ticket encerrado por inatividade`,
            headers: {
              'Auto-Submitted': 'auto-generated',
              'X-TDesk-Auto-Generated': 'true',
              'X-TDesk-Ticket-Number': ticket.ticketNumber,
            },
            html: `
              <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                <div style="background: #4b5563; color: #fff; padding: 20px 24px; border-radius: 8px 8px 0 0;">
                  <h2 style="margin:0; font-size:18px;">Ticket Encerrado — #${escapeHtml(ticket.ticketNumber)}</h2>
                </div>
                <div style="background: #f9fafb; padding: 24px; border: 1px solid #e5e7eb; border-top: none; border-radius: 0 0 8px 8px;">
                  <p>Olá <strong>${escapeHtml(requester.name || 'Cliente')}</strong>,</p>
                  <p>O ticket <strong>"${escapeHtml(ticket.subject)}"</strong> foi encerrado automaticamente por ausência de resposta.</p>
                  ${
                    reopenDays > 0
                      ? `<p>Se ainda precisar de ajuda, basta responder a este email nos próximos <strong>${reopenDays} dias</strong> para reabrir o ticket automaticamente.</p>`
                      : ''
                  }
                  <p style="font-size:13px; color:#6b7280; margin-top:20px;">Atenciosamente,<br/><strong>${escapeHtml(orgName)}</strong></p>
                </div>
              </div>
            `,
            text: `O ticket #${ticket.ticketNumber} (${ticket.subject}) foi encerrado automaticamente por inatividade.`,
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
