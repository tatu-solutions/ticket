import logger from '../config/logger.js';

export const DEFAULT_EMAIL_TEMPLATES = {
  auto_response: {
    key: 'auto_response',
    label: 'Confirmação de Ticket Criado (Auto-Resposta)',
    description: 'Enviado automaticamente quando um utilizador abre um ticket por email.',
    variables: ['ticketNumber', 'subject', 'status', 'organizationName', 'portalUrl', 'ticketId'],
    subject: '[#{{ticketNumber}}] {{subject}}',
    html: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
  <div style="background: {{primaryColor}}; padding: 28px; border-radius: 10px 10px 0 0; text-align: center;">
    <h1 style="color: white; margin: 0; font-size: 24px;">Ticket Criado com Sucesso</h1>
  </div>
  <div style="background: #f8f9fa; padding: 28px; border-radius: 0 0 10px 10px;">
    <p style="font-size: 15px; color: #333; line-height: 1.6;">Olá,</p>
    <p style="font-size: 15px; color: #333; line-height: 1.6;">
      Recebemos a sua solicitação e criámos o ticket <strong style="color: {{primaryColor}};">#{{ticketNumber}}</strong>.
    </p>
    <div style="background: white; border-left: 4px solid {{primaryColor}}; padding: 18px; margin: 18px 0; border-radius: 4px;">
      <p style="margin: 0 0 8px 0; color: #666; font-size: 13px;"><strong>Assunto:</strong></p>
      <p style="margin: 0 0 14px 0; color: #333; font-size: 15px;">{{subject}}</p>
      <p style="margin: 0 0 8px 0; color: #666; font-size: 13px;"><strong>Status:</strong></p>
      <p style="margin: 0; color: #333; font-size: 14px;">{{status}}</p>
    </div>
    <p style="font-size: 14px; color: #555; line-height: 1.6;">
      Para adicionar mais informações, basta responder diretamente a este email ou aceder ao portal:
    </p>
    <div style="text-align: center; margin: 24px 0;">
      <a href="{{portalUrl}}/tickets/{{ticketId}}" style="display: inline-block; padding: 12px 26px; background: {{primaryColor}}; color: white; text-decoration: none; border-radius: 6px; font-weight: bold;">
        Ver Ticket #{{ticketNumber}}
      </a>
    </div>
    <p style="font-size: 13px; color: #666; margin-top: 24px; padding-top: 16px; border-top: 1px solid #ddd;">
      Atenciosamente,<br><strong>{{organizationName}}</strong>
    </p>
  </div>
</div>`,
  },
  ticket_reply: {
    key: 'ticket_reply',
    label: 'Resposta Pública de Agente ao Solicitante',
    description: 'Enviado ao solicitante sempre que a equipa técnica responde publicamente no portal.',
    variables: ['ticketNumber', 'subject', 'requesterName', 'authorName', 'messageHtml', 'organizationName', 'ticketUrl'],
    subject: 'Re: [#{{ticketNumber}}] {{subject}}',
    html: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1f2937;">
  <div style="background: {{primaryColor}}; color: #ffffff; padding: 20px 24px; border-radius: 8px 8px 0 0;">
    <p style="margin: 0; font-size: 12px; opacity: 0.9;">{{organizationName}} • Ticket #{{ticketNumber}}</p>
    <h2 style="margin: 6px 0 0 0; font-size: 18px;">{{subject}}</h2>
  </div>
  <div style="background: #ffffff; border: 1px solid #e5e7eb; border-top: none; padding: 24px; border-radius: 0 0 8px 8px;">
    <p style="margin-top: 0;">Olá <strong>{{requesterName}}</strong>,</p>
    <p style="color: #4b5563; font-size: 14px;"><strong>{{authorName}}</strong> respondeu ao seu ticket:</p>
    <div style="background: #f9fafb; border-left: 4px solid {{primaryColor}}; padding: 16px; margin: 16px 0; border-radius: 4px; line-height: 1.6;">
      {{messageHtml}}
    </div>
    <p style="font-size: 13px; color: #6b7280; margin-top: 20px;">
      Pode responder diretamente a este email ou acompanhar pelo portal:
    </p>
    <p style="margin: 16px 0;">
      <a href="{{ticketUrl}}" style="display: inline-block; padding: 10px 20px; background: {{primaryColor}}; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: 600;">
        Ver Ticket #{{ticketNumber}}
      </a>
    </p>
  </div>
</div>`,
  },
  user_not_registered: {
    key: 'user_not_registered',
    label: 'Remetente Não Registado',
    description: 'Enviado quando um email desconhecido tenta abrir ticket e a política é Rejeitar.',
    variables: ['recipientEmail', 'originalSubject', 'organizationName', 'portalUrl'],
    subject: 'Re: {{originalSubject}} - Registo Necessário',
    html: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background: {{primaryColor}}; padding: 28px; border-radius: 10px 10px 0 0; text-align: center;">
    <h1 style="color: white; margin: 0; font-size: 24px;">Registo Necessário — {{organizationName}}</h1>
  </div>
  <div style="background: #f8f9fa; padding: 28px; border-radius: 0 0 10px 10px;">
    <p style="font-size: 15px; color: #333; line-height: 1.6;">Olá,</p>
    <p style="font-size: 15px; color: #333; line-height: 1.6;">
      Recebemos o seu email, mas <strong>não foi possível criar um ticket</strong> porque o endereço
      <strong>{{recipientEmail}}</strong> não está registado no portal da organização <strong>{{organizationName}}</strong>.
    </p>
    <div style="background: #fff3cd; border-left: 4px solid #ffc107; padding: 14px; margin: 18px 0; border-radius: 4px;">
      <p style="margin: 0; color: #856404; font-size: 14px;">
        <strong>Assunto recebido:</strong><br>{{originalSubject}}
      </p>
    </div>
    <p style="font-size: 14px; color: #555; line-height: 1.6;">
      Contacte o administrador de suporte para solicitar o registo do seu email ou aceda diretamente ao portal:
    </p>
    <div style="text-align: center; margin-top: 24px;">
      <a href="{{portalUrl}}" style="display: inline-block; padding: 12px 24px; background: {{primaryColor}}; color: white; text-decoration: none; border-radius: 6px; font-weight: bold;">
        Aceder ao Portal
      </a>
    </div>
  </div>
</div>`,
  },
};

export const TEMPLATE_KEYS = Object.keys(DEFAULT_EMAIL_TEMPLATES);

/**
 * Substitui placeholders {{chave}} pelos valores fornecidos.
 */
export const renderEmailTemplate = (templateStr = '', variables = {}) => {
  return String(templateStr).replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => {
    const value = variables[key];
    return value !== undefined && value !== null ? String(value) : '';
  });
};

/**
 * Combina templates customizados do tenant com os padrões do sistema.
 */
export const mergeTenantTemplates = (storedTemplates = {}) => {
  const result = {};
  for (const key of TEMPLATE_KEYS) {
    const def = DEFAULT_EMAIL_TEMPLATES[key];
    const custom = storedTemplates?.[key];
    result[key] = {
      ...def,
      subject: custom?.subject?.trim() ? custom.subject : def.subject,
      html: custom?.html?.trim() ? custom.html : def.html,
      isCustomized: Boolean(custom?.subject?.trim() || custom?.html?.trim()),
    };
  }
  return result;
};

/**
 * Sanitiza payload de atualização de templates antes de guardar em `Organization.settings.emailTemplates`.
 */
export const buildStoredEmailTemplates = (currentTemplates = {}, updates = {}) => {
  const next = { ...(currentTemplates || {}) };

  for (const key of TEMPLATE_KEYS) {
    if (updates[key] === null || updates[key]?.resetToDefault) {
      delete next[key];
      continue;
    }

    if (updates[key] && typeof updates[key] === 'object') {
      const subject = updates[key].subject !== undefined ? String(updates[key].subject).trim() : (next[key]?.subject || '');
      const html = updates[key].html !== undefined ? String(updates[key].html).trim() : (next[key]?.html || '');
      next[key] = { subject, html, updatedAt: new Date().toISOString() };
    }
  }

  return next;
};

/**
 * Resolve o template efetivo para envio seguindo a cascata:
 * Tenant -> Backoffice Provider -> Padrão do Sistema.
 */
export const resolveTenantEmailTemplate = async (key, { organizationId = null, organization = null } = {}) => {
  const def = DEFAULT_EMAIL_TEMPLATES[key];
  if (!def) {
    throw new Error(`Template desconhecido: ${key}`);
  }

  try {
    let org = organization;
    if (!org && organizationId) {
      const { Organization } = await import('../modules/models/index.js');
      org = await Organization.findByPk(organizationId, { attributes: ['id', 'settings'] });
    }

    const tenantTpl = org?.settings?.emailTemplates?.[key];
    if (tenantTpl && (tenantTpl.subject?.trim() || tenantTpl.html?.trim())) {
      return {
        subject: tenantTpl.subject?.trim() || def.subject,
        html: tenantTpl.html?.trim() || def.html,
        source: 'tenant',
      };
    }

    // Fallback para template configurado no Provider (Backoffice)
    const { Organization } = await import('../modules/models/index.js');
    const provider = await Organization.findOne({
      where: { type: 'provider' },
      attributes: ['id', 'settings'],
    });
    const providerTpl = provider?.settings?.emailTemplates?.[key];
    if (providerTpl && (providerTpl.subject?.trim() || providerTpl.html?.trim())) {
      return {
        subject: providerTpl.subject?.trim() || def.subject,
        html: providerTpl.html?.trim() || def.html,
        source: 'provider',
      };
    }
  } catch (error) {
    logger.debug(`Usando template padrão para ${key}:`, error.message);
  }

  return {
    subject: def.subject,
    html: def.html,
    source: 'default',
  };
};

export default {
  DEFAULT_EMAIL_TEMPLATES,
  TEMPLATE_KEYS,
  renderEmailTemplate,
  mergeTenantTemplates,
  buildStoredEmailTemplates,
  resolveTenantEmailTemplate,
};
