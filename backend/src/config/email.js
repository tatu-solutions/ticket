import 'dotenv/config';
import nodemailer from 'nodemailer';
import logger from './logger.js';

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

  // Se não houver configuração SMTP, não criar transporter
  if (!config.auth.user || !config.auth.pass) {
    logger.warn('Configuração SMTP não encontrada. Emails não serão enviados.');
    return null;
  }

  const instance = nodemailer.createTransport(config);

  // Verificar conexão apenas fora de testes se tiver credenciais válidas
  if (env.NODE_ENV !== 'test') {
    instance.verify((error) => {
      if (error) {
        logger.error('Erro ao conectar ao servidor SMTP:', {
          host: config.host,
          port: config.port,
          secure: config.secure,
          code: error.code,
          message: error.message,
        });
      } else {
        logger.info(`Servidor SMTP conectado (${config.host}:${config.port}, secure=${config.secure})`);
      }
    });
  }

  return instance;
};

/**
 * Obtém (ou cria sob demanda) o transporter SMTP.
 * Evita que o transporter fique permanentemente null por ordem de hoisting ESM.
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

export const sendEmail = async ({ to, subject, html, text }) => {
  const activeTransporter = getTransporter();
  if (!activeTransporter) {
    logger.warn(`Email não enviado (SMTP não configurado): ${subject} para ${to}`);
    return { success: false, message: 'SMTP não configurado' };
  }

  const config = getSmtpConfig();

  try {
    const info = await activeTransporter.sendMail({
      from: `"${process.env.SMTP_FROM_NAME || 'T-Desk'}" <${process.env.SMTP_FROM || process.env.SMTP_USER || process.env.EMAIL_USER}>`,
      to,
      subject,
      text,
      html,
    });

    logger.info(`Email enviado: ${info.messageId} para ${to}`);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    logger.error('Erro ao enviar email:', {
      to,
      subject,
      host: config.host,
      port: config.port,
      secure: config.secure,
      code: error.code,
      response: error.response,
      message: error.message,
    });
    return { success: false, error: error.message, code: error.code };
  }
};

export default { transporter, getTransporter, sendEmail };
