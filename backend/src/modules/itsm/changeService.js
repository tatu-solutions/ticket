import { sequelize } from '../../config/database.js';
import logger from '../../config/logger.js';
import { escapeIcsText } from '../projects/projectGovernanceService.js';

let changeSchemaReadyPromise = null;

/**
 * Garante idempotentemente as tabelas de Gestão de Mudanças ITIL v4 (Onda 12):
 * - `itil_changes`
 * - `itil_change_approvals` (CAB)
 * - `itil_change_links` (Tickets & Problemas ITIL associados)
 */
export const ensureChangeManagementSchema = async () => {
  if (process.env.NODE_ENV === 'test') return false;

  if (!changeSchemaReadyPromise) {
    changeSchemaReadyPromise = (async () => {
      try {
        await sequelize.query(`
          CREATE TABLE IF NOT EXISTS itil_changes (
            id UUID PRIMARY KEY,
            organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
            change_number VARCHAR(30) NOT NULL,
            title VARCHAR(255) NOT NULL,
            description TEXT,
            change_type VARCHAR(20) NOT NULL DEFAULT 'normal',
            status VARCHAR(30) NOT NULL DEFAULT 'draft',
            priority VARCHAR(20) NOT NULL DEFAULT 'medium',
            impact VARCHAR(20) NOT NULL DEFAULT 'medium',
            risk_level VARCHAR(20) NOT NULL DEFAULT 'medium',
            risk_score INTEGER NOT NULL DEFAULT 50,
            category VARCHAR(100),
            affected_services TEXT,
            justification TEXT,
            implementation_plan TEXT,
            rollback_plan TEXT,
            rollback_tested BOOLEAN NOT NULL DEFAULT FALSE,
            has_downtime BOOLEAN NOT NULL DEFAULT FALSE,
            expected_downtime_minutes INTEGER NOT NULL DEFAULT 0,
            planned_start_at TIMESTAMP WITH TIME ZONE,
            planned_end_at TIMESTAMP WITH TIME ZONE,
            actual_start_at TIMESTAMP WITH TIME ZONE,
            actual_end_at TIMESTAMP WITH TIME ZONE,
            cab_approvals_required INTEGER NOT NULL DEFAULT 1,
            post_implementation_review TEXT,
            requester_id UUID,
            implementer_id UUID,
            created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
            UNIQUE (organization_id, change_number)
          );
          CREATE INDEX IF NOT EXISTS idx_itil_changes_org_id ON itil_changes(organization_id);
          CREATE INDEX IF NOT EXISTS idx_itil_changes_status ON itil_changes(status);
          CREATE INDEX IF NOT EXISTS idx_itil_changes_window ON itil_changes(planned_start_at, planned_end_at);
        `);

        await sequelize.query(`
          CREATE TABLE IF NOT EXISTS itil_change_approvals (
            id UUID PRIMARY KEY,
            organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
            change_id UUID NOT NULL REFERENCES itil_changes(id) ON DELETE CASCADE,
            approver_id UUID NOT NULL,
            role_label VARCHAR(80) DEFAULT 'Membro CAB',
            decision VARCHAR(20) NOT NULL DEFAULT 'pending',
            comments TEXT,
            decided_at TIMESTAMP WITH TIME ZONE,
            created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
            UNIQUE (change_id, approver_id)
          );
          CREATE INDEX IF NOT EXISTS idx_itil_change_approvals_change_id ON itil_change_approvals(change_id);
        `);

        await sequelize.query(`
          CREATE TABLE IF NOT EXISTS itil_change_links (
            id UUID PRIMARY KEY,
            organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
            change_id UUID NOT NULL REFERENCES itil_changes(id) ON DELETE CASCADE,
            target_type VARCHAR(20) NOT NULL,
            ticket_id UUID REFERENCES tickets(id) ON DELETE CASCADE,
            problem_id UUID REFERENCES itil_problems(id) ON DELETE CASCADE,
            linked_by UUID,
            created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
          );
          CREATE INDEX IF NOT EXISTS idx_itil_change_links_change_id ON itil_change_links(change_id);
        `);

        logger.info('✅ Schema ITIL v4 Gestão de Mudanças (RFC / CAB / FSC) verificado com sucesso');
        return true;
      } catch (err) {
        logger.warn('⚠️ Falha ao verificar schema Gestão de Mudanças:', err.message);
        changeSchemaReadyPromise = null;
        return false;
      }
    })();
  }

  return changeSchemaReadyPromise;
};

