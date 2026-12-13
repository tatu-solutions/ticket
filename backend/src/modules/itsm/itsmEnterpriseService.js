import { sequelize } from '../../config/database.js';
import logger from '../../config/logger.js';

let itsmSchemaReadyPromise = null;

/**
 * Garante idempotentemente as tabelas ITSM Enterprise (Onda 10):
 * - `itil_problems` & `itil_problem_tickets` (Gestão de Problemas ITIL v4)
 * - `scheduled_reports` (Relatórios Agendados por Email)
 */
export const ensureItsmEnterpriseSchema = async () => {
  if (process.env.NODE_ENV === 'test') return false;

  if (!itsmSchemaReadyPromise) {
    itsmSchemaReadyPromise = (async () => {
      try {
        await sequelize.query(`
          CREATE TABLE IF NOT EXISTS itil_problems (
            id UUID PRIMARY KEY,
            organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
            problem_number VARCHAR(30) NOT NULL,
            title VARCHAR(255) NOT NULL,
            description TEXT,
            status VARCHAR(30) NOT NULL DEFAULT 'open',
            priority VARCHAR(20) NOT NULL DEFAULT 'medium',
            category VARCHAR(100),
            root_cause TEXT,
            workaround TEXT,
            permanent_fix TEXT,
            assignee_id UUID,
            known_error_article_id UUID,
            resolved_at TIMESTAMP WITH TIME ZONE,
            created_by UUID,
            created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
            UNIQUE (organization_id, problem_number)
          );
          CREATE INDEX IF NOT EXISTS idx_itil_problems_org_id ON itil_problems(organization_id);
        `);

        await sequelize.query(`
          CREATE TABLE IF NOT EXISTS itil_problem_tickets (
            id UUID PRIMARY KEY,
            organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
            problem_id UUID NOT NULL REFERENCES itil_problems(id) ON DELETE CASCADE,
            ticket_id UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
            linked_by UUID,
            created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
            UNIQUE (problem_id, ticket_id)
          );
          CREATE INDEX IF NOT EXISTS idx_itil_problem_tickets_problem_id ON itil_problem_tickets(problem_id);
          CREATE INDEX IF NOT EXISTS idx_itil_problem_tickets_ticket_id ON itil_problem_tickets(ticket_id);
        `);

        await sequelize.query(`
          CREATE TABLE IF NOT EXISTS scheduled_reports (
            id UUID PRIMARY KEY,
            organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
            name VARCHAR(150) NOT NULL,
            report_type VARCHAR(50) NOT NULL DEFAULT 'tickets_summary',
            frequency VARCHAR(20) NOT NULL DEFAULT 'weekly',
            day_of_week INTEGER NOT NULL DEFAULT 1,
            day_of_month INTEGER NOT NULL DEFAULT 1,
            send_hour INTEGER NOT NULL DEFAULT 8,
            recipients JSONB NOT NULL DEFAULT '[]'::jsonb,
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            last_run_at TIMESTAMP WITH TIME ZONE,
            next_run_at TIMESTAMP WITH TIME ZONE,
            last_error TEXT,
            created_by UUID,
            created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
          );
          CREATE INDEX IF NOT EXISTS idx_scheduled_reports_org_id ON scheduled_reports(organization_id);
          CREATE INDEX IF NOT EXISTS idx_scheduled_reports_due ON scheduled_reports(is_active, next_run_at);
        `);

        logger.info('✅ Schema ITSM Enterprise (Problemas ITIL v4 & Relatórios Agendados) verificado');
        return true;
      } catch (err) {
        logger.warn('⚠️ Falha ao verificar schema ITSM Enterprise:', err.message);
        itsmSchemaReadyPromise = null;
        return false;
      }
    })();
  }

  return itsmSchemaReadyPromise;
};

/**
 * Calcula numericamente o próximo número de Problema ITIL (PRB-001, PRB-002...).
 */
export const computeNextProblemNumber = (existingNumbers = []) => {
  let maxNum = 0;
  for (const num of existingNumbers) {
    const match = String(num || '').match(/^PRB-(\d+)$/i);
    if (match) {
      const parsed = parseInt(match[1], 10);
      if (parsed > maxNum) maxNum = parsed;
    }
  }
  return `PRB-${String(maxNum + 1).padStart(3, '0')}`;
};

/**
 * Stopwords PT/EN para deflexão inteligente de Base de Conhecimento.
 */
const STOPWORDS = new Set([
  'para', 'como', 'com', 'sem', 'por', 'que', 'uma', 'uns', 'umas', 'dos', 'das',
  'nos', 'nas', 'nao', 'não', 'esta', 'este', 'isso', 'aqui', 'mais', 'muito',
  'erro', 'ajuda', 'favor', 'bom', 'dia', 'ola', 'olá', 'the', 'and', 'for', 'with'
]);

const normalizeTokenText = (str = '') =>
  String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Motor de pontuação de deflexão KB: classifica artigos publicados conforme relevância
 * para o assunto/texto digitado pelo cliente.
 */
