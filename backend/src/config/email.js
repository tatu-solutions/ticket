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

const createTransporter = () => {
  const config = getSmtpConfig();

  // Se não houver configuração SMTP, não criar transporter
  if (!config.auth.user || !config.auth.pass) {
    logger.warn('Configuração SMTP não encontrada. Emails não serão enviados.');
    return null;
  }

  const transporter = nodemailer.createTransport(config);

  // Verificar conexão apenas fora de testes se tiver credenciais válidas
  if (process.env.NODE_ENV !== 'test') {
    transporter.verify((error) => {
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

  return transporter;
};

export const transporter = createTransporter();

export const sendEmail = async ({ to, subject, html, text }) => {
  if (!transporter) {
    logger.warn(`Email não enviado (modo teste): ${subject} para ${to}`);
    return { success: false, message: 'SMTP não configurado' };
  }

  try {
    const info = await transporter.sendMail({
      from: `"${process.env.SMTP_FROM_NAME || 'T-Desk'}" <${process.env.SMTP_FROM || process.env.SMTP_USER}>`,
      to,
      subject,
      text,
      html,
    });

    logger.info(`Email enviado: ${info.messageId} para ${to}`);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    logger.error('Erro ao enviar email:', error);
    return { success: false, error: error.message };
  }
};

export default { transporter, sendEmail };
