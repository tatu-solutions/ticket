import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import axios from 'axios';
import nodemailer from 'nodemailer';
import logger from '../config/logger.js';
import {
  encryptSecret,
  decryptSecret,
  maskSecret,
  generateWebhookSecret,
} from '../utils/secretCrypto.js';
import { recordEmailLog } from './emailLogService.js';

export const DEFAULT_EMAIL_CONFIG = {
  usePlatformDefault: true,
  isActive: true,
  outboundProvider: 'smtp', // 'smtp' | 'resend' | 'brevo'
  smtpHost: '',
  smtpPort: 587,
  smtpSecure: false,
  smtpUser: '',
  smtpPassword: '',
  apiKey: '',
  fromName: 'T-Desk',
  fromEmail: '',
  replyToEmail: '',
  // Receção (Inbound)
  inboundEnabled: false,
  inboundMode: 'webhook', // 'imap' | 'webhook' | 'both'
  imapHost: '',
  imapPort: 993,
  imapTls: true,
  imapUser: '',
  imapPassword: '',
  webhookSecret: '',
  // Políticas de Email-to-Ticket
  unknownSenderPolicy: 'reject', // 'reject' | 'allow_known_client_domains' | 'create_guest'
  autoReplyEnabled: true,
  autoReopenOnReply: true,
  reopenWindowDays: 7,
  ccAsWatchers: true,
  // Automação Helpdesk (CSAT & Fecho Automático)
  csatEnabled: true,
  autoCloseEnabled: true,
  inactivityReminderDays: 3,
  autoCloseDays: 7,
  lastVerifiedAt: null,
  lastError: null,
};

const CONFIG_CACHE_TTL_MS = 30 * 1000;
const configCache = new Map();

export const invalidateEmailConfigCache = (organizationId = null) => {
  if (organizationId) {
    configCache.delete(organizationId);
  } else {
    configCache.clear();
  }
};

/**
 * Converte variáveis do .env em um objeto de configuração normalizado (fallback final).
 */
export const getEnvEmailConfig = (env = process.env) => {
  const hasResend = Boolean(env.RESEND_API_KEY);
  const hasBrevo = Boolean(env.BREVO_API_KEY);
  const port = parseInt(env.SMTP_PORT || env.EMAIL_PORT, 10) || 587;
  const secure =
    env.SMTP_SECURE !== undefined ? env.SMTP_SECURE === 'true' : port === 465;

  let outboundProvider = env.EMAIL_PROVIDER || 'smtp';
  if (!env.EMAIL_PROVIDER) {
    if (hasResend) outboundProvider = 'resend';
    else if (hasBrevo) outboundProvider = 'brevo';
  }

  return {
    ...DEFAULT_EMAIL_CONFIG,
    usePlatformDefault: false,
    outboundProvider,
    smtpHost: env.SMTP_HOST || env.EMAIL_HOST || '',
    smtpPort: port,
    smtpSecure: secure,
    smtpUser: env.SMTP_USER || env.EMAIL_USER || '',
    smtpPassword: env.SMTP_PASS || env.EMAIL_PASSWORD || '',
    apiKey:
      outboundProvider === 'resend'
        ? env.RESEND_API_KEY || ''
        : outboundProvider === 'brevo'
          ? env.BREVO_API_KEY || ''
          : env.EMAIL_API_KEY || '',
    fromName: env.SMTP_FROM_NAME || env.SYSTEM_NAME || 'T-Desk',
    fromEmail: env.SMTP_FROM || env.SMTP_USER || env.EMAIL_USER || '',
    replyToEmail: env.SMTP_REPLY_TO || '',
    imapHost: env.IMAP_HOST || '',
    imapPort: parseInt(env.IMAP_PORT, 10) || 993,
    imapTls: env.IMAP_TLS !== 'false',
    imapUser: env.IMAP_USER || '',
    imapPassword: env.IMAP_PASS || env.IMAP_PASSWORD || '',
    source: 'env',
  };
};

/**
 * Verifica se uma configuração possui credenciais suficientes para enviar emails.
 */
export const hasValidOutboundCredentials = (config) => {
  if (!config) return false;
  const provider = config.outboundProvider || 'smtp';
  if (provider === 'resend' || provider === 'brevo') {
    return Boolean(decryptSecret(config.apiKey));
  }
  return Boolean(config.smtpHost && config.smtpUser && decryptSecret(config.smtpPassword));
};

/**
 * Remove segredos em texto claro antes de devolver configuração para o frontend.
 */
