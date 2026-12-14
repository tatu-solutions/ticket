import { Op } from 'sequelize';
import EmailLog from '../models/EmailLog.js';
import logger from '../config/logger.js';

let tableReadyPromise = null;

/**
 * Garante que a tabela `email_logs` exista (CREATE TABLE IF NOT EXISTS) sem exigir migração manual na VPS.
 */
export const ensureEmailLogTable = async () => {
  if (process.env.NODE_ENV === 'test') {
    return false;
  }

  if (!tableReadyPromise) {
    tableReadyPromise = EmailLog.sync({ alter: false })
      .then(() => true)
      .catch((error) => {
        logger.warn('Não foi possível sincronizar tabela email_logs:', error.message);
        tableReadyPromise = null;
        return false;
      });
  }

  return tableReadyPromise;
};

/**
 * Grava um registo de envio ou receção de email de forma segura (nunca interrompe o fluxo principal).
 */
export const recordEmailLog = async (entry = {}) => {
  try {
    const ready = await ensureEmailLogTable();
    if (!ready) return null;

    const toStr = Array.isArray(entry.toEmail)
      ? entry.toEmail.join(', ')
      : entry.toEmail
        ? String(entry.toEmail)
        : null;

    // Evitar guardar payloads HTML gigantes no log (limitar a 64 KB)
    const htmlBody =
      entry.htmlBody && entry.status === 'failed'
        ? String(entry.htmlBody).slice(0, 65536)
        : null;
    const textBody =
      entry.textBody && entry.status === 'failed'
        ? String(entry.textBody).slice(0, 16384)
        : null;

    return await EmailLog.create({
      organizationId: entry.organizationId || null,
      direction: entry.direction || 'outbound',
      provider: entry.provider || null,
      source: entry.source || null,
      fromEmail: entry.fromEmail ? String(entry.fromEmail).slice(0, 255) : null,
      toEmail: toStr ? toStr.slice(0, 512) : null,
      ccEmails: Array.isArray(entry.ccEmails) ? entry.ccEmails : [],
      subject: entry.subject ? String(entry.subject).slice(0, 512) : null,
      status: entry.status || 'sent',
      action: entry.action || null,
      messageId: entry.messageId ? String(entry.messageId).slice(0, 255) : null,
      ticketId: entry.ticketId || null,
      ticketNumber: entry.ticketNumber ? String(entry.ticketNumber).slice(0, 64) : null,
      errorMessage: entry.errorMessage ? String(entry.errorMessage).slice(0, 2000) : null,
      htmlBody,
      textBody,
      replyTo: entry.replyTo ? String(entry.replyTo).slice(0, 255) : null,
      retryCount: Number(entry.retryCount) || 0,
      metadata: entry.metadata || {},
    });
  } catch (error) {
    logger.debug('Falha ao gravar EmailLog:', error.message);
    return null;
  }
};

/**
 * Lista logs paginados com resumo estatístico (isolados por organizationId quando informado).
 */
export const listEmailLogs = async ({
  organizationId = null,
  direction = null,
  status = null,
  search = '',
  page = 1,
  limit = 25,
} = {}) => {
  const ready = await ensureEmailLogTable();
  if (!ready) {
    return {
      logs: [],
      summary: { total: 0, sent: 0, failed: 0, received: 0, ignored: 0 },
      pagination: { total: 0, page: 1, limit: Number(limit) || 25, pages: 0 },
    };
  }

  const baseWhere = {};
  if (organizationId) {
    baseWhere.organizationId = organizationId;
  }

  const where = { ...baseWhere };
  if (direction && direction !== 'all') {
    where.direction = direction;
  }
  if (status && status !== 'all') {
    where.status = status;
  }
  if (search && search.trim()) {
    const q = `%${search.trim()}%`;
    where[Op.or] = [
      { toEmail: { [Op.iLike]: q } },
      { fromEmail: { [Op.iLike]: q } },
      { subject: { [Op.iLike]: q } },
      { ticketNumber: { [Op.iLike]: q } },
      { errorMessage: { [Op.iLike]: q } },
    ];
  }

  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 25, 1), 100);
  const safePage = Math.max(parseInt(page, 10) || 1, 1);
  const offset = (safePage - 1) * safeLimit;

  const [{ count, rows }, sentCount, failedCount, receivedCount, ignoredCount] = await Promise.all([
    EmailLog.findAndCountAll({
      where,
      attributes: [
        'id',
        'organizationId',
        'direction',
        'provider',
        'source',
        'fromEmail',
        'toEmail',
        'ccEmails',
        'subject',
        'status',
        'action',
        'messageId',
        'ticketId',
        'ticketNumber',
        'errorMessage',
        'replyTo',
        'retryCount',
        'metadata',
        'createdAt',
        'updatedAt',
      ],
      order: [['createdAt', 'DESC']],
      limit: safeLimit,
      offset,
    }),
    EmailLog.count({ where: { ...baseWhere, direction: 'outbound', status: 'sent' } }),
    EmailLog.count({ where: { ...baseWhere, status: 'failed' } }),
    EmailLog.count({ where: { ...baseWhere, direction: 'inbound', status: 'received' } }),
    EmailLog.count({ where: { ...baseWhere, status: { [Op.in]: ['ignored', 'rejected'] } } }),
  ]);

  const logs = rows.map((row) => {
    const plain = row.toJSON();
    plain.canRetry = plain.direction === 'outbound' && plain.status === 'failed';
    return plain;
  });

  return {
    logs,
    summary: {
      total: sentCount + failedCount + receivedCount + ignoredCount,
      sent: sentCount,
      failed: failedCount,
      received: receivedCount,
      ignored: ignoredCount,
    },
    pagination: {
      total: count,
      page: safePage,
      limit: safeLimit,
      pages: Math.ceil(count / safeLimit),
    },
  };
};