/**
 * Calcula numericamente o próximo código de RFC (CHG-001, CHG-002 ... CHG-1000).
 */
export const computeNextChangeNumber = (existingNumbers = []) => {
  let maxNum = 0;
  for (const num of existingNumbers) {
    const match = String(num || '').match(/^CHG-(\d+)$/i);
    if (match) {
      const parsed = parseInt(match[1], 10);
      if (parsed > maxNum) maxNum = parsed;
    }
  }
  return `CHG-${String(maxNum + 1).padStart(3, '0')}`;
};

/**
 * Motor ITIL v4 de Avaliação de Risco da Mudança (0..100 + nível low/medium/high/critical).
 */
export const calculateChangeRiskAssessment = ({
  changeType = 'normal',
  impact = 'medium',
  priority = 'medium',
  hasDowntime = false,
  expectedDowntimeMinutes = 0,
  rollbackTested = false,
  rollbackPlan = ''
} = {}) => {
  const impactWeights = { low: 15, medium: 30, high: 45, enterprise: 60 };
  const priorityWeights = { low: 5, medium: 12, high: 20, critical: 28 };
  const typeWeights = { standard: -15, normal: 5, emergency: 20 };

  let score = (impactWeights[impact] ?? 30) + (priorityWeights[priority] ?? 12) + (typeWeights[changeType] ?? 5);

  if (hasDowntime) {
    score += 12;
    if ((Number(expectedDowntimeMinutes) || 0) >= 60) score += 8;
  }

  if (rollbackTested) {
    score -= 12;
  }
  if (!String(rollbackPlan || '').trim()) {
    score += 15;
  }

  score = Math.min(Math.max(Math.round(score), 5), 100);

  let riskLevel = 'low';
  if (score >= 75) riskLevel = 'critical';
  else if (score >= 55) riskLevel = 'high';
  else if (score >= 30) riskLevel = 'medium';

  return { riskScore: score, riskLevel };
};

/**
 * Valida pré-requisitos ITIL v4 antes de submeter, aprovar ou agendar uma Mudança (RFC).
 */