export const sanitizeEmailConfigForClient = (storedConfig = {}, options = {}) => {
  const { isProvider = false, organizationSlug = '' } = options;
  const merged = {
    ...DEFAULT_EMAIL_CONFIG,
    ...storedConfig,
  };

  if (isProvider) {
    merged.usePlatformDefault = false;
  }

  const hasSmtpPassword = Boolean(merged.smtpPassword);
  const hasImapPassword = Boolean(merged.imapPassword);
  const hasApiKey = Boolean(merged.apiKey);

  const apiBase = (
    process.env.BACKEND_PUBLIC_URL ||
    process.env.API_PUBLIC_URL ||
    'https://tdesk-backend.tatusolutions.com'
  ).replace(/\/+$/, '');

  return {
    usePlatformDefault: Boolean(merged.usePlatformDefault),
    isActive: merged.isActive !== false,
    outboundProvider: merged.outboundProvider || 'smtp',
    smtpHost: merged.smtpHost || '',
    smtpPort: Number(merged.smtpPort) || 587,
    smtpSecure: Boolean(merged.smtpSecure),
    smtpUser: merged.smtpUser || '',
    hasSmtpPassword,
    maskedSmtpPassword: hasSmtpPassword ? '••••••••' : '',
    hasApiKey,
    maskedApiKey: hasApiKey ? maskSecret(merged.apiKey) : '',
    fromName: merged.fromName || 'T-Desk',
    fromEmail: merged.fromEmail || '',
    replyToEmail: merged.replyToEmail || '',
    inboundEnabled: Boolean(merged.inboundEnabled),
    inboundMode: merged.inboundMode || 'webhook',
    imapHost: merged.imapHost || '',
    imapPort: Number(merged.imapPort) || 993,
    imapTls: merged.imapTls !== false,
    imapUser: merged.imapUser || '',
    hasImapPassword,
    maskedImapPassword: hasImapPassword ? '••••••••' : '',
    webhookSecret: merged.webhookSecret || '',
    webhookUrl:
      organizationSlug && merged.webhookSecret
        ? `${apiBase}/api/webhooks/email/inbound/${organizationSlug}/${merged.webhookSecret}`
        : '',
    unknownSenderPolicy: merged.unknownSenderPolicy || 'reject',
    autoReplyEnabled: merged.autoReplyEnabled !== false,
    autoReopenOnReply: merged.autoReopenOnReply !== false,
    reopenWindowDays: Number(merged.reopenWindowDays) || 7,
    ccAsWatchers: merged.ccAsWatchers !== false,
    csatEnabled: merged.csatEnabled !== false,
    autoCloseEnabled: merged.autoCloseEnabled !== false,
    inactivityReminderDays: Number(merged.inactivityReminderDays) || 3,
    autoCloseDays: Number(merged.autoCloseDays) || 7,
    lastVerifiedAt: merged.lastVerifiedAt || null,
    lastError: merged.lastError || null,
    isConfigured: hasValidOutboundCredentials(merged),
  };
};

/**
 * Mescla updates recebidos do frontend com a config atual, encriptando novos segredos
 * e preservando segredos antigos quando campos de senha/API key chegam vazios.
 */
