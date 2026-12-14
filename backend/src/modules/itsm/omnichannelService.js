import crypto from 'crypto';
import axios from 'axios';
import { Organization } from '../models/index.js';
import { encryptSecret, decryptSecret, maskSecret } from '../../utils/secretCrypto.js';
import logger from '../../config/logger.js';

export const VALID_CHANNEL_TYPES = ['slack', 'teams', 'whatsapp', 'webhook'];
export const VALID_OMNICHANNEL_EVENTS = [
  'ticket.created',
  'ticket.commented',
  'ticket.resolved',
  'sla.warning',
  'sla.violated',
  'problem.created',
  'change.cab_review'
];

const EVENT_LABELS = {
  'ticket.created': '🎫 Novo Ticket Criado',
  'ticket.commented': '💬 Nova Resposta em Ticket',
  'ticket.resolved': '✅ Ticket Resolvido',
  'sla.warning': '⚠️ Aviso de SLA Próximo do Limite',
  'sla.violated': '🚨 Violação de SLA Detetada',
  'problem.created': '🐞 Novo Problema ITIL Registado',
  'change.cab_review': '🔁 Mudança (RFC) Submetida ao CAB',
  'omnichannel.test': '🧪 Teste de Ligação T-Desk Omnichannel'
};

/**
 * Valida URL de webhook externo bloqueando protocolos não HTTP(S) e destinos internos/SSRF.
 */
