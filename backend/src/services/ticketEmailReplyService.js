import { v4 as uuidv4 } from 'uuid';
import { Comment, Organization, OrganizationUser, ClientUser, User } from '../modules/models/index.js';
import emailRouterService from './emailRouterService.js';
import { sendTenantEmail } from './tenantEmailService.js';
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
    const escapedContent = String(comment.content || '').replace(/\n/g, '<br/>');

    const headers = {
      'Message-ID': newMessageId,
      'X-TDesk-Ticket-Number': ticket.ticketNumber,
      'X-TDesk-Ticket-ID': ticket.id,
    };
    if (lastMessageId) {
      headers['In-Reply-To'] = lastMessageId;
      headers['References'] = references.join(' ');
    }

    const result = await sendTenantEmail({
      organizationId: ticket.organizationId,
      to: requester.email,
      replyTo: replyToUnitEmail || undefined,
      subject: `Re: [#${ticket.ticketNumber}] ${ticket.subject}`,
      headers,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1f2937;">
          <div style="background: ${primaryColor}; color: #ffffff; padding: 20px 24px; border-radius: 8px 8px 0 0;">
            <p style="margin: 0; font-size: 12px; opacity: 0.9;">${orgName} • Ticket #${ticket.ticketNumber}</p>
            <h2 style="margin: 6px 0 0 0; font-size: 18px;">${ticket.subject}</h2>
          </div>
          <div style="background: #ffffff; border: 1px solid #e5e7eb; border-top: none; padding: 24px; border-radius: 0 0 8px 8px;">
            <p style="margin-top: 0;">Olá <strong>${requester.name || 'Cliente'}</strong>,</p>
            <p style="color: #4b5563; font-size: 14px;"><strong>${authorName || 'Equipa de Suporte'}</strong> respondeu ao seu ticket:</p>
            <div style="background: #f9fafb; border-left: 4px solid ${primaryColor}; padding: 16px; margin: 16px 0; border-radius: 4px; line-height: 1.6;">
              ${escapedContent}
            </div>
            <p style="font-size: 13px; color: #6b7280; margin-top: 20px;">
              Pode responder diretamente a este email ou acompanhar pelo portal:
            </p>
            <p style="margin: 16px 0;">
              <a href="${ticketUrl}" style="display: inline-block; padding: 10px 20px; background: ${primaryColor}; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: 600;">
                Ver Ticket #${ticket.ticketNumber}
              </a>
            </p>
          </div>
        </div>
      `,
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