export const buildStoredEmailConfig = (currentConfig = {}, updates = {}, { isProvider = false } = {}) => {
  const validProviders = ['smtp', 'resend', 'brevo'];
  const validInboundModes = ['imap', 'webhook', 'both'];
  const validPolicies = ['reject', 'allow_known_client_domains', 'create_guest'];

  const nextProvider = validProviders.includes(updates.outboundProvider)
    ? updates.outboundProvider
    : currentConfig.outboundProvider || 'smtp';

  const smtpPort = Number(updates.smtpPort ?? currentConfig.smtpPort ?? 587) || 587;
  const smtpSecure =
    updates.smtpSecure !== undefined
      ? Boolean(updates.smtpSecure)
      : currentConfig.smtpSecure !== undefined
        ? Boolean(currentConfig.smtpSecure)
        : smtpPort === 465;

  const smtpPassword = updates.clearSmtpPassword
    ? ''
    : updates.smtpPassword
      ? encryptSecret(updates.smtpPassword)
      : currentConfig.smtpPassword || '';

  const imapPassword = updates.clearImapPassword
    ? ''
    : updates.imapPassword
      ? encryptSecret(updates.imapPassword)
      : currentConfig.imapPassword || '';

  const apiKey = updates.clearApiKey
    ? ''
    : updates.apiKey
      ? encryptSecret(updates.apiKey)
      : currentConfig.apiKey || '';

  const webhookSecret = updates.regenerateWebhookSecret
    ? generateWebhookSecret()
    : currentConfig.webhookSecret || generateWebhookSecret();

  return {
    ...DEFAULT_EMAIL_CONFIG,
    ...currentConfig,
    usePlatformDefault: isProvider
      ? false
      : updates.usePlatformDefault !== undefined
        ? Boolean(updates.usePlatformDefault)
        : currentConfig.usePlatformDefault !== undefined
          ? Boolean(currentConfig.usePlatformDefault)
          : true,
    isActive:
      updates.isActive !== undefined
        ? Boolean(updates.isActive)
        : currentConfig.isActive !== false,
    outboundProvider: nextProvider,
    smtpHost: updates.smtpHost !== undefined ? String(updates.smtpHost).trim() : currentConfig.smtpHost || '',
    smtpPort,
    smtpSecure,
    smtpUser: updates.smtpUser !== undefined ? String(updates.smtpUser).trim() : currentConfig.smtpUser || '',
    smtpPassword,
    apiKey,
    fromName: updates.fromName !== undefined ? String(updates.fromName).trim() : currentConfig.fromName || 'T-Desk',
    fromEmail: updates.fromEmail !== undefined ? String(updates.fromEmail).trim() : currentConfig.fromEmail || '',
    replyToEmail:
      updates.replyToEmail !== undefined ? String(updates.replyToEmail).trim() : currentConfig.replyToEmail || '',
    inboundEnabled:
      updates.inboundEnabled !== undefined
        ? Boolean(updates.inboundEnabled)
        : Boolean(currentConfig.inboundEnabled),
    inboundMode: validInboundModes.includes(updates.inboundMode)
      ? updates.inboundMode
      : currentConfig.inboundMode || 'webhook',
    imapHost: updates.imapHost !== undefined ? String(updates.imapHost).trim() : currentConfig.imapHost || '',
    imapPort: Number(updates.imapPort ?? currentConfig.imapPort ?? 993) || 993,
    imapTls:
      updates.imapTls !== undefined
        ? Boolean(updates.imapTls)
        : currentConfig.imapTls !== false,
    imapUser: updates.imapUser !== undefined ? String(updates.imapUser).trim() : currentConfig.imapUser || '',
    imapPassword,
    webhookSecret,
    unknownSenderPolicy: validPolicies.includes(updates.unknownSenderPolicy)
      ? updates.unknownSenderPolicy
      : currentConfig.unknownSenderPolicy || 'reject',
    autoReplyEnabled:
      updates.autoReplyEnabled !== undefined
        ? Boolean(updates.autoReplyEnabled)
        : currentConfig.autoReplyEnabled !== false,
    autoReopenOnReply:
      updates.autoReopenOnReply !== undefined
        ? Boolean(updates.autoReopenOnReply)
        : currentConfig.autoReopenOnReply !== false,
    reopenWindowDays: Number(updates.reopenWindowDays ?? currentConfig.reopenWindowDays ?? 7) || 7,
    ccAsWatchers:
      updates.ccAsWatchers !== undefined
        ? Boolean(updates.ccAsWatchers)
        : currentConfig.ccAsWatchers !== false,
    csatEnabled:
      updates.csatEnabled !== undefined
        ? Boolean(updates.csatEnabled)
        : currentConfig.csatEnabled !== false,
    autoCloseEnabled:
      updates.autoCloseEnabled !== undefined
        ? Boolean(updates.autoCloseEnabled)
        : currentConfig.autoCloseEnabled !== false,
    inactivityReminderDays:
      Number(updates.inactivityReminderDays ?? currentConfig.inactivityReminderDays ?? 3) || 3,
    autoCloseDays:
      Number(updates.autoCloseDays ?? currentConfig.autoCloseDays ?? 7) || 7,
  };
};

/**
 * Carrega Organization.settings.email com cache em memória (30s).
 */
const loadOrgEmailRecord = async (organizationId, isProviderLookup = false) => {
  const cacheKey = isProviderLookup ? '__provider__' : String(organizationId);
  const cached = configCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CONFIG_CACHE_TTL_MS) {
    return cached.value;
  }

  try {
    const { Organization } = await import('../modules/models/index.js');
    const org = isProviderLookup
      ? await Organization.findOne({ where: { type: 'provider' }, attributes: ['id', 'name', 'email', 'slug', 'settings'] })
      : await Organization.findByPk(organizationId, { attributes: ['id', 'name', 'email', 'slug', 'type', 'settings'] });

    const value = org
      ? {
          id: org.id,
          name: org.name,
          email: org.email,
          slug: org.slug,
          type: org.type,
          emailConfig: org.settings?.email || null,
        }
      : null;

    configCache.set(cacheKey, { ts: Date.now(), value });
    return value;
  } catch (error) {
    logger.warn('Não foi possível ler config de email da BD (usando fallback):', error.message);
    return null;
  }
};

