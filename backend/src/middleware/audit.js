import mongoose from 'mongoose';
import AuditLog from '../modules/audit/auditSchema.js';
import logger from '../config/logger.js';

const SENSITIVE_KEY_PATTERN = /(password|passwd|secret|token|apikey|api_key|authorization|credential|privatekey|private_key)/i;

/**
 * Redata recursivamente campos sensíveis (senhas, tokens, chaves SMTP/IMAP/API)
 * antes de persistir no log de auditoria.
 */
export const sanitizeAuditPayload = (value, depth = 0) => {
  if (depth > 6 || value === null || value === undefined) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(item => sanitizeAuditPayload(item, depth + 1));
  }

  if (typeof value === 'object') {
    const sanitized = {};
    for (const [key, val] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        sanitized[key] = '[REDACTED]';
      } else {
        sanitized[key] = sanitizeAuditPayload(val, depth + 1);
      }
    }
    return sanitized;
  }

  return value;
};

// Middleware para registrar ações de auditoria (não-bloqueante e sanitizado)
export const auditLog = (action, entityType) => {
  return (req, res, next) => {
    const originalJson = res.json.bind(res);

    res.json = function (data) {
      // Responder imediatamente ao cliente antes de gravar auditoria
      const result = originalJson(data);

      // Pular auditoria em ambiente de teste ou se MongoDB não estiver conectado
      if (process.env.NODE_ENV === 'test' || mongoose.connection.readyState !== 1) {
        return result;
      }

      // Salvar log de auditoria de forma assíncrona (fire-and-forget)
      if (req.user && res.statusCode < 400) {
        const auditEntry = {
          organizationId: req.user.organizationId,
          userId: req.user.id,
          userName: req.user.name,
          action,
          entityType,
          entityId: data?.id || data?.data?.id || req.params.id,
          changes: {
            body: sanitizeAuditPayload(req.body),
            params: sanitizeAuditPayload(req.params),
            query: sanitizeAuditPayload(req.query)
          },
          metadata: {
            ip: req.ip || req.connection?.remoteAddress,
            userAgent: req.get('user-agent')
          }
        };

        AuditLog.create(auditEntry).catch(err => {
          logger.error('Erro ao salvar log de auditoria:', err.message);
        });
      }

      return result;
    };

    next();
  };
};

// Função auxiliar para buscar logs
export const getAuditLogs = async (filters = {}) => {
  const {
    organizationId,
    userId,
    action,
    entityType,
    startDate,
    endDate,
    limit = 100,
    skip = 0
  } = filters;

  const query = {};

  if (organizationId) query.organizationId = organizationId;
  if (userId) query.userId = userId;
  if (action) query.action = action;
  if (entityType) query.entityType = entityType;

  if (startDate || endDate) {
    query.timestamp = {};
    if (startDate) query.timestamp.$gte = new Date(startDate);
    if (endDate) query.timestamp.$lte = new Date(endDate);
  }

  return await AuditLog
    .find(query)
    .sort({ timestamp: -1 })
    .limit(limit)
    .skip(skip)
    .lean();
};
