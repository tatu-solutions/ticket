import cron from 'node-cron';
import { Op } from 'sequelize';
import EmailLog from '../models/EmailLog.js';
import { ensureEmailLogTable, retryFailedEmailLog } from '../services/emailLogService.js';
import logger from '../config/logger.js';

export const MAX_AUTO_RETRIES = 3;
const MAX_BATCH_PER_CYCLE = 10;

/**
 * Backoff progressivo em minutos antes da próxima tentativa automática:
 * retryCount 0 -> 5 min | 1 -> 15 min | 2 -> 30 min
 */
export const getRetryDelayMinutes = (retryCount = 0) => {
  if (retryCount <= 0) return 5;
  if (retryCount === 1) return 15;
  return 30;
};

/**
 * Avalia se um registo de EmailLog falhado está elegível para reenvio automático agora.
 */
export const isLogEligibleForRetry = (log, nowMs = Date.now()) => {
  if (!log || log.direction !== 'outbound' || log.status !== 'failed') {
    return false;
  }

  const retryCount = Number(log.retryCount) || 0;
  if (retryCount >= MAX_AUTO_RETRIES) {
    return false;
  }

  // Não reenviar emails com mais de 24 horas
  const createdMs = log.createdAt ? new Date(log.createdAt).getTime() : 0;
  if (!createdMs || nowMs - createdMs > 24 * 60 * 60 * 1000) {
    return false;
  }

  const lastAttemptRef = log.metadata?.lastRetryAt || log.updatedAt || log.createdAt;
  const lastAttemptMs = new Date(lastAttemptRef).getTime();
  const requiredDelayMs = getRetryDelayMinutes(retryCount) * 60 * 1000;

  return nowMs - lastAttemptMs >= requiredDelayMs;
};

let isProcessingRetries = false;

export const processFailedEmailRetries = async () => {
  if (isProcessingRetries) return { skipped: true };
  isProcessingRetries = true;

  try {
    const ready = await ensureEmailLogTable();
    if (!ready) return { processed: 0 };

    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const candidates = await EmailLog.findAll({
      where: {
        direction: 'outbound',
        status: 'failed',
        retryCount: { [Op.lt]: MAX_AUTO_RETRIES },
        createdAt: { [Op.gte]: since24h },
      },
      order: [['createdAt', 'ASC']],
      limit: MAX_BATCH_PER_CYCLE * 2,
    });

    const nowMs = Date.now();
    const eligible = candidates.filter((log) => isLogEligibleForRetry(log, nowMs)).slice(0, MAX_BATCH_PER_CYCLE);

    if (eligible.length === 0) {
      return { processed: 0 };
    }

    let succeeded = 0;
    let failed = 0;

    for (const log of eligible) {
      const res = await retryFailedEmailLog({ logId: log.id, isProvider: true });
      if (res.success) {
        succeeded += 1;
      } else {
        failed += 1;
      }
    }

    logger.info(`🔁 [EmailRetryJob] Ciclo concluído: ${succeeded} reenviado(s), ${failed} falhado(s)`);
    return { processed: eligible.length, succeeded, failed };
  } catch (error) {
    logger.warn('⚠️ Erro no job automático de reenvio de emails:', error.message);
    return { processed: 0, error: error.message };
  } finally {
    isProcessingRetries = false;
  }
};

export const startEmailRetryJob = () => {
  cron.schedule('*/5 * * * *', async () => {
    await processFailedEmailRetries();
  });
  logger.info('✅ Job automático de retry de emails iniciado (executa a cada 5 minutos)');
};

export default {
  MAX_AUTO_RETRIES,
  getRetryDelayMinutes,
  isLogEligibleForRetry,
  processFailedEmailRetries,
  startEmailRetryJob,
};