/**
 * Resolve a configuração efetiva de envio seguindo a cascata:
 * 1. Organização Tenant (se configurada e usePlatformDefault === false)
 * 2. Backoffice Provider (BD)
 * 3. Variáveis de ambiente (.env)
 */
export const resolveOutboundEmailConfig = async ({
  organizationId = null,
  explicitConfig = null,
  loadOrgFn = loadOrgEmailRecord,
  env = process.env,
} = {}) => {
  if (explicitConfig && hasValidOutboundCredentials(explicitConfig)) {
    return {
      ...DEFAULT_EMAIL_CONFIG,
      ...explicitConfig,
      smtpPassword: decryptSecret(explicitConfig.smtpPassword),
      apiKey: decryptSecret(explicitConfig.apiKey),
      source: 'explicit',
    };
  }

  // 1. Tentar configuração própria do Tenant
  let tenantRecord = null;
  if (organizationId) {
    tenantRecord = await loadOrgFn(organizationId, false);
    const tenantCfg = tenantRecord?.emailConfig;
    if (
      tenantCfg &&
      tenantCfg.isActive !== false &&
      tenantCfg.usePlatformDefault === false &&
      hasValidOutboundCredentials(tenantCfg)
    ) {
      return {
        ...DEFAULT_EMAIL_CONFIG,
        ...tenantCfg,
        fromName: tenantCfg.fromName || tenantRecord.name || 'T-Desk',
        fromEmail: tenantCfg.fromEmail || tenantCfg.smtpUser || tenantRecord.email || '',
        smtpPassword: decryptSecret(tenantCfg.smtpPassword),
        apiKey: decryptSecret(tenantCfg.apiKey),
        source: 'tenant',
        organizationId: tenantRecord.id,
      };
    }
  }

  const resolveContextualFromName = (fallbackName) => {
    const customFrom = tenantRecord?.emailConfig?.fromName?.trim();
    if (customFrom && !/^t-desk(\s+sistema)?$/i.test(customFrom)) {
      return customFrom;
    }
    if (tenantRecord?.name && tenantRecord.type !== 'provider') {
      return `${tenantRecord.name} (Suporte)`;
    }
    return fallbackName;
  };

  // 2. Tentar configuração do Backoffice Provider na BD
  const providerRecord = await loadOrgFn(null, true);
  const providerCfg = providerRecord?.emailConfig;
  if (providerCfg && providerCfg.isActive !== false && hasValidOutboundCredentials(providerCfg)) {
    return {
      ...DEFAULT_EMAIL_CONFIG,
      ...providerCfg,
      fromName: resolveContextualFromName(providerCfg.fromName || providerRecord.name || 'T-Desk'),
      fromEmail: providerCfg.fromEmail || providerCfg.smtpUser || providerRecord.email || '',
      smtpPassword: decryptSecret(providerCfg.smtpPassword),
      apiKey: decryptSecret(providerCfg.apiKey),
      source: 'provider',
      organizationId: providerRecord.id,
    };
  }

  // 3. Fallback final: .env
  const envCfg = getEnvEmailConfig(env);
  return {
    ...envCfg,
    fromName: resolveContextualFromName(envCfg.fromName),
  };
};

/**
 * Normaliza lista de anexos para o formato exigido por cada provedor (Resend, Brevo ou SMTP).
 */
export const normalizeAttachmentsForProvider = (attachments = [], provider = 'smtp') => {
  if (!Array.isArray(attachments) || attachments.length === 0) return [];

  const prepared = [];
  for (const att of attachments) {
    if (!att) continue;
    const filename = att.filename || att.name || (att.path ? path.basename(att.path) : 'anexo');
    let buffer = null;

    if (Buffer.isBuffer(att.content)) {
      buffer = att.content;
    } else if (typeof att.content === 'string') {
      buffer = att.encoding === 'base64' ? Buffer.from(att.content, 'base64') : Buffer.from(att.content, 'utf8');
    } else if (att.path && fs.existsSync(att.path)) {
      try {
        buffer = fs.readFileSync(att.path);
      } catch {
        continue;
      }
    }

    if (!buffer) continue;

    if (provider === 'resend') {
      prepared.push({
        filename,
        content: buffer.toString('base64'),
      });
    } else if (provider === 'brevo') {
      prepared.push({
        name: filename,
        content: buffer.toString('base64'),
      });
    } else {
      prepared.push({
        filename,
        content: buffer,
        contentType: att.contentType || att.mimetype || undefined,
      });
    }
  }

  return prepared;
};

