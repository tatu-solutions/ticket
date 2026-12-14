import crypto from 'crypto';
import { Organization, OrganizationUser, ClientUser, User } from '../modules/models/index.js';
import emailRouterService from './emailRouterService.js';
import { sendTenantEmail } from './tenantEmailService.js';
import { escapeHtml } from '../utils/emailInboundUtils.js';
import {
  buildTicketMetadataCardHtml,
  renderEnterpriseEmail,
  loadTicketEmailContext,
} from './emailLayoutBuilder.js';
import logger from '../config/logger.js';

const getCsatSecret = () =>
  process.env.CSAT_TOKEN_SECRET || process.env.JWT_SECRET || 'tdesk-csat-default-secret';

/**
 * Gera assinatura HMAC-SHA256 para validar links de avaliação CSAT em 1 clique sem login.
 */
export const signCsatToken = (ticketId, organizationId = '') => {
  return crypto
    .createHmac('sha256', getCsatSecret())
    .update(`${ticketId}:${organizationId}`)
    .digest('hex')
    .slice(0, 32);
};

export const verifyCsatToken = (ticketId, organizationId = '', token = '') => {
  if (!ticketId || !token) return false;
  const expected = signCsatToken(ticketId, organizationId);
  const a = Buffer.from(String(expected));
  const b = Buffer.from(String(token));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

/**
 * Calcula estatísticas agregadas de CSAT a partir de uma lista de tickets.
 */
export const computeCsatStats = (tickets = []) => {
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let totalSent = 0;
  let totalRated = 0;
  let sumRatings = 0;
  let positiveCount = 0; // 4 ou 5 estrelas
  const recentFeedback = [];

  for (const t of tickets) {
    const csat = t?.metadata?.csat;
    if (!csat) continue;
    if (csat.sentAt) totalSent += 1;
    const r = Number(csat.rating);
    if (r >= 1 && r <= 5) {
      totalRated += 1;
      sumRatings += r;
      distribution[r] = (distribution[r] || 0) + 1;
      if (r >= 4) positiveCount += 1;
      recentFeedback.push({
        ticketId: t.id,
        ticketNumber: t.ticketNumber,
        subject: t.subject,
        rating: r,
        comment: csat.comment || '',
        ratedAt: csat.ratedAt || t.updatedAt,
      });
    }
  }

  recentFeedback.sort((a, b) => new Date(b.ratedAt || 0) - new Date(a.ratedAt || 0));

  return {
    totalSent,
    totalRated,
    averageRating: totalRated > 0 ? Number((sumRatings / totalRated).toFixed(2)) : 0,
    satisfactionScore: totalRated > 0 ? Math.round((positiveCount / totalRated) * 100) : 0,
    responseRate: totalSent > 0 ? Math.round((totalRated / totalSent) * 100) : 0,
    distribution,
    recentFeedback: recentFeedback.slice(0, 15),
  };
};

const resolveRequesterEmail = async (ticket) => {
  if (ticket.requester?.email) {
    return { name: ticket.requester.name || 'Cliente', email: ticket.requester.email };
  }
  if (ticket.requesterType === 'client' && ticket.requesterClientUserId) {
    const u = await ClientUser.findByPk(ticket.requesterClientUserId, { attributes: ['name', 'email'] });
    if (u?.email) return { name: u.name, email: u.email };
  }
  if (ticket.requesterType === 'organization' && ticket.requesterOrgUserId) {
    const u = await OrganizationUser.findByPk(ticket.requesterOrgUserId, { attributes: ['name', 'email'] });
    if (u?.email) return { name: u.name, email: u.email };
  }
  if (ticket.requesterUserId || ticket.requesterId) {
    const u = await User.findByPk(ticket.requesterUserId || ticket.requesterId, { attributes: ['name', 'email'] });
    if (u?.email) return { name: u.name, email: u.email };
  }
  return null;
};

/**
 * Envia email de avaliação CSAT em 1 clique (1 a 5 estrelas) ao solicitante quando um ticket é resolvido.
 */
export const sendCsatSurveyEmail = async (ticket) => {
  try {
    if (!ticket) return { skipped: true, reason: 'missing_ticket' };
    if (ticket.metadata?.csat?.sentAt) {
      return { skipped: true, reason: 'already_sent' };
    }

    const org = await Organization.findByPk(ticket.organizationId, {
      attributes: ['id', 'name', 'slug', 'logo', 'primaryColor', 'settings'],
    });
    const emailConfig = org?.settings?.email || {};
    if (emailConfig.csatEnabled === false) {
      return { skipped: true, reason: 'csat_disabled' };
    }

    const requester = await resolveRequesterEmail(ticket);
    if (!requester?.email) {
      return { skipped: true, reason: 'requester_email_missing' };
    }

    const token = signCsatToken(ticket.id, ticket.organizationId);
    const apiBase = (
      process.env.BACKEND_PUBLIC_URL ||
      process.env.API_PUBLIC_URL ||
      'https://tdesk-backend.tatusolutions.com'
    ).replace(/\/+$/, '');
    const [replyTo, ctx] = await Promise.all([
      emailRouterService.getTicketReplyToAddress(ticket),
      loadTicketEmailContext(ticket, { organization: org }),
    ]);

    const ratingLabels = [
      { score: 1, emoji: '😡', label: '1', bg: '#ef4444' },
      { score: 2, emoji: '😕', label: '2', bg: '#f97316' },
      { score: 3, emoji: '😐', label: '3', bg: '#eab308' },
      { score: 4, emoji: '🙂', label: '4', bg: '#84cc16' },
      { score: 5, emoji: '🤩', label: '5', bg: '#10b981' },
    ];

    const buttonsHtml = ratingLabels
      .map(
        (item) => `
          <a href="${apiBase}/api/public/csat/${ticket.id}?rating=${item.score}&token=${token}"
             style="display:inline-block;margin:5px;padding:12px 15px;background-color:${item.bg};color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700;font-size:15px;min-width:48px;text-align:center;">
            ${item.emoji} ${item.label}
          </a>
        `
      )
      .join('');

    const surveyBlockHtml = `
      <div style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:22px 16px;margin:18px 0;text-align:center;">
        <p style="margin:0 0 14px 0;font-size:14px;font-weight:600;color:#1f2937;">
          Clique numa nota de 1 a 5 (leva apenas 1 segundo):
        </p>
        <div>${buttonsHtml}</div>
        <p style="margin:14px 0 0 0;font-size:12px;color:#6b7280;">
          1 = Muito insatisfeito &nbsp;•&nbsp; 5 = Excelente atendimento
        </p>
      </div>
    `;

    const metadataHtml = buildTicketMetadataCardHtml(ticket, {
      ...ctx,
      requesterName: requester.name || ctx.requesterName,
    });

    const portalBase = (
      ticket.requesterType === 'client'
        ? (process.env.CLIENT_PORTAL_URL || 'https://tdesk-cliente.tatusolutions.com')
        : (process.env.ORGANIZATION_PORTAL_URL || 'https://tdesk-organizacao.tatusolutions.com')
    ).replace(/\/+$/, '');

    const html = renderEnterpriseEmail({
      preheader: `O ticket #${ticket.ticketNumber} foi resolvido — avalie o nosso atendimento em 1 clique!`,
      organizationName: ctx.organizationName,
      logoUrl: ctx.logoUrl,
      primaryColor: ctx.primaryColor,
      badgeText: 'Avaliação CSAT',
      badgeTone: 'gold',
      title: 'O seu ticket foi resolvido!',
      subtitle: `Ticket #${ticket.ticketNumber} — ${ticket.subject || 'Sem assunto'}`,
      greeting: `Olá <strong>${escapeHtml(requester.name)}</strong>,`,
      introHtml: `A sua opinião ajuda-nos a melhorar continuamente o atendimento de <strong>${escapeHtml(ctx.organizationName)}</strong>. Como avalia a resolução do seu pedido?`,
      bodyHtml: surveyBlockHtml,
      ticketMetadataHtml: metadataHtml,
      ctaLabel: `Ver Ticket #${ticket.ticketNumber}`,
      ctaUrl: `${portalBase}/tickets/${ticket.id}`,
      canReplyByEmail: Boolean(replyTo),
      replyToAddress: replyTo || '',
      footerReason: 'Inquérito de satisfação enviado após a resolução do seu ticket.',
    });

    const result = await sendTenantEmail({
      organizationId: ticket.organizationId,
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      to: requester.email,
      replyTo: replyTo || undefined,
      subject: `[#${ticket.ticketNumber}] Como avalia o nosso atendimento? — ${ticket.subject || 'Ticket'}`,
      headers: {
        'Auto-Submitted': 'auto-generated',
        'X-TDesk-Auto-Generated': 'true',
        'X-TDesk-Ticket-Number': ticket.ticketNumber,
      },
      html,
      text: `O seu ticket #${ticket.ticketNumber} (${ticket.subject}) foi resolvido! Avalie de 1 a 5: ${apiBase}/api/public/csat/${ticket.id}?rating=5&token=${token}`,
    });

    if (result.success && ticket.update) {
      await ticket
        .update({
          metadata: {
            ...(ticket.metadata || {}),
            csat: {
              ...(ticket.metadata?.csat || {}),
              sentAt: new Date().toISOString(),
            },
          },
        })
        .catch(() => {});
    }

    return result;
  } catch (error) {
    logger.error('Erro ao enviar inquérito CSAT:', error);
    return { success: false, error: error.message };
  }
};

export default {
  signCsatToken,
  verifyCsatToken,
  computeCsatStats,
  sendCsatSurveyEmail,
};
