import Imap from 'imap-simple';
import { Organization } from '../modules/models/index.js';
import emailProcessor from './emailProcessor.js';
import { decryptSecret } from '../utils/secretCrypto.js';
import logger from '../config/logger.js';

const DEFAULT_POLL_INTERVAL_MS = parseInt(process.env.IMAP_POLL_INTERVAL_MS, 10) || 60 * 1000;
const MAX_MESSAGES_PER_CYCLE = parseInt(process.env.IMAP_MAX_MESSAGES_PER_CYCLE, 10) || 25;
const IMAP_TIMEOUT_MS = parseInt(process.env.IMAP_TIMEOUT_MS, 10) || 10000;

/**
 * Resolve e valida configuração IMAP de uma organização (com suporte opcional a override de formulário para teste).
 */
export const resolveImapConfigForOrg = (orgOrEmailConfig, overrides = {}, { requireEnabled = true } = {}) => {
  const stored = orgOrEmailConfig?.settings?.email || orgOrEmailConfig || {};

  if (requireEnabled) {
    if (!stored.inboundEnabled) return null;
    if (!['imap', 'both'].includes(stored.inboundMode)) return null;
  }

  const host = String(overrides.imapHost !== undefined ? overrides.imapHost : stored.imapHost || '').trim();
  const port = parseInt(overrides.imapPort ?? stored.imapPort ?? 993, 10) || 993;
  const tls = overrides.imapTls !== undefined ? Boolean(overrides.imapTls) : stored.imapTls !== false;
  const user = String(overrides.imapUser !== undefined ? overrides.imapUser : stored.imapUser || '').trim();
  const rawPassword = overrides.imapPassword ? String(overrides.imapPassword) : decryptSecret(stored.imapPassword || '');

  if (!host || !user || !rawPassword) {
    return null;
  }

  return {
    host,
    port,
    tls,
    user,
    password: rawPassword,
    authTimeout: IMAP_TIMEOUT_MS,
    connTimeout: IMAP_TIMEOUT_MS,
    tlsOptions: {
      rejectUnauthorized: false,
      servername: host,
      minVersion: 'TLSv1.2',
    },
  };
};

/**
 * Testa ligação real a um servidor IMAP (abre INBOX, lê contagem de mensagens e fecha a sessão).
 */
export const testImapConnection = async (imapConfig, { imapClient = Imap } = {}) => {
  const startedAt = Date.now();

  if (!imapConfig?.host || !imapConfig?.user || !imapConfig?.password) {
    return {
      success: false,
      error: 'Preencha Host IMAP, Utilizador IMAP e Senha IMAP para testar a conexão.',
      latencyMs: 0,
    };
  }

  let connection = null;
  try {
    connection = await imapClient.connect({ imap: imapConfig });
    const box = await connection.openBox('INBOX');
    const latencyMs = Date.now() - startedAt;

    return {
      success: true,
      host: imapConfig.host,
      port: imapConfig.port,
      tls: imapConfig.tls,
      mailbox: 'INBOX',
      totalMessages: box?.messages?.total ?? 0,
      newMessages: box?.messages?.new ?? 0,
      latencyMs,
    };
  } catch (error) {
    const latencyMs = Date.now() - startedAt;
    return {
      success: false,
      host: imapConfig.host,
      port: imapConfig.port,
      code: error.code || error.source || null,
      error: error.message || 'Falha ao conectar ao servidor IMAP',
      latencyMs,
    };
  } finally {
    if (connection) {
      try {
        await connection.end();
      } catch {
        // Ignorar erros ao fechar conexão de teste
      }
    }
  }
};

/**
 * Calcula tempo de backoff em ms com base no número de falhas consecutivas (1m -> 3m -> 5m).
 */
export const computeBackoffMs = (consecutiveFailures) => {
  if (consecutiveFailures <= 0) return 0;
  if (consecutiveFailures === 1) return 60 * 1000;
  if (consecutiveFailures === 2) return 3 * 60 * 1000;
  return 5 * 60 * 1000;
};

class TenantImapPollerService {
  constructor() {
    this.pollTimer = null;
    this.isRunningCycle = false;
    this.activeOrgPolls = new Set();
    this.orgFailureState = new Map(); // orgId -> { count, nextAllowedAt, lastError }
  }