/**
 * Envia email via API HTTPS do Resend (porta 443).
 */
export const sendViaResend = async (config, mail) => {
  const fromAddress = mail.from || (config.fromEmail ? `${config.fromName} <${config.fromEmail}>` : 'T-Desk <onboarding@resend.dev>');
  const payload = {
    from: fromAddress,
    to: Array.isArray(mail.to) ? mail.to : [mail.to],
    subject: mail.subject,
    html: mail.html || undefined,
    text: mail.text || undefined,
    reply_to: mail.replyTo || config.replyToEmail || undefined,
    headers: mail.headers || undefined,
  };

  if (Array.isArray(mail.cc) && mail.cc.length > 0) {
    payload.cc = mail.cc;
  }

  const resendAttachments = normalizeAttachmentsForProvider(mail.attachments, 'resend');
  if (resendAttachments.length > 0) {
    payload.attachments = resendAttachments;
  }

  const response = await axios.post('https://api.resend.com/emails', payload, {
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
    },
    timeout: 15000,
  });

  return {
    success: true,
    provider: 'resend',
    source: config.source,
    messageId: response.data?.id || null,
  };
};

/**
 * Envia email via API HTTPS do Brevo (porta 443).
 */
export const sendViaBrevo = async (config, mail) => {
  const toList = (Array.isArray(mail.to) ? mail.to : [mail.to]).map((email) => ({ email }));
  const payload = {
    sender: {
      name: mail.fromName || config.fromName || 'T-Desk',
      email: mail.fromEmail || config.fromEmail,
    },
    to: toList,
    subject: mail.subject,
    htmlContent: mail.html || undefined,
    textContent: mail.text || undefined,
    headers: mail.headers || undefined,
  };

  if (mail.replyTo || config.replyToEmail) {
    payload.replyTo = { email: mail.replyTo || config.replyToEmail };
  }

  if (Array.isArray(mail.cc) && mail.cc.length > 0) {
    payload.cc = mail.cc.map((email) => ({ email }));
  }

  const brevoAttachments = normalizeAttachmentsForProvider(mail.attachments, 'brevo');
  if (brevoAttachments.length > 0) {
    payload.attachment = brevoAttachments;
  }

  const response = await axios.post('https://api.brevo.com/v3/smtp/email', payload, {
    headers: {
      'api-key': config.apiKey,
      'Content-Type': 'application/json',
    },
    timeout: 15000,
  });

  return {
    success: true,
    provider: 'brevo',
    source: config.source,
    messageId: response.data?.messageId || null,
  };
};

/**
 * Envia email via SMTP (Nodemailer com timeouts explícitos).
 */
export const sendViaSmtp = async (config, mail) => {
  const transporter = nodemailer.createTransport({
    host: config.smtpHost,
    port: Number(config.smtpPort) || 587,
    secure: Boolean(config.smtpSecure),
    connectionTimeout: parseInt(process.env.SMTP_CONNECTION_TIMEOUT_MS, 10) || 10000,
    greetingTimeout: parseInt(process.env.SMTP_GREETING_TIMEOUT_MS, 10) || 10000,
    socketTimeout: parseInt(process.env.SMTP_SOCKET_TIMEOUT_MS, 10) || 15000,
    auth: {
      user: config.smtpUser,
      pass: config.smtpPassword,
    },
  });

  const fromName = mail.fromName || config.fromName || 'T-Desk';
  const fromEmail = mail.fromEmail || config.fromEmail || config.smtpUser;

  const info = await transporter.sendMail({
    from: mail.from || `"${fromName}" <${fromEmail}>`,
    to: mail.to,
    cc: mail.cc,
    replyTo: mail.replyTo || config.replyToEmail || undefined,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
    headers: mail.headers,
    attachments: mail.attachments,
  });

  return {
    success: true,
    provider: 'smtp',
    source: config.source,
    messageId: info.messageId,
  };
};

/**
 * Ponto único de envio de email multi-tenant (suporta SMTP, Resend e Brevo).
 */
