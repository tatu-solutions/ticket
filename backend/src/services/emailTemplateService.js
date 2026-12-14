import logger from '../config/logger.js';

export const DEFAULT_EMAIL_TEMPLATES = {
  auto_response: {
    key: 'auto_response',
    label: 'Confirmação de Ticket Criado (Auto-Resposta)',
    description: 'Enviado automaticamente quando um utilizador abre um ticket por email ou portal.',
    variables: [
      'ticketNumber',
      'subject',
      'status',
      'priority',
      'requesterName',
      'unitName',
      'createdAt',
      'organizationName',
      'portalUrl',
      'ticketId',
    ],
    subject: '[#{{ticketNumber}}] Ticket criado: {{subject}}',
    html: `<!DOCTYPE html>
<html lang="pt">
<body style="margin:0;padding:0;background-color:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#1f2937;">
  <div style="display:none;max-height:0;overflow:hidden;font-size:1px;line-height:1px;opacity:0;">Ticket #{{ticketNumber}} recebido por {{organizationName}} — {{subject}}&#847;&zwnj;&nbsp;</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background-color:#f3f4f6;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;">
          <tr>
            <td>
              <p style="margin:0 0 10px 0;text-align:center;font-size:11px;color:#9ca3af;">&#8212;&#8212; Responda acima desta linha &#8212;&#8212;</p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background-color:{{primaryColor}};">
                <tr>
                  <td style="padding:20px 26px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="vertical-align:middle;font-size:15px;font-weight:700;color:#ffffff;">{{organizationHeader}}</td>
                        <td align="right" style="vertical-align:middle;">
                          <span style="display:inline-block;padding:4px 11px;border-radius:999px;font-size:11px;font-weight:700;text-transform:uppercase;background-color:#dbeafe;color:#1d4ed8;">Novo Ticket</span>
                        </td>
                      </tr>
                    </table>
                    <h1 style="margin:14px 0 0 0;font-size:20px;color:#ffffff;">Recebemos a sua solicitação</h1>
                    <p style="margin:6px 0 0 0;font-size:13px;color:rgba(255,255,255,0.9);">Ticket #{{ticketNumber}}</p>
                  </td>
                </tr>
              </table>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="padding:26px;">
                    <p style="margin:0 0 12px 0;font-size:15px;color:#111827;">Olá <strong>{{requesterName}}</strong>,</p>
                    <p style="margin:0 0 16px 0;font-size:14px;color:#374151;line-height:1.6;">
                      Confirmamos a abertura do seu pedido de suporte <strong style="color:{{primaryColor}};">#{{ticketNumber}}</strong>. A nossa equipa já foi notificada e dará seguimento em breve.
                    </p>
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:separate;border-spacing:0;background-color:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;margin:18px 0;">
                      <tr>
                        <td style="padding:9px 14px;width:130px;font-size:12px;font-weight:600;color:#6b7280;text-transform:uppercase;">Ticket</td>
                        <td style="padding:9px 14px;font-size:14px;color:#111827;font-weight:700;">#{{ticketNumber}}</td>
                      </tr>
                      <tr>
                        <td style="padding:9px 14px;width:130px;font-size:12px;font-weight:600;color:#6b7280;text-transform:uppercase;border-top:1px solid #e5e7eb;">Assunto</td>
                        <td style="padding:9px 14px;font-size:14px;color:#111827;font-weight:600;border-top:1px solid #e5e7eb;">{{subject}}</td>
                      </tr>
                      <tr>
                        <td style="padding:9px 14px;width:130px;font-size:12px;font-weight:600;color:#6b7280;text-transform:uppercase;border-top:1px solid #e5e7eb;">Estado</td>
                        <td style="padding:9px 14px;font-size:14px;color:#1f2937;border-top:1px solid #e5e7eb;">{{status}}</td>
                      </tr>
                      <tr>
                        <td style="padding:9px 14px;width:130px;font-size:12px;font-weight:600;color:#6b7280;text-transform:uppercase;border-top:1px solid #e5e7eb;">Prioridade</td>
                        <td style="padding:9px 14px;font-size:14px;color:#1f2937;border-top:1px solid #e5e7eb;">{{priority}}</td>
                      </tr>
                      {{extraMetadataRows}}
                    </table>
                    <div style="text-align:center;margin:24px 0 14px 0;">
                      <a href="{{portalUrl}}/tickets/{{ticketId}}" style="display:inline-block;padding:13px 28px;background-color:{{primaryColor}};color:#ffffff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:700;">
                        Acompanhar Ticket #{{ticketNumber}}
                      </a>
                    </div>
                    <div style="margin-top:18px;padding:12px 14px;background-color:#eff6ff;border:1px solid #bfdbfe;border-radius:6px;font-size:12px;color:#1e40af;line-height:1.5;">
                      💬 <strong>Precisa de acrescentar detalhes?</strong> Basta responder diretamente a este email ou anexar ficheiros para atualizar o ticket.
                    </div>
                  </td>
                </tr>
              </table>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background-color:#f9fafb;border-top:1px solid #e5e7eb;">
                <tr>
                  <td style="padding:18px 26px;text-align:center;font-size:12px;color:#6b7280;">
                    Atenciosamente, <strong>{{organizationName}}</strong> • Powered by T-Desk
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`,
  },
  ticket_reply: {
    key: 'ticket_reply',
    label: 'Resposta Pública de Agente ao Solicitante',
    description: 'Enviado ao solicitante sempre que a equipa técnica responde publicamente no portal.',
    variables: [
      'ticketNumber',
      'subject',
      'status',
      'priority',
      'requesterName',
      'authorName',
      'messageHtml',
      'organizationName',
      'ticketUrl',
    ],
    subject: 'Re: [#{{ticketNumber}}] {{subject}}',
    html: `<!DOCTYPE html>
<html lang="pt">
<body style="margin:0;padding:0;background-color:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#1f2937;">
  <div style="display:none;max-height:0;overflow:hidden;font-size:1px;line-height:1px;opacity:0;">{{authorName}} respondeu ao ticket #{{ticketNumber}} ({{subject}})&#847;&zwnj;&nbsp;</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background-color:#f3f4f6;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;">
          <tr>
            <td>
              <p style="margin:0 0 10px 0;text-align:center;font-size:11px;color:#9ca3af;">&#8212;&#8212; Responda acima desta linha &#8212;&#8212;</p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background-color:{{primaryColor}};">
                <tr>
                  <td style="padding:20px 26px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="vertical-align:middle;font-size:15px;font-weight:700;color:#ffffff;">{{organizationHeader}}</td>
                        <td align="right" style="vertical-align:middle;">
                          <span style="display:inline-block;padding:4px 11px;border-radius:999px;font-size:11px;font-weight:700;text-transform:uppercase;background-color:#e0e7ff;color:#3730a3;">Nova Resposta</span>
                        </td>
                      </tr>
                    </table>
                    <h1 style="margin:14px 0 0 0;font-size:19px;color:#ffffff;">{{subject}}</h1>
                    <p style="margin:6px 0 0 0;font-size:13px;color:rgba(255,255,255,0.9);">Ticket #{{ticketNumber}} • Estado: {{status}}</p>
                  </td>
                </tr>
              </table>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="padding:26px;">
                    <p style="margin:0 0 12px 0;font-size:15px;color:#111827;">Olá <strong>{{requesterName}}</strong>,</p>
                    <p style="margin:0 0 14px 0;font-size:14px;color:#4b5563;"><strong>{{authorName}}</strong> adicionou uma nova resposta ao seu ticket:</p>
                    <div style="background-color:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid {{primaryColor}};padding:16px 18px;margin:16px 0;border-radius:8px;font-size:14px;line-height:1.65;color:#1f2937;">
                      {{messageHtml}}
                    </div>
                    {{metadataCardHtml}}
                    <div style="text-align:center;margin:24px 0 14px 0;">
                      <a href="{{ticketUrl}}" style="display:inline-block;padding:13px 28px;background-color:{{primaryColor}};color:#ffffff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:700;">
                        Ver Ticket #{{ticketNumber}}
                      </a>
                    </div>
                    <div style="margin-top:18px;padding:12px 14px;background-color:#eff6ff;border:1px solid #bfdbfe;border-radius:6px;font-size:12px;color:#1e40af;line-height:1.5;">
                      💬 <strong>Resposta direta ativa:</strong> pode responder diretamente a este email para continuar a conversa no ticket.
                    </div>
                  </td>
                </tr>
              </table>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background-color:#f9fafb;border-top:1px solid #e5e7eb;">
                <tr>
                  <td style="padding:18px 26px;text-align:center;font-size:12px;color:#6b7280;">
                    Atenciosamente, <strong>{{organizationName}}</strong> • Powered by T-Desk
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`,
  },
  user_not_registered: {
    key: 'user_not_registered',
    label: 'Remetente Não Registado',
    description: 'Enviado quando um email desconhecido tenta abrir ticket e a política é Rejeitar.',
    variables: ['recipientEmail', 'originalSubject', 'organizationName', 'portalUrl'],
    subject: 'Re: {{originalSubject}} — Registo Necessário',
    html: `<!DOCTYPE html>
<html lang="pt">
<body style="margin:0;padding:0;background-color:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#1f2937;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background-color:#f3f4f6;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;">
          <tr>
            <td style="background-color:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background-color:{{primaryColor}};">
                <tr>
                  <td style="padding:20px 26px;">
                    <span style="display:inline-block;padding:4px 11px;border-radius:999px;font-size:11px;font-weight:700;text-transform:uppercase;background-color:#fef3c7;color:#92400e;">Acesso Restrito</span>
                    <h1 style="margin:12px 0 0 0;font-size:20px;color:#ffffff;">Registo Necessário — {{organizationName}}</h1>
                  </td>
                </tr>
              </table>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="padding:26px;">
                    <p style="margin:0 0 12px 0;font-size:15px;color:#111827;">Olá,</p>
                    <p style="margin:0 0 16px 0;font-size:14px;color:#374151;line-height:1.6;">
                      Recebemos o seu email, mas <strong>não foi possível abrir um ticket</strong> porque o endereço
                      <strong>{{recipientEmail}}</strong> ainda não está registado no portal de suporte de <strong>{{organizationName}}</strong>.
                    </p>
                    <div style="background-color:#fffbeb;border:1px solid #fcd34d;border-left:4px solid #f59e0b;padding:14px 16px;margin:18px 0;border-radius:8px;">
                      <p style="margin:0;color:#92400e;font-size:13px;">
                        <strong>Assunto recebido:</strong><br/>{{originalSubject}}
                      </p>
                    </div>
                    <p style="margin:0 0 16px 0;font-size:14px;color:#4b5563;line-height:1.6;">
                      Contacte o administrador da sua conta para ativar o seu endereço de email ou aceda diretamente ao portal:
                    </p>
                    <div style="text-align:center;margin:24px 0 8px 0;">
                      <a href="{{portalUrl}}" style="display:inline-block;padding:13px 28px;background-color:{{primaryColor}};color:#ffffff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:700;">
                        Aceder ao Portal
                      </a>
                    </div>
                  </td>
                </tr>
              </table>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background-color:#f9fafb;border-top:1px solid #e5e7eb;">
                <tr>
                  <td style="padding:18px 26px;text-align:center;font-size:12px;color:#6b7280;">
                    <strong>{{organizationName}}</strong> • Powered by T-Desk
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`,
  },
  sla_alert: {
    key: 'sla_alert',
    label: 'Alerta / Violação de SLA (Equipa Interna)',
    description: 'Enviado aos agentes e administradores quando um ticket atinge 75%/90% do SLA ou ultrapassa o prazo.',
    variables: [
      'ticketNumber',
      'subject',
      'slaTitle',
      'slaSummary',
      'slaHighlightHtml',
      'metadataCardHtml',
      'status',
      'priority',
      'organizationName',
      'ticketUrl',
    ],
    subject: '[#{{ticketNumber}}] {{slaTitle}} — {{subject}}',
    html: `<!DOCTYPE html>
<html lang="pt">
<body style="margin:0;padding:0;background-color:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#1f2937;">
  <div style="display:none;max-height:0;overflow:hidden;font-size:1px;line-height:1px;opacity:0;">{{slaSummary}}&#847;&zwnj;&nbsp;</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background-color:#f3f4f6;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;">
          <tr>
            <td style="background-color:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background-color:{{primaryColor}};">
                <tr>
                  <td style="padding:20px 26px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="vertical-align:middle;font-size:15px;font-weight:700;color:#ffffff;">{{organizationHeader}}</td>
                        <td align="right" style="vertical-align:middle;">
                          <span style="display:inline-block;padding:4px 11px;border-radius:999px;font-size:11px;font-weight:700;text-transform:uppercase;background-color:{{slaBadgeBg}};color:{{slaBadgeColor}};">{{slaBadgeText}}</span>
                        </td>
                      </tr>
                    </table>
                    <h1 style="margin:14px 0 0 0;font-size:20px;color:#ffffff;">{{slaTitle}}</h1>
                    <p style="margin:6px 0 0 0;font-size:13px;color:rgba(255,255,255,0.9);">Ticket #{{ticketNumber}} — {{subject}}</p>
                  </td>
                </tr>
              </table>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="padding:26px;">
                    {{slaHighlightHtml}}
                    {{metadataCardHtml}}
                    <div style="text-align:center;margin:24px 0 10px 0;">
                      <a href="{{ticketUrl}}" style="display:inline-block;padding:13px 28px;background-color:{{primaryColor}};color:#ffffff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:700;">
                        Abrir Ticket #{{ticketNumber}} no Portal
                      </a>
                    </div>
                  </td>
                </tr>
              </table>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background-color:#f9fafb;border-top:1px solid #e5e7eb;">
                <tr>
                  <td style="padding:18px 26px;text-align:center;font-size:12px;color:#6b7280;">
                    Alerta automático de monitorização SLA • <strong>{{organizationName}}</strong> • Powered by T-Desk
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`,
  },
  ticket_update: {
    key: 'ticket_update',
    label: 'Atualização Geral de Ticket',
    description: 'Enviado quando há alterações de estado, prioridade, atribuição ou comentários relevantes.',
    variables: [
      'ticketNumber',
      'subject',
      'status',
      'priority',
      'changesHtml',
      'commentHtml',
      'metadataCardHtml',
      'organizationName',
      'ticketUrl',
    ],
    subject: '[#{{ticketNumber}}] Atualização: {{subject}}',
    html: `<!DOCTYPE html>
<html lang="pt">
<body style="margin:0;padding:0;background-color:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#1f2937;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background-color:#f3f4f6;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;">
          <tr>
            <td style="background-color:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background-color:{{primaryColor}};">
                <tr>
                  <td style="padding:20px 26px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="vertical-align:middle;font-size:15px;font-weight:700;color:#ffffff;">{{organizationHeader}}</td>
                        <td align="right" style="vertical-align:middle;">
                          <span style="display:inline-block;padding:4px 11px;border-radius:999px;font-size:11px;font-weight:700;text-transform:uppercase;background-color:#dbeafe;color:#1d4ed8;">Atualização</span>
                        </td>
                      </tr>
                    </table>
                    <h1 style="margin:14px 0 0 0;font-size:20px;color:#ffffff;">Atualização do Ticket #{{ticketNumber}}</h1>
                    <p style="margin:6px 0 0 0;font-size:13px;color:rgba(255,255,255,0.9);">{{subject}}</p>
                  </td>
                </tr>
              </table>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="padding:26px;">
                    {{changesHtml}}
                    {{commentHtml}}
                    {{metadataCardHtml}}
                    <div style="text-align:center;margin:24px 0 10px 0;">
                      <a href="{{ticketUrl}}" style="display:inline-block;padding:13px 28px;background-color:{{primaryColor}};color:#ffffff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:700;">
                        Ver Ticket #{{ticketNumber}}
                      </a>
                    </div>
                  </td>
                </tr>
              </table>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background-color:#f9fafb;border-top:1px solid #e5e7eb;">
                <tr>
                  <td style="padding:18px 26px;text-align:center;font-size:12px;color:#6b7280;">
                    <strong>{{organizationName}}</strong> • Powered by T-Desk
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`,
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