export const validateChangeGovernance = (change = {}, targetStatus = 'submitted') => {
  const errors = [];
  const type = change.changeType || 'normal';

  if (['submitted', 'cab_review', 'approved', 'scheduled', 'in_progress'].includes(targetStatus)) {
    if (!String(change.implementationPlan || '').trim()) {
      errors.push('Plano de Implementação é obrigatório antes de avançar a RFC');
    }
    if (type !== 'standard' && !String(change.rollbackPlan || '').trim()) {
      errors.push('Plano de Rollback é obrigatório para mudanças Normais e de Emergência');
    }
  }

  if (['scheduled', 'in_progress'].includes(targetStatus)) {
    if (!change.plannedStartAt || !change.plannedEndAt) {
      errors.push('Janela de manutenção (início e fim) é obrigatória para agendar a mudança');
    } else {
      const startMs = new Date(change.plannedStartAt).getTime();
      const endMs = new Date(change.plannedEndAt).getTime();
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
        errors.push('Fim da janela de manutenção deve ser posterior ao início');
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
};

/**
 * Deteta conflitos de janela de manutenção com outras mudanças ativas/agendadas da organização.
 */
export const detectMaintenanceWindowConflicts = (candidate, existingChanges = []) => {
  if (!candidate?.plannedStartAt || !candidate?.plannedEndAt) return [];
  const cStart = new Date(candidate.plannedStartAt).getTime();
  const cEnd = new Date(candidate.plannedEndAt).getTime();
  if (!Number.isFinite(cStart) || !Number.isFinite(cEnd) || cEnd <= cStart) return [];

  const activeWindowStatuses = new Set(['approved', 'scheduled', 'in_progress']);
  const conflicts = [];

  for (const other of existingChanges) {
    if (!other || other.id === candidate.id) continue;
    if (!activeWindowStatuses.has(other.status)) continue;
    if (!other.plannedStartAt || !other.plannedEndAt) continue;

    const oStart = new Date(other.plannedStartAt).getTime();
    const oEnd = new Date(other.plannedEndAt).getTime();
    if (!Number.isFinite(oStart) || !Number.isFinite(oEnd)) continue;

    if (cStart < oEnd && cEnd > oStart) {
      conflicts.push({
        id: other.id,
        changeNumber: other.changeNumber,
        title: other.title,
        status: other.status,
        plannedStartAt: other.plannedStartAt,
        plannedEndAt: other.plannedEndAt
      });
    }
  }

  return conflicts;
};

/**
 * Avalia consenso do Comité CAB (Change Advisory Board).
 */
export const evaluateCabConsensus = (approvals = [], requiredCount = 1) => {
  const required = Math.max(1, Number(requiredCount) || 1);
  const approvedCount = approvals.filter((a) => a.decision === 'approved').length;
  const rejectedCount = approvals.filter((a) => a.decision === 'rejected').length;
  const pendingCount = approvals.filter((a) => a.decision === 'pending').length;

  let consensus = 'pending';
  if (rejectedCount > 0) {
    consensus = 'rejected';
  } else if (approvedCount >= required) {
    consensus = 'approved';
  }

  return {
    consensus,
    required,
    approvedCount,
    rejectedCount,
    pendingCount,
    totalMembers: approvals.length
  };
};

const formatIcsDateTimeUtc = (dateInput) => {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
};

/**
 * Gera ficheiro iCalendar (.ics) RFC 5545 do Forward Schedule of Changes (FSC).
 */
export const generateChangesIcs = (changes = [], organizationName = 'T-Desk', generatedAt = new Date()) => {
  const dtStamp = formatIcsDateTimeUtc(generatedAt);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//T-Desk ITIL v4//Forward Schedule of Changes//PT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(`FSC Mudanças - ${organizationName}`)}`
  ];

  for (const ch of changes) {
    const startStr = formatIcsDateTimeUtc(ch.plannedStartAt);
    const endStr = formatIcsDateTimeUtc(ch.plannedEndAt);
    if (!startStr || !endStr) continue;

    const descParts = [
      `Tipo: ${ch.changeType || 'normal'}`,
      `Risco: ${ch.riskLevel || 'medium'} (${ch.riskScore || 0}/100)`,
      ch.affectedServices ? `Serviços: ${ch.affectedServices}` : null,
      ch.hasDowntime ? `Downtime previsto: ${ch.expectedDowntimeMinutes || 0} min` : 'Sem downtime previsto'
    ].filter(Boolean);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:rfc-${ch.id}@tdesk.local`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`DTSTART:${startStr}`);
    lines.push(`DTEND:${endStr}`);
    lines.push(`SUMMARY:${escapeIcsText(`[${ch.changeNumber}] ${ch.title}`)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`);
    lines.push(`CATEGORIES:${escapeIcsText(`RFC-${String(ch.changeType || 'normal').toUpperCase()}`)}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
};

export default {
  ensureChangeManagementSchema,
  computeNextChangeNumber,
  calculateChangeRiskAssessment,
  validateChangeGovernance,
  detectMaintenanceWindowConflicts,
  evaluateCabConsensus,
  generateChangesIcs
};