export const sendTenantEmail = async (options) => {
  const {
    to,
    cc,
    subject,
    html,
    text,
    from,
    fromName,
    fromEmail,
    replyTo,
    headers,
    attachments,
    organizationId = null,
    explicitConfig = null,
    ticketId = null,
    ticketNumber = null,
    skipLog = false,
  } = options;

  const config = await resolveOutboundEmailConfig({ organizationId, explicitConfig });
  const resolvedFromEmail = fromEmail || config.fromEmail || config.smtpUser || null;
  const effectiveTicketId = ticketId || headers?.['X-TDesk-Ticket-ID'] || null;
  const effectiveTicketNumber = ticketNumber || headers?.['X-TDesk-Ticket-Number'] || null;
  const effectiveOrgId = organizationId || config.organizationId || null;

  if (!hasValidOutboundCredentials(config)) {
    const msg = `Serviço de email não configurado (provider=${config.outboundProvider}, source=${config.source})`;
    logger.warn(msg, { to, subject, organizationId });
    if (!skipLog) {
      recordEmailLog({
        organizationId: effectiveOrgId,
        direction: 'outbound',
        provider: config.outboundProvider,
        source: config.source,
        fromEmail: resolvedFromEmail,
        toEmail: to,
        ccEmails: Array.isArray(cc) ? cc : [],
        replyTo: replyTo || config.replyToEmail || null,
        subject,
        status: 'failed',
        action: 'outbound_send',
        ticketId: effectiveTicketId,
        ticketNumber: effectiveTicketNumber,
        errorMessage: msg,
        htmlBody: html,
        textBody: text,
      }).catch(() => {});
    }
    return { success: false, message: msg, error: msg, provider: config.outboundProvider, source: config.source };
  }

  const mail = { to, cc, subject, html, text, from, fromName, fromEmail, replyTo, headers, attachments };

  try {
    let result;
    if (config.outboundProvider === 'resend') {
      result = await sendViaResend(config, mail);
    } else if (config.outboundProvider === 'brevo') {
      result = await sendViaBrevo(config, mail);
    } else {
      result = await sendViaSmtp(config, mail);
    }

    logger.info(`Email enviado via ${result.provider} (${result.source}): ${result.messageId} para ${to}`);
    if (!skipLog) {
      recordEmailLog({
        organizationId: effectiveOrgId,
        direction: 'outbound',
        provider: result.provider,
        source: result.source,
        fromEmail: resolvedFromEmail,
        toEmail: to,
        ccEmails: Array.isArray(cc) ? cc : [],
        replyTo: replyTo || config.replyToEmail || null,
        subject,
        status: 'sent',
        action: 'outbound_send',
        messageId: result.messageId || headers?.['Message-ID'] || null,
        ticketId: effectiveTicketId,
        ticketNumber: effectiveTicketNumber,
      }).catch(() => {});
    }
    return result;
  } catch (error) {
    const apiErrorMsg =
      error.response?.data?.message ||
      error.response?.data?.error ||
      error.message;

    logger.error('Erro ao enviar email:', {
      to,
      subject,
      provider: config.outboundProvider,
      source: config.source,
      host: config.smtpHost || undefined,
      port: config.outboundProvider === 'smtp' ? config.smtpPort : 443,
      code: error.code || error.response?.status,
      message: apiErrorMsg,
    });

    if (!skipLog) {
      recordEmailLog({
        organizationId: effectiveOrgId,
        direction: 'outbound',
        provider: config.outboundProvider,
        source: config.source,
        fromEmail: resolvedFromEmail,
        toEmail: to,
        ccEmails: Array.isArray(cc) ? cc : [],
        replyTo: replyTo || config.replyToEmail || null,
        subject,
        status: 'failed',
        action: 'outbound_send',
        ticketId: effectiveTicketId,
        ticketNumber: effectiveTicketNumber,
        errorMessage: apiErrorMsg,
        htmlBody: html,
        textBody: text,
      }).catch(() => {});
    }

    return {
      success: false,
      provider: config.outboundProvider,
      source: config.source,
      code: error.code || error.response?.status,
      error: apiErrorMsg,
    };
  }
};

export default {
  DEFAULT_EMAIL_CONFIG,
  getEnvEmailConfig,
  hasValidOutboundCredentials,
  sanitizeEmailConfigForClient,
  buildStoredEmailConfig,
  resolveOutboundEmailConfig,
  invalidateEmailConfigCache,
  sendTenantEmail,
};