export const scoreKnowledgeSuggestions = (query = '', articles = [], limit = 4) => {
  const normalizedQuery = normalizeTokenText(query);
  if (normalizedQuery.length < 3) return [];

  const tokens = Array.from(
    new Set(
      normalizedQuery
        .split(' ')
        .filter((t) => t.length >= 3 && !STOPWORDS.has(t))
    )
  );

  if (tokens.length === 0) return [];

  const scored = [];
  for (const article of articles) {
    const titleNorm = normalizeTokenText(article.title);
    const contentPlain = String(article.content || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    const contentNorm = normalizeTokenText(contentPlain);

    let score = 0;
    if (titleNorm.includes(normalizedQuery)) score += 10;

    for (const token of tokens) {
      if (titleNorm.includes(token)) score += 4;
      if (contentNorm.includes(token)) score += 1;
    }

    if (score > 0) {
      scored.push({
        id: article.id,
        title: article.title,
        slug: article.slug || null,
        excerpt: contentPlain.slice(0, 180) + (contentPlain.length > 180 ? '…' : ''),
        categoryName: article.catalogCategory?.name || null,
        viewCount: Number(article.viewCount) || 0,
        helpfulCount: Number(article.helpfulCount) || 0,
        score
      });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || b.helpfulCount - a.helpfulCount || b.viewCount - a.viewCount)
    .slice(0, limit);
};

/**
 * Normaliza configuração de horário comercial & feriados da organização (usada pelo slaMonitor).
 */
export const normalizeBusinessHoursConfig = (raw = {}) => {
  const start = Math.min(Math.max(parseInt(raw.start ?? 9, 10) || 9, 0), 23);
  const end = Math.min(Math.max(parseInt(raw.end ?? 18, 10) || 18, 1), 24);
  const safeEnd = end <= start ? Math.min(start + 1, 24) : end;

  const workDays = Array.isArray(raw.workDays)
    ? Array.from(new Set(raw.workDays.map((d) => parseInt(d, 10)).filter((d) => d >= 0 && d <= 6))).sort((a, b) => a - b)
    : [1, 2, 3, 4, 5];

  const holidays = Array.isArray(raw.holidays)
    ? raw.holidays
        .map((h) => {
          if (typeof h === 'string') {
            const iso = h.slice(0, 10);
            return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? { date: iso, name: 'Feriado' } : null;
          }
          if (h && typeof h === 'object' && h.date) {
            const iso = String(h.date).slice(0, 10);
            return /^\d{4}-\d{2}-\d{2}$/.test(iso)
              ? { date: iso, name: String(h.name || 'Feriado').trim().slice(0, 120) }
              : null;
          }
          return null;
        })
        .filter(Boolean)
        .sort((a, b) => a.date.localeCompare(b.date))
    : [];

  return {
    start,
    end: safeEnd,
    timezone: String(raw.timezone || 'Africa/Luanda').slice(0, 60),
    workDays: workDays.length > 0 ? workDays : [1, 2, 3, 4, 5],
    holidays
  };
};

/**
 * Calcula a próxima data/hora de execução de um relatório agendado.
 */
export const computeNextScheduledRun = (
  { frequency = 'weekly', dayOfWeek = 1, dayOfMonth = 1, sendHour = 8 },
  fromDate = new Date()
) => {
  const base = new Date(fromDate);
  const hour = Math.min(Math.max(parseInt(sendHour, 10) || 8, 0), 23);

  if (frequency === 'daily') {
    const next = new Date(Date.UTC(
      base.getUTCFullYear(),
      base.getUTCMonth(),
      base.getUTCDate(),
      hour, 0, 0, 0
    ));
    if (next <= base) next.setUTCDate(next.getUTCDate() + 1);
    return next;
  }

  if (frequency === 'monthly') {
    const dom = Math.min(Math.max(parseInt(dayOfMonth, 10) || 1, 1), 28);
    const next = new Date(Date.UTC(
      base.getUTCFullYear(),
      base.getUTCMonth(),
      dom,
      hour, 0, 0, 0
    ));
    if (next <= base) {
      next.setUTCMonth(next.getUTCMonth() + 1);
    }
    return next;
  }

  // weekly
  const targetDow = Math.min(Math.max(parseInt(dayOfWeek, 10) || 1, 0), 6);
  const next = new Date(Date.UTC(
    base.getUTCFullYear(),
    base.getUTCMonth(),
    base.getUTCDate(),
    hour, 0, 0, 0
  ));
  let diff = (targetDow - next.getUTCDay() + 7) % 7;
  if (diff === 0 && next <= base) diff = 7;
  next.setUTCDate(next.getUTCDate() + diff);
  return next;
};

/**
 * Gera HTML executivo seguro para envio de relatório agendado.
 */
export const renderScheduledReportHtml = ({ organizationName, reportName, reportType, stats = {} }) => {
  const esc = (v) => String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const rowsHtml = Object.entries(stats)
    .map(([k, v]) => `
      <tr>
        <td style="padding:10px 14px;border-bottom:1px solid #e5e7eb;color:#4b5563;font-size:14px;">${esc(k)}</td>
        <td style="padding:10px 14px;border-bottom:1px solid #e5e7eb;color:#111827;font-size:14px;font-weight:600;text-align:right;">${esc(v)}</td>
      </tr>
    `)
    .join('');

  return `
    <div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
      <div style="background:#1d4ed8;color:#ffffff;padding:20px 24px;">
        <p style="margin:0;font-size:12px;opacity:.85;">T-Desk • Relatório Executivo Agendado</p>
        <h2 style="margin:6px 0 0;font-size:20px;">${esc(reportName)}</h2>
        <p style="margin:4px 0 0;font-size:13px;opacity:.9;">${esc(organizationName || 'Organização')} • Tipo: ${esc(reportType)}</p>
      </div>
      <div style="padding:20px 24px;background:#ffffff;">
        <table style="width:100%;border-collapse:collapse;">
          ${rowsHtml}
        </table>
        <p style="margin:18px 0 0;font-size:12px;color:#6b7280;">
          Gerado automaticamente pelo T-Desk em ${new Date().toLocaleString('pt-PT')}.
        </p>
      </div>
    </div>
  `;
};

export default {
  ensureItsmEnterpriseSchema,
  computeNextProblemNumber,
  scoreKnowledgeSuggestions,
  normalizeBusinessHoursConfig,
  computeNextScheduledRun,
  renderScheduledReportHtml
};
