import 'dotenv/config';
import nodemailer from 'nodemailer';
import logger from './logger.js';
import { sendTenantEmail } from '../services/tenantEmailService.js';

export const getSmtpConfig = (env = process.env) => {
  const port = parseInt(env.SMTP_PORT || env.EMAIL_PORT, 10) || 587;
  const secure = env.SMTP_SECURE !== undefined
    ? env.SMTP_SECURE === 'true'
    : port === 465;

  return {
    host: env.SMTP_HOST || env.EMAIL_HOST || 'smtp.gmail.com',
    port,
    secure,
    connectionTimeout: parseInt(env.SMTP_CONNECTION_TIMEOUT_MS, 10) || 10000,
    greetingTimeout: parseInt(env.SMTP_GREETING_TIMEOUT_MS, 10) || 10000,
    socketTimeout: parseInt(env.SMTP_SOCKET_TIMEOUT_MS, 10) || 15000,
    auth: {
      user: env.SMTP_USER || env.EMAIL_USER,
      pass: env.SMTP_PASS || env.EMAIL_PASSWORD,
    },
  };
};

let cachedTransporter = null;
let cachedConfigKey = null;

const createTransporter = (env = process.env) => {
  const config = getSmtpConfig(env);

  if (!config.auth.user || !config.auth.pass) {
    return null;
  }

  return nodemailer.createTransport(config);
};

/**
 * Obtém (ou cria sob demanda) o transporter SMTP do .env.
 */
export const getTransporter = (env = process.env) => {
  const config = getSmtpConfig(env);
  if (!config.auth.user || !config.auth.pass) {
    return null;
  }

  const configKey = `${config.host}:${config.port}:${config.secure}:${config.auth.user}`;
  if (!cachedTransporter || cachedConfigKey !== configKey) {
    cachedTransporter = createTransporter(env);
    cachedConfigKey = configKey;
  }

  return cachedTransporter;
};

export const resetTransporterCache = () => {
  cachedTransporter = null;
  cachedConfigKey = null;
};

export const transporter = getTransporter();

/**
 * Envia email usando o motor multi-tenant (Tenant -> Backoffice Provider -> .env).
 * Suporta tanto sendEmail({ to, subject, html, text, organizationId, ... })
 * quanto a assinatura posicional legada sendEmail(to, subject, html, text).
 */
export const sendEmail = async (optionsOrTo, legacySubject, legacyHtml, legacyText) => {
  const payload =
    typeof optionsOrTo === 'string'
      ? {
          to: optionsOrTo,
          subject: legacySubject,
          html: legacyHtml,
          text: legacyText,
        }
      : optionsOrTo || {};

  if (!payload.to) {
    logger.warn('sendEmail chamado sem destinatário (to)');
    return { success: false, error: 'Destinatário obrigatório' };
  }

  return sendTenantEmail(payload);
};

export default { transporter, getTransporter, sendEmail };
