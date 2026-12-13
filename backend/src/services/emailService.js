import { sendEmail } from '../config/email.js';
import emailRouterService from './emailRouterService.js';
import { escapeHtml, formatSafeHtmlText } from '../utils/emailInboundUtils.js';
import logger from '../config/logger.js';

const getOrgPortalUrl = () =>
  (process.env.ORGANIZATION_PORTAL_URL || process.env.FRONTEND_URL || 'https://tdesk-organizacao.tatusolutions.com').replace(/\/+$/, '');

const getClientPortalUrl = () =>
  (process.env.CLIENT_PORTAL_URL || 'https://tdesk-cliente.tatusolutions.com').replace(/\/+$/, '');

/**
 * Template base HTML para emails
 */
const baseTemplate = (title, content) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      line-height: 1.6;
      color: #333;
      background-color: #f4f4f4;
      margin: 0;
      padding: 0;
    }
    .container {
      max-width: 600px;
      margin: 20px auto;
      background: white;
      border-radius: 8px;
      overflow: hidden;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
    }
    .header {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      padding: 30px;
      text-align: center;
    }
    .header h1 {
      margin: 0;
      font-size: 24px;
    }
    .content {
      padding: 30px;
    }
    .button {
      display: inline-block;
      padding: 12px 24px;
      background: #667eea;
      color: white;
      text-decoration: none;
      border-radius: 6px;
      margin: 20px 0;
    }
    .footer {
      background: #f9f9f9;
      padding: 20px;
      text-align: center;
      font-size: 12px;
      color: #666;
      border-top: 1px solid #eee;
    }
    .ticket-info {
      background: #f9f9f9;
      border-left: 4px solid #667eea;
      padding: 15px;
      margin: 20px 0;
    }
    .badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 12px;
      font-size: 12px;
      font-weight: 600;
    }
    .badge-high { background: #fee; color: #c33; }
    .badge-medium { background: #fef3cd; color: #856404; }
    .badge-low { background: #d1ecf1; color: #0c5460; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>${title}</h1>
    </div>
    <div class="content">
      ${content}
    </div>
    <div class="footer">
      <p>Este é um email automático do T-Desk. Por favor não responda.</p>
      <p>&copy; ${new Date().getFullYear()} T-Desk. Todos os direitos reservados.</p>
    </div>
  </div>
</body>
</html>
`;

/**
 * Notificar criação de novo ticket
 */
export const notifyNewTicket = async (ticket, requester, assignee) => {
  try {
    const ticketUrl = `${getOrgPortalUrl()}/tickets/${ticket.id}`;
    const replyTo = (await emailRouterService.getTicketReplyToAddress(ticket)) || undefined;
    
    const content = `
      <p>Olá${assignee ? ` <strong>${escapeHtml(assignee.name)}</strong>` : ''},</p>
      <p>Um novo ticket foi criado${assignee ? ' e atribuído a você' : ''}:</p>
      
      <div class="ticket-info">
        <p><strong>Ticket:</strong> #${escapeHtml(ticket.ticketNumber)}</p>
        <p><strong>Assunto:</strong> ${escapeHtml(ticket.subject)}</p>
        <p><strong>Prioridade:</strong> <span class="badge badge-${escapeHtml(ticket.priority?.toLowerCase() || 'medium')}">${escapeHtml(ticket.priority || 'Média')}</span></p>
        <p><strong>Solicitante:</strong> ${escapeHtml(requester?.name)} (${escapeHtml(requester?.email)})</p>
      </div>
      
      <p><strong>Descrição:</strong></p>
      <p>${formatSafeHtmlText(ticket.description)}</p>
      
      <a href="${ticketUrl}" class="button">Ver Ticket</a>
    `;

    const recipients = [];
    
    // Enviar para agente atribuído
    if (assignee?.email) {
      recipients.push(assignee.email);
    }
    
    for (const email of recipients) {
      await sendEmail({
        organizationId: ticket.organizationId || null,
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        replyTo,
        to: email,
        subject: `[#${ticket.ticketNumber}] Novo Ticket - ${ticket.subject}`,
        headers: { 'X-TDesk-Auto-Generated': 'true', 'X-TDesk-Ticket-Number': ticket.ticketNumber },
        html: baseTemplate('Novo Ticket Criado', content),
        text: `Novo ticket #${ticket.ticketNumber}: ${ticket.subject}\n\nDescrição: ${ticket.description}`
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
    const replyTo = (await emailRouterService.getTicketReplyToAddress(ticket)) || undefined;
    
    const content = `
      <p>Olá,</p>
      <p><strong>${escapeHtml(author?.name)}</strong> adicionou um ${comment.isInternal ? 'comentário interno' : 'comentário'} ao ticket:</p>
      
      <div class="ticket-info">
        <p><strong>Ticket:</strong> #${escapeHtml(ticket.ticketNumber)} - ${escapeHtml(ticket.subject)}</p>
        ${comment.isInternal ? '<p><strong>🔒 Comentário Interno</strong> (visível apenas para agentes)</p>' : ''}
      </div>
      
      <p><strong>Comentário:</strong></p>
      <p>${formatSafeHtmlText(comment.content)}</p>
      
      <a href="${ticketUrl}" class="button">Ver Ticket</a>
    `;

    for (const email of recipients) {
      await sendEmail({
        organizationId: ticket.organizationId || null,
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        replyTo,
        to: email,
        subject: `[#${ticket.ticketNumber}] Novo comentário`,
        headers: { 'X-TDesk-Auto-Generated': 'true', 'X-TDesk-Ticket-Number': ticket.ticketNumber },
        html: baseTemplate('Novo Comentário', content),
        text: `${author?.name || 'Utilizador'} comentou no ticket #${ticket.ticketNumber}:\n\n${comment.content}`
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
    const replyTo = (await emailRouterService.getTicketReplyToAddress(ticket)) || undefined;
    
    const statusLabels = {
      novo: 'Novo',
      em_progresso: 'Em Progresso',
      aguardando_cliente: 'Aguardando Cliente',
      resolvido: 'Resolvido',
      fechado: 'Fechado'
    };

    const content = `
      <p>Olá,</p>
      <p>O status do ticket foi alterado por <strong>${escapeHtml(changedBy?.name)}</strong>:</p>
      
      <div class="ticket-info">
        <p><strong>Ticket:</strong> #${escapeHtml(ticket.ticketNumber)} - ${escapeHtml(ticket.subject)}</p>
        <p><strong>Status Anterior:</strong> ${escapeHtml(statusLabels[oldStatus] || oldStatus)}</p>
        <p><strong>Novo Status:</strong> ${escapeHtml(statusLabels[newStatus] || newStatus)}</p>
      </div>
      
      <a href="${ticketUrl}" class="button">Ver Ticket</a>
    `;

    for (const email of recipients) {
      await sendEmail({
        organizationId: ticket.organizationId || null,
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        replyTo,
        to: email,
        subject: `[#${ticket.ticketNumber}] Status alterado para ${statusLabels[newStatus] || newStatus}`,
        headers: { 'X-TDesk-Auto-Generated': 'true', 'X-TDesk-Ticket-Number': ticket.ticketNumber },
        html: baseTemplate('Status Alterado', content),
        text: `O ticket #${ticket.ticketNumber} teve seu status alterado para ${statusLabels[newStatus] || newStatus}`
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
    const replyTo = (await emailRouterService.getTicketReplyToAddress(ticket)) || undefined;
    
    const content = `
      <p>Olá <strong>${escapeHtml(assignee.name)}</strong>,</p>
      <p>Um ticket foi atribuído a você por <strong>${escapeHtml(assignedBy?.name)}</strong>:</p>
      
      <div class="ticket-info">
        <p><strong>Ticket:</strong> #${escapeHtml(ticket.ticketNumber)}</p>
        <p><strong>Assunto:</strong> ${escapeHtml(ticket.subject)}</p>
        <p><strong>Prioridade:</strong> <span class="badge badge-${escapeHtml(ticket.priority?.toLowerCase() || 'medium')}">${escapeHtml(ticket.priority || 'Média')}</span></p>
      </div>
      
      <p><strong>Descrição:</strong></p>
      <p>${formatSafeHtmlText(ticket.description)}</p>
      
      <a href="${ticketUrl}" class="button">Ver Ticket</a>
    `;

    await sendEmail({
      organizationId: ticket.organizationId || null,
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      replyTo,
      to: assignee.email,
      subject: `[#${ticket.ticketNumber}] Ticket atribuído a você`,
      headers: { 'X-TDesk-Auto-Generated': 'true', 'X-TDesk-Ticket-Number': ticket.ticketNumber },
      html: baseTemplate('Ticket Atribuído', content),
      text: `O ticket #${ticket.ticketNumber} foi atribuído a você`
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
    const replyTo = (await emailRouterService.getTicketReplyToAddress(ticket)) || undefined;
    
    const content = `
      <p>Olá <strong>${escapeHtml(ticket.requester.name)}</strong>,</p>
      <p>Há uma nova resposta no seu ticket:</p>
      
      <div class="ticket-info">
        <p><strong>Ticket:</strong> #${escapeHtml(ticket.ticketNumber)} - ${escapeHtml(ticket.subject)}</p>
        <p><strong>Respondido por:</strong> ${escapeHtml(agent?.name)}</p>
      </div>
      
      <p><strong>Resposta:</strong></p>
      <p>${formatSafeHtmlText(comment.content)}</p>
      
      <a href="${ticketUrl}" class="button">Ver Ticket</a>
    `;

    await sendEmail({
      organizationId: ticket.organizationId || null,
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      replyTo,
      to: ticket.requester.email,
      subject: `[#${ticket.ticketNumber}] Nova resposta no seu ticket`,
      headers: { 'X-TDesk-Auto-Generated': 'true', 'X-TDesk-Ticket-Number': ticket.ticketNumber },
      html: baseTemplate('Nova Resposta', content),
      text: `Há uma nova resposta no seu ticket #${ticket.ticketNumber}`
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
    const verificationUrl = `${process.env.FRONTEND_URL || 'http://localhost:5176'}/onboarding?verify=${token}&email=${encodeURIComponent(email)}`;
    
    const content = `
      <p>Olá <strong>${name}</strong>,</p>
      <p>Bem-vindo ao <strong>T-Desk</strong>! Para completar o registo da sua organização <strong>${organizationName}</strong>, precisa de verificar o seu email.</p>
      
      <div class="verification-code" style="background: #f8f9fa; border: 1px solid #e9ecef; border-radius: 8px; padding: 20px; text-align: center; margin: 20px 0;">
        <h2 style="margin: 0; color: #495057; font-size: 32px; letter-spacing: 8px; font-family: 'Courier New', monospace;">${token}</h2>
        <p style="margin: 10px 0 0 0; color: #6c757d; font-size: 14px;">Código de verificação</p>
      </div>
      
      <p>Copie este código e cole no formulário de onboarding, ou clique no botão abaixo:</p>
      
      <a href="${verificationUrl}" class="button">Verificar Email</a>
      
      <p style="margin-top: 30px; font-size: 14px; color: #6c757d;">
        Se não solicitou este registo, pode ignorar este email.<br>
        Este código expira em 24 horas por motivos de segurança.
      </p>
    `;

    await sendEmail({
      to: email,
      subject: `Verifique seu email - ${organizationName} | T-Desk`,
      html: baseTemplate('Verificação de Email', content),
      text: `Código de verificação: ${token}. Use este código para completar o registo da sua organização ${organizationName} no T-Desk.`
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
export const sendWelcomeEmail = async (email, name, organizationName, portalUrl, adminPassword) => {
  try {
    const content = `
      <p>Olá <strong>${name}</strong>,</p>
      <p>🎉 <strong>Parabéns!</strong> A sua organização <strong>${organizationName}</strong> está pronta para usar o T-Desk!</p>
      
      <div class="info-box" style="background: #e8f5e8; border: 1px solid #c3e6c3; border-radius: 8px; padding: 20px; margin: 20px 0;">
        <h3 style="margin: 0 0 15px 0; color: #155724;">🚀 Detalhes de Acesso</h3>
        <p style="margin: 5px 0;"><strong>URL do Portal:</strong> <a href="${portalUrl}">${portalUrl}</a></p>
        <p style="margin: 5px 0;"><strong>Email:</strong> ${email}</p>
        <p style="margin: 5px 0;"><strong>Plano:</strong> Profissional (Trial de 14 dias)</p>
      </div>
      
      <p><strong>Próximos passos:</strong></p>
      <ul style="line-height: 1.8;">
        <li>Acesse o seu portal usando o link acima</li>
        <li>Configure a estrutura da sua organização (departamentos, utilizadores)</li>
        <li>Personalize as configurações do sistema</li>
        <li>Comece a usar o sistema de tickets</li>
      </ul>
      
      <a href="${portalUrl}" class="button">Acessar Portal</a>
      
      <div class="support-info" style="background: #f8f9fa; border-left: 4px solid #667eea; padding: 15px; margin: 30px 0;">
        <p style="margin: 0;"><strong>Precisa de ajuda?</strong></p>
        <p style="margin: 5px 0 0 0;">Nossa equipa de suporte está pronta para ajudar: <a href="mailto:suporte@t-desk.com">suporte@t-desk.com</a></p>
      </div>
    `;

    await sendEmail({
      to: email,
      subject: `🎉 Bem-vindo ao T-Desk - ${organizationName}`,
      html: baseTemplate('Bem-vindo ao T-Desk!', content),
      text: `Bem-vindo ao T-Desk! Sua organização ${organizationName} está pronta. Acesse: ${portalUrl}`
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

    const content = `
      <p>Olá <strong>${escapeHtml(name)}</strong>,</p>
      <p>A empresa <strong>${escapeHtml(clientName)}</strong> foi configurada no T-Desk por <strong>${escapeHtml(tenantName || 'a sua equipa de suporte')}</strong>.</p>

      <div class="info-box" style="background: #e8f0ff; border: 1px solid #c3d4ff; border-radius: 8px; padding: 20px; margin: 20px 0;">
        <h3 style="margin: 0 0 15px 0; color: #1d4ed8;">🔐 Acesso ao Portal do Cliente</h3>
        <p style="margin: 5px 0;"><strong>Portal:</strong> <a href="${accessUrl}">${accessUrl}</a></p>
        <p style="margin: 5px 0;"><strong>Email:</strong> ${escapeHtml(email)}</p>
      </div>

      <p><strong>Próximos passos sugeridos:</strong></p>
      <ul style="line-height: 1.8;">
        <li>Acesse o portal com o email acima (a password definida no registo inicial)</li>
        <li>Configure a estrutura da sua empresa (departamentos, equipas, contactos)</li>
        <li>Crie outros utilizadores e atribua roles personalizados</li>
        <li>Disponibilize a base de conhecimento e canais de suporte aos seus colaboradores</li>
      </ul>

      <a href="${accessUrl}" class="button">Entrar no Portal do Cliente</a>

      <div class="support-info" style="background: #f8f9fa; border-left: 4px solid #1d4ed8; padding: 15px; margin: 30px 0;">
        <p style="margin: 0;"><strong>Precisa de ajuda?</strong></p>
        <p style="margin: 5px 0 0 0;">Contacte a equipa de suporte do T-Desk ou o administrador da organização ${escapeHtml(tenantName || '')}.</p>
      </div>
    `;

    await sendEmail({
      organizationId,
      to: email,
      subject: `Bem-vindo ao Portal do Cliente - ${clientName}`,
      html: baseTemplate('Portal do Cliente disponível', content),
      text: `Portal do Cliente disponível para ${clientName}. Acesse ${accessUrl} com o email ${email}.`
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

    const fallbackPortalUrl = normalizedPortalType === 'client'
      ? (process.env.CLIENT_PORTAL_URL || 'http://localhost:5174')
      : normalizedPortalType === 'provider'
        ? (process.env.BACKOFFICE_PORTAL_URL || 'http://localhost:5175')
        : (process.env.ORGANIZATION_PORTAL_URL || 'http://localhost:5173');

    const portalLabel = normalizedPortalType === 'client'
      ? 'do cliente'
      : normalizedPortalType === 'provider'
        ? 'do backoffice'
        : 'da organização';

    const baseUrl = (portalUrl || fallbackPortalUrl).replace(/\/$/, '');
    const resetUrl = `${baseUrl}/reset-password?token=${token}&email=${encodeURIComponent(email)}&type=${normalizedPortalType}`;

    const content = `
      <p>Olá <strong>${name || 'utilizador'}</strong>,</p>
      <p>Recebemos um pedido para redefinir a sua senha no portal ${portalLabel}.</p>
      <p>Utilize o código abaixo ou clique no botão para continuar:</p>

      <div class="verification-code" style="background: #f5f5f5; border: 1px solid #e5e7eb; border-radius: 8px; padding: 18px; text-align: center; margin: 24px 0;">
        <h2 style="margin: 0; color: #111827; font-size: 24px; letter-spacing: 3px; font-family: 'Courier New', monospace;">${token}</h2>
        <p style="margin: 8px 0 0 0; color: #6b7280; font-size: 14px;">Token de recuperação (válido por 60 minutos)</p>
      </div>

      <a href="${resetUrl}" class="button" style="background: #2563eb;">Redefinir senha</a>

      <p style="font-size: 14px; color: #6b7280; margin-top: 24px;">
        Se não solicitou esta alteração, pode ignorar este email. O seu acesso continuará seguro.
      </p>
    `;

    const result = await sendEmail({
      to: email,
      subject: 'Recuperação de senha | T-Desk',
      html: baseTemplate('Recuperar senha', content),
      text: `Utilize este token para redefinir a sua senha: ${token}. Link rápido: ${resetUrl}`,
      organizationId: normalizedPortalType === 'provider' ? null : organizationId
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
  sendPasswordResetEmail
};