export const isSafeOutboundWebhookUrl = (rawUrl) => {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    if (!['http:', 'https:'].includes(parsed.protocol)) return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '::1' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('169.254.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
};

/**
 * Gera assinatura HMAC-SHA256 (`sha256=<hex>`) para webhooks genéricos.
 */
export const signWebhookBody = (payloadString, secret) => {
  if (!secret) return null;
  const digest = crypto
    .createHmac('sha256', String(secret))
    .update(String(payloadString || ''))
    .digest('hex');
  return `sha256=${digest}`;
};

export const formatSlackPayload = (event, data = {}) => {
  const title = EVENT_LABELS[event] || `Notificação T-Desk (${event})`;
  const fields = Object.entries(data)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .slice(0, 8)
    .map(([k, v]) => ({
      type: 'mrkdwn',
      text: `*${k}:*\n${String(v)}`
    }));

  return {
    text: `${title}${data.ticketNumber ? ` — ${data.ticketNumber}` : ''}${data.title ? ` — ${data.title}` : ''}`,
    blocks: [
      {
        type: 'header',
        text: { type: 'plain_text', text: title.slice(0, 150) }
      },
      ...(fields.length > 0 ? [{ type: 'section', fields }] : []),
      {
        type: 'context',
        elements: [
          { type: 'mrkdwn', text: `T-Desk Enterprise • Evento: \`${event}\` • ${new Date().toISOString()}` }
        ]
      }
    ]
  };
};

export const formatTeamsPayload = (event, data = {}) => {
  const title = EVENT_LABELS[event] || `Notificação T-Desk (${event})`;
  const themeColor = event === 'sla.violated' ? 'DC2626' : event === 'sla.warning' ? 'F59E0B' : '2563EB';
  const facts = Object.entries(data)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .slice(0, 10)
    .map(([name, value]) => ({ name: String(name), value: String(value) }));

  return {
    '@type': 'MessageCard',
    '@context': 'http://schema.org/extensions',
    themeColor,
    summary: title,
    sections: [
      {
        activityTitle: title,
        activitySubtitle: `T-Desk • ${event}`,
        facts,
        markdown: true
      }
    ]
  };
};

export const formatWhatsappPayload = (event, data = {}, channel = {}) => {
  const title = EVENT_LABELS[event] || `T-Desk (${event})`;
  const lines = [
    `*${title}*`,
    ...Object.entries(data)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .slice(0, 8)
      .map(([k, v]) => `• *${k}:* ${String(v)}`)
  ];
  const bodyText = lines.join('\n');

  return {
    messaging_product: 'whatsapp',
    to: channel.whatsappRecipient || undefined,
    type: 'text',
    text: { body: bodyText },
    // Campos adicionais compatíveis com gateways Evolution / Z-API / Make / n8n
    event,
    phone: channel.whatsappRecipient || undefined,
    message: bodyText,
    data
  };
};

export const buildChannelPayload = (channel, event, data = {}) => {
  switch (channel.type) {
    case 'slack':
      return formatSlackPayload(event, data);
    case 'teams':
      return formatTeamsPayload(event, data);
    case 'whatsapp':
      return formatWhatsappPayload(event, data, channel);
    default:
      return {
        event,
        timestamp: new Date().toISOString(),
        source: 't-desk',
        data
      };
  }
};

/**
 * Sanitiza um canal Omnichannel para devolver ao frontend sem expor segredos em texto claro.
 */
export const sanitizeChannelForClient = (channel = {}) => {
  const rawUrl = decryptSecret(channel.webhookUrl || '');
  const rawToken = decryptSecret(channel.apiToken || '');
  const rawSecret = decryptSecret(channel.signingSecret || '');

  let maskedUrl = '';
  if (rawUrl) {
    try {
      const u = new URL(rawUrl);
      maskedUrl = `${u.protocol}//${u.host}${u.pathname.slice(0, 18)}***`;
    } catch {
      maskedUrl = maskSecret(rawUrl);
    }
  }

  return {
    id: channel.id,
    name: channel.name,
    type: channel.type,
    isActive: channel.isActive !== false,
    events: Array.isArray(channel.events) ? channel.events : [],
    whatsappRecipient: channel.whatsappRecipient || '',
    hasWebhookUrl: Boolean(rawUrl),
    maskedWebhookUrl: maskedUrl,
    hasApiToken: Boolean(rawToken),
    maskedApiToken: rawToken ? maskSecret(rawToken) : '',
    hasSigningSecret: Boolean(rawSecret),
    lastSuccessAt: channel.lastSuccessAt || null,
    lastError: channel.lastError || null,
    createdAt: channel.createdAt || null
  };
};

/**
 * Prepara canal para persistência segura em `organization.settings.omnichannelChannels`.
 */
export const buildStoredChannel = (existing = {}, updates = {}) => {
  const webhookUrlInput = updates.webhookUrl !== undefined ? String(updates.webhookUrl || '').trim() : '';
  const apiTokenInput = updates.apiToken !== undefined ? String(updates.apiToken || '').trim() : '';
  const signingSecretInput = updates.signingSecret !== undefined ? String(updates.signingSecret || '').trim() : '';

  const events = Array.isArray(updates.events)
    ? updates.events.filter((e) => VALID_OMNICHANNEL_EVENTS.includes(e))
    : (Array.isArray(existing.events) ? existing.events : ['ticket.created', 'sla.violated']);

  return {
    id: existing.id || crypto.randomUUID(),
    name: String(updates.name ?? existing.name ?? 'Canal Omnichannel').trim().slice(0, 100),
    type: VALID_CHANNEL_TYPES.includes(updates.type) ? updates.type : (existing.type || 'slack'),
    isActive: updates.isActive !== undefined ? Boolean(updates.isActive) : (existing.isActive !== false),
    events,
    whatsappRecipient: updates.whatsappRecipient !== undefined
      ? String(updates.whatsappRecipient || '').trim().slice(0, 60)
      : (existing.whatsappRecipient || ''),
    webhookUrl: webhookUrlInput ? encryptSecret(webhookUrlInput) : (existing.webhookUrl || ''),
    apiToken: apiTokenInput ? encryptSecret(apiTokenInput) : (existing.apiToken || ''),
    signingSecret: signingSecretInput ? encryptSecret(signingSecretInput) : (existing.signingSecret || ''),
    lastSuccessAt: existing.lastSuccessAt || null,
    lastError: existing.lastError || null,
    createdAt: existing.createdAt || new Date().toISOString()
  };
};

/**
 * Envia payload para um único canal Omnichannel.
 */
export const sendToOmnichannel = async (channel, event, data = {}, { httpClient = axios } = {}) => {
  const url = decryptSecret(channel.webhookUrl || '');
  if (!url || !isSafeOutboundWebhookUrl(url)) {
    throw new Error('URL de webhook inválida ou bloqueada por política de segurança');
  }

  const payload = buildChannelPayload(channel, event, data);
  const bodyStr = JSON.stringify(payload);
  const headers = {
    'Content-Type': 'application/json',
    'User-Agent': 'T-Desk-Omnichannel/1.0',
    'X-TDesk-Event': event
  };

  const token = decryptSecret(channel.apiToken || '');
  if (token) {
    headers.Authorization = token.startsWith('Bearer ') ? token : `Bearer ${token}`;
  }

  const secret = decryptSecret(channel.signingSecret || '');
  if (secret) {
    headers['X-TDesk-Signature'] = signWebhookBody(bodyStr, secret);
  }

  const response = await httpClient.post(url, payload, {
    headers,
    timeout: 5000
  });

  return { status: response?.status || 200 };
};

/**
 * Dispara evento Omnichannel para todos os canais ativos do tenant subscritos ao evento.
 * Executa de forma resiliente e non-blocking (nunca interrompe o fluxo principal).
 */
export const dispatchOmnichannelEvent = async ({ organizationId, event, data = {} }) => {
  if (!organizationId || !event || process.env.NODE_ENV === 'test') return { dispatched: 0 };

  try {
    const org = await Organization.findByPk(organizationId, { attributes: ['id', 'name', 'settings'] });
    const channels = org?.settings?.omnichannelChannels;
    if (!Array.isArray(channels) || channels.length === 0) return { dispatched: 0 };

    const matching = channels.filter(
      (c) => c && c.isActive !== false && Array.isArray(c.events) && c.events.includes(event)
    );
    if (matching.length === 0) return { dispatched: 0 };

    let dispatched = 0;
    for (const channel of matching) {
      try {
        await sendToOmnichannel(channel, event, { ...data, organization: org.name });
        channel.lastSuccessAt = new Date().toISOString();
        channel.lastError = null;
        dispatched += 1;
      } catch (err) {
        channel.lastError = String(err.message || 'Falha no envio').slice(0, 300);
        logger.warn(`⚠️ [Omnichannel] Falha ao enviar ${event} para canal ${channel.name}:`, err.message);
      }
    }

    const updatedSettings = { ...(org.settings || {}), omnichannelChannels: channels };
    await org.update({ settings: updatedSettings }, { silent: true }).catch(() => {});

    return { dispatched };
  } catch (err) {
    logger.warn(`⚠️ [Omnichannel] Erro ao despachar evento ${event}:`, err.message);
    return { dispatched: 0, error: err.message };
  }
};

export default {
  VALID_CHANNEL_TYPES,
  VALID_OMNICHANNEL_EVENTS,
  isSafeOutboundWebhookUrl,
  signWebhookBody,
  formatSlackPayload,
  formatTeamsPayload,
  formatWhatsappPayload,
  buildChannelPayload,
  sanitizeChannelForClient,
  buildStoredChannel,
  sendToOmnichannel,
  dispatchOmnichannelEvent
};