  start() {
    if (this.pollTimer) return;

    logger.info(`📬 Worker IMAP Multi-Tenant iniciado (ciclo a cada ${Math.round(DEFAULT_POLL_INTERVAL_MS / 1000)}s)`);

    // Primeira execução após 10s para não atrasar o boot do servidor
    this.initialTimeout = setTimeout(() => {
      this.runPollCycle().catch((err) => logger.warn('Erro no ciclo inicial IMAP multi-tenant:', err.message));
    }, 10000);

    this.pollTimer = setInterval(() => {
      this.runPollCycle().catch((err) => logger.warn('Erro no ciclo IMAP multi-tenant:', err.message));
    }, DEFAULT_POLL_INTERVAL_MS);
  }

  stop() {
    if (this.initialTimeout) {
      clearTimeout(this.initialTimeout);
      this.initialTimeout = null;
    }
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  resetBackoff(organizationId) {
    if (organizationId) {
      this.orgFailureState.delete(String(organizationId));
    }
  }

  async runPollCycle() {
    if (this.isRunningCycle) return;
    this.isRunningCycle = true;

    try {
      const organizations = await Organization.findAll({
        where: { isActive: true },
        attributes: ['id', 'name', 'slug', 'email', 'type', 'primaryColor', 'settings'],
      });

      const imapOrgs = organizations.filter((org) => Boolean(resolveImapConfigForOrg(org)));

      if (imapOrgs.length === 0) {
        return;
      }

      for (const org of imapOrgs) {
        await this.pollOrganization(org);
      }
    } catch (error) {
      logger.warn('⚠️ Erro ao listar organizações para polling IMAP:', error.message);
    } finally {
      this.isRunningCycle = false;
    }
  }

  async pollOrganization(org, { ignoreBackoff = false } = {}) {
    const orgId = String(org.id);

    if (this.activeOrgPolls.has(orgId)) {
      return { skipped: true, reason: 'already_polling' };
    }

    const failState = this.orgFailureState.get(orgId);
    if (!ignoreBackoff && failState && Date.now() < failState.nextAllowedAt) {
      return { skipped: true, reason: 'backoff' };
    }

    const imapConfig = resolveImapConfigForOrg(org);
    if (!imapConfig) {
      return { skipped: true, reason: 'not_configured' };
    }

    this.activeOrgPolls.add(orgId);
    let connection = null;
    let processedCount = 0;

    try {
      connection = await Imap.connect({ imap: imapConfig });
      await connection.openBox('INBOX');

      const messages = await connection.search(['UNSEEN'], {
        bodies: [''],
        markSeen: true,
      });

      const batch = messages.slice(0, MAX_MESSAGES_PER_CYCLE);
      if (batch.length > 0) {
        logger.info(`📬 [IMAP Multi-Tenant] ${batch.length} email(s) não lido(s) em ${org.slug || org.name}`);
      }

      const emailConfig = org.settings?.email || {};
      const isProviderOrg = org.type === 'provider';

      for (const message of batch) {
        try {
          const parsed = await emailProcessor.parseEmail(message);
          await emailProcessor.processIncomingEmail(parsed, {
            organizationId: isProviderOrg ? null : org.id,
            emailConfig,
            organization: isProviderOrg ? null : org,
            inboundProvider: 'imap',
          });
          processedCount += 1;
        } catch (msgError) {
          logger.error(`Erro ao processar mensagem IMAP de ${org.slug || org.id}:`, msgError.message);
        }
      }

      // Resetar backoff em caso de sucesso
      this.orgFailureState.delete(orgId);
      return { success: true, processedCount };
    } catch (error) {
      const prevCount = failState?.count || 0;
      const nextCount = prevCount + 1;
      const backoffMs = computeBackoffMs(nextCount);

      this.orgFailureState.set(orgId, {
        count: nextCount,
        nextAllowedAt: Date.now() + backoffMs,
        lastError: error.message,
      });

      logger.warn(`⚠️ [IMAP Multi-Tenant] Falha em ${org.slug || org.name} (${imapConfig.host}:${imapConfig.port}): ${error.message} — próxima tentativa em ${Math.round(backoffMs / 1000)}s`);
      return { success: false, error: error.message };
    } finally {
      this.activeOrgPolls.delete(orgId);
      if (connection) {
        try {
          await connection.end();
        } catch {
          // Ignorar erro no fechamento
        }
      }
    }
  }
}

export default new TenantImapPollerService();