/**
 * Reenvia manualmente um email outbound falhado.
 */
export const retryFailedEmailLog = async ({ logId, organizationId = null, isProvider = false }) => {
  const ready = await ensureEmailLogTable();
  if (!ready) {
    return { success: false, statusCode: 503, error: 'Serviço de histórico de emails indisponível' };
  }

  const where = { id: logId };
  if (!isProvider && organizationId) {
    where.organizationId = organizationId;
  }

  const logEntry = await EmailLog.findOne({ where });
  if (!logEntry) {
    return { success: false, statusCode: 404, error: 'Registo de email não encontrado' };
  }

  if (logEntry.direction !== 'outbound') {
    return { success: false, statusCode: 400, error: 'Apenas emails enviados (outbound) podem ser reenviados' };
  }

  if (!logEntry.toEmail) {
    return { success: false, statusCode: 400, error: 'Destinatário original indisponível para reenvio' };
  }

  const { sendTenantEmail } = await import('./tenantEmailService.js');

  const recipients = logEntry.toEmail
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean);

  const result = await sendTenantEmail({
    organizationId: logEntry.organizationId,
    to: recipients.length === 1 ? recipients[0] : recipients,
    cc: Array.isArray(logEntry.ccEmails) && logEntry.ccEmails.length > 0 ? logEntry.ccEmails : undefined,
    replyTo: logEntry.replyTo || undefined,
    subject: logEntry.subject || 'Notificação T-Desk',
    html:
      logEntry.htmlBody ||
      `<p>${logEntry.textBody || 'Reenvio de notificação do sistema T-Desk.'}</p>`,
    text: logEntry.textBody || logEntry.subject || 'Reenvio de notificação do sistema T-Desk.',
    skipLog: true, // Vamos atualizar o próprio registo original
  });

  await logEntry.update({
    retryCount: (Number(logEntry.retryCount) || 0) + 1,
    status: result.success ? 'sent' : 'failed',
    provider: result.provider || logEntry.provider,
    source: result.source || logEntry.source,
    messageId: result.messageId || logEntry.messageId,
    errorMessage: result.success ? null : (result.error || result.message || 'Falha no reenvio'),
    metadata: {
      ...(logEntry.metadata || {}),
      lastRetryAt: new Date().toISOString(),
    },
  });

  return {
    success: result.success,
    statusCode: result.success ? 200 : 400,
    log: logEntry.toJSON(),
    result,
    error: result.success ? null : (result.error || result.message || 'Falha ao reenviar email'),
  };
};

/**
 * Cancela/purga todos os emails outbound falhados na fila de reenvio automático.
 * Mantém o histórico em `email_logs` com status 'cancelled' mas impede imediatamente
 * que o `emailRetryJob` continue a tentar reenviá-los.
 */
export const purgeFailedEmailRetryQueue = async ({ organizationId = null, isProvider = false } = {}) => {
  const ready = await ensureEmailLogTable();
  if (!ready) {
    return { success: false, statusCode: 503, purgedCount: 0, error: 'Serviço de histórico de emails indisponível' };
  }

  const where = {
    direction: 'outbound',
    status: 'failed',
  };

  if (!isProvider && organizationId) {
    where.organizationId = organizationId;
  } else if (isProvider && organizationId) {
    where.organizationId = organizationId;
  }

  const [purgedCount] = await EmailLog.update(
    {
      status: 'cancelled',
      retryCount: 99,
      errorMessage: 'Cancelado manualmente (fila de reenvio limpa pelo administrador)',
    },
    { where }
  );

  logger.info(`🧹 [EmailLog] Fila de retry limpa: ${purgedCount} email(s) cancelado(s) (org=${organizationId || 'ALL'})`);

  return {
    success: true,
    statusCode: 200,
    purgedCount,
    message:
      purgedCount > 0
        ? `${purgedCount} email(s) pendente(s) na fila de reenvio foram cancelados com sucesso.`
        : 'Não existiam emails falhados pendentes na fila de reenvio.',
  };
};

export default {
  ensureEmailLogTable,
  recordEmailLog,
  listEmailLogs,
  retryFailedEmailLog,
  purgeFailedEmailRetryQueue,
};
