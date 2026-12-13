import { sequelize } from '../../config/database.js';
import logger from '../../config/logger.js';

let governanceSchemaReadyPromise = null;

/**
 * Garante idempotentemente as tabelas e colunas de Governança PMO (Onda 9):
 * - Colunas financeiras/EVM em `projects`
 * - Tabela `project_raid_items` (RAID Log)
 * - Tabela `project_expenses` (Despesas do projeto)
 */
export const ensureProjectGovernanceSchema = async () => {
  if (process.env.NODE_ENV === 'test') return false;

  if (!governanceSchemaReadyPromise) {
    governanceSchemaReadyPromise = (async () => {
      try {
        await sequelize.query(`
          ALTER TABLE projects
            ADD COLUMN IF NOT EXISTS budget_planned DECIMAL(14, 2) DEFAULT 0,
            ADD COLUMN IF NOT EXISTS budget_currency VARCHAR(10) NOT NULL DEFAULT 'AOA',
            ADD COLUMN IF NOT EXISTS hourly_rate DECIMAL(12, 2) DEFAULT 0;
        `);

        await sequelize.query(`
          CREATE TABLE IF NOT EXISTS project_raid_items (
            id UUID PRIMARY KEY,
            organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
            project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
            type VARCHAR(20) NOT NULL DEFAULT 'risk',
            title VARCHAR(255) NOT NULL,
            description TEXT,
            probability INTEGER NOT NULL DEFAULT 3,
            impact INTEGER NOT NULL DEFAULT 3,
            score INTEGER NOT NULL DEFAULT 9,
            status VARCHAR(20) NOT NULL DEFAULT 'open',
            mitigation_plan TEXT,
            contingency_plan TEXT,
            owner_id UUID,
            due_date DATE,
            client_visible BOOLEAN NOT NULL DEFAULT FALSE,
            created_by UUID,
            created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
          );
          CREATE INDEX IF NOT EXISTS idx_project_raid_project_id ON project_raid_items(project_id);
          CREATE INDEX IF NOT EXISTS idx_project_raid_org_id ON project_raid_items(organization_id);
        `);

        await sequelize.query(`
          CREATE TABLE IF NOT EXISTS project_expenses (
            id UUID PRIMARY KEY,
            organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
            project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
            category VARCHAR(30) NOT NULL DEFAULT 'other',
            description VARCHAR(255) NOT NULL,
            amount DECIMAL(14, 2) NOT NULL DEFAULT 0,
            expense_date DATE,
            status VARCHAR(20) NOT NULL DEFAULT 'paid',
            notes TEXT,
            created_by UUID,
            created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
          );
          CREATE INDEX IF NOT EXISTS idx_project_expenses_project_id ON project_expenses(project_id);
          CREATE INDEX IF NOT EXISTS idx_project_expenses_org_id ON project_expenses(organization_id);
        `);

        logger.info('✅ Schema Governança PMO (RAID, Budget/EVM, Expenses) verificado com sucesso');
        return true;
      } catch (err) {
        logger.warn('⚠️ Falha ao verificar schema Governança PMO:', err.message);
        governanceSchemaReadyPromise = null;
        return false;
      }
    })();
  }

  return governanceSchemaReadyPromise;
};

/**
 * Classifica o score (1..25) de um item RAID em severidade.
 */
export const getRaidSeverity = (score) => {
  const s = Number(score) || 0;
  if (s >= 15) return 'critical';
  if (s >= 9) return 'high';
  if (s >= 5) return 'medium';
  return 'low';
};

/**
 * Calcula estatísticas RAID e matriz 5x5 (Probabilidade × Impacto).
 * matrix[impactIndex 0..4][probIndex 0..4], onde impacto 5 está em index 4 e prob 5 em index 4.
 */
export const calculateRaidSummary = (items = []) => {
  const byType = {
    risk: 0,
    assumption: 0,
    issue: 0,
    dependency: 0,
    decision: 0
  };
  const bySeverity = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0
  };
  const matrix = Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => 0));

  let openCount = 0;
  let highExposureOpen = 0;
  let clientVisibleCount = 0;

  for (const item of items) {
    const type = item.type || 'risk';
    if (byType[type] !== undefined) byType[type] += 1;

    const prob = Math.min(Math.max(parseInt(item.probability ?? 3, 10) || 3, 1), 5);
    const imp = Math.min(Math.max(parseInt(item.impact ?? 3, 10) || 3, 1), 5);
    const score = Number(item.score) || prob * imp;
    const severity = getRaidSeverity(score);

    bySeverity[severity] += 1;

    const isActive = !['resolved', 'closed'].includes(item.status);
    if (isActive) {
      openCount += 1;
      if (score >= 12) highExposureOpen += 1;
      matrix[imp - 1][prob - 1] += 1;
    }

    if (item.clientVisible) {
      clientVisibleCount += 1;
    }
  }

  return {
    total: items.length,
    openCount,
    highExposureOpen,
    clientVisibleCount,
    byType,
    bySeverity,
    matrix
  };
};

/**
 * Calcula métricas de Earned Value Management (EVM) e Orçamento do Projeto.
 *
 * - BAC (Budget at Completion): orçamento planeado
 * - PV  (Planned Value): fração do tempo decorrido × BAC
 * - EV  (Earned Value): progresso real (%) × BAC
 * - AC  (Actual Cost): custo de horas reais (tarefas + tickets) + despesas comprometidas/pagas
 * - SPI = EV / PV | CPI = EV / AC | CV = EV - AC | SV = EV - PV | EAC = BAC / CPI
 */
export const calculateProjectEvm = ({
  project = {},
  tasks = [],
  expenses = [],
  ticketTrackedHours = 0,
  now = new Date()
} = {}) => {
  const bac = Math.max(0, Number(project.budgetPlanned) || 0);
  const hourlyRate = Math.max(0, Number(project.hourlyRate) || 0);
  const currency = project.budgetCurrency || 'AOA';
  const actualProgress = Math.min(Math.max(Number(project.progress) || 0, 0), 100);

  // Fração planeada pelo calendário do projeto (startDate .. endDate)
  let plannedPercent = 0;
  if (project.startDate && project.endDate) {
    const startMs = new Date(`${String(project.startDate).slice(0, 10)}T00:00:00Z`).getTime();
    const endMs = new Date(`${String(project.endDate).slice(0, 10)}T23:59:59Z`).getTime();
    const nowMs = new Date(now).getTime();

    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs) {
      if (nowMs <= startMs) {
        plannedPercent = 0;
      } else if (nowMs >= endMs) {
        plannedPercent = 100;
      } else {
        plannedPercent = ((nowMs - startMs) / (endMs - startMs)) * 100;
      }
    }
  } else if (actualProgress > 0) {
    plannedPercent = actualProgress;
  }

  const taskEstimatedHours = tasks.reduce((sum, t) => sum + (Number(t.estimatedHours) || 0), 0);
  const taskActualHours = tasks.reduce((sum, t) => sum + (Number(t.actualHours) || 0), 0);
  const safeTicketHours = Math.max(0, Number(ticketTrackedHours) || 0);
  const totalActualHours = taskActualHours + safeTicketHours;

  const laborCost = totalActualHours * hourlyRate;

  let paidExpenses = 0;
  let committedExpenses = 0;
  let plannedExpenses = 0;
  const expensesByCategory = {};

  for (const exp of expenses) {
    const amt = Math.max(0, Number(exp.amount) || 0);
    const cat = exp.category || 'other';
    expensesByCategory[cat] = (expensesByCategory[cat] || 0) + amt;

    if (exp.status === 'paid') paidExpenses += amt;
    else if (exp.status === 'committed') committedExpenses += amt;
    else plannedExpenses += amt;
  }

  const actualExpenses = paidExpenses + committedExpenses;
  const ac = laborCost + actualExpenses;
  const pv = bac * (plannedPercent / 100);
  const ev = bac * (actualProgress / 100);

  const spi = pv > 0 ? ev / pv : (actualProgress > 0 ? 1 : 1);
  const cpi = ac > 0 ? ev / ac : 1;
  const sv = ev - pv;
  const cv = ev - ac;
  const eac = cpi > 0 && bac > 0 ? bac / cpi : (ac > bac ? ac : bac);
  const vac = bac - eac;
  const burnRatePercent = bac > 0 ? (ac / bac) * 100 : 0;

  let health = 'healthy';
  if (bac > 0) {
    if ((ac > 0 && cpi < 0.8) || (pv > 0 && spi < 0.8) || burnRatePercent > 110) {
      health = 'critical';
    } else if ((ac > 0 && cpi < 0.95) || (pv > 0 && spi < 0.95) || burnRatePercent > 90) {
      health = 'warning';
    }
  }

  const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;

  return {
    currency,
    hourlyRate: round2(hourlyRate),
    bac: round2(bac),
    pv: round2(pv),
    ev: round2(ev),
    ac: round2(ac),
    spi: round2(spi),
    cpi: round2(cpi),
    sv: round2(sv),
    cv: round2(cv),
    eac: round2(eac),
    vac: round2(vac),
    plannedPercent: round2(plannedPercent),
    actualProgress: round2(actualProgress),
    burnRatePercent: round2(burnRatePercent),
    health,
    hours: {
      estimated: round2(taskEstimatedHours),
      taskActual: round2(taskActualHours),
      ticketTracked: round2(safeTicketHours),
      totalActual: round2(totalActualHours)
    },
    costs: {
      labor: round2(laborCost),
      paidExpenses: round2(paidExpenses),
      committedExpenses: round2(committedExpenses),
      plannedExpenses: round2(plannedExpenses),
      totalExpenses: round2(actualExpenses),
      byCategory: expensesByCategory
    }
  };
};

/**
 * Escapa texto conforme RFC 5545 para ficheiros iCalendar (.ics).
 */
export const escapeIcsText = (value = '') => {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
};

const formatIcsDateOnly = (dateInput) => {
  if (!dateInput) return null;
  const iso = String(dateInput).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  return iso.replace(/-/g, '');
};

const addOneDayIso = (dateInput) => {
  const iso = String(dateInput).slice(0, 10);
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10).replace(/-/g, '');
};

/**
 * Gera conteúdo RFC 5545 (.ics) a partir de eventos de calendário do projeto.
 */
export const generateIcsCalendar = ({
  calendarName = 'T-Desk Projeto',
  events = [],
  generatedAt = new Date()
} = {}) => {
  const dtStamp = new Date(generatedAt)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//T-Desk PMO//Project Calendar//PT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`
  ];

  for (const ev of events) {
    const startStr = formatIcsDateOnly(ev.startDate || ev.date);
    if (!startStr) continue;
    const endRaw = ev.endDate || ev.startDate || ev.date;
    const endExclusive = addOneDayIso(endRaw) || startStr;

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${escapeIcsText(ev.uid || `${ev.type || 'evt'}-${ev.id}@tdesk.local`)}`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`DTSTART;VALUE=DATE:${startStr}`);
    lines.push(`DTEND;VALUE=DATE:${endExclusive}`);
    lines.push(`SUMMARY:${escapeIcsText(ev.title || 'Evento do Projeto')}`);
    if (ev.description) {
      lines.push(`DESCRIPTION:${escapeIcsText(ev.description)}`);
    }
    if (ev.category) {
      lines.push(`CATEGORIES:${escapeIcsText(ev.category)}`);
    }
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
};

/**
 * Constrói eventos normalizados de calendário para um projeto (fases, tarefas, marcos, sprints e RAID).
 */
export const buildProjectCalendarEvents = ({
  project,
  phases = [],
  tasks = [],
  sprints = [],
  raidItems = []
} = {}) => {
  const events = [];
  const prefix = project?.code ? `[${project.code}] ` : '';

  if (project?.startDate) {
    events.push({
      id: `project-start-${project.id}`,
      uid: `project-start-${project.id}@tdesk`,
      type: 'project',
      category: 'PROJETO',
      title: `${prefix}Início: ${project.name}`,
      date: String(project.startDate).slice(0, 10),
      startDate: String(project.startDate).slice(0, 10),
      endDate: String(project.startDate).slice(0, 10),
      status: project.status,
      description: project.description || ''
    });
  }

  if (project?.endDate) {
    events.push({
      id: `project-end-${project.id}`,
      uid: `project-end-${project.id}@tdesk`,
      type: 'project',
      category: 'ENTREGA',
      title: `${prefix}Entrega Prevista: ${project.name}`,
      date: String(project.endDate).slice(0, 10),
      startDate: String(project.endDate).slice(0, 10),
      endDate: String(project.endDate).slice(0, 10),
      status: project.status,
      description: project.description || ''
    });
  }

  for (const phase of phases) {
    const start = phase.startDate ? String(phase.startDate).slice(0, 10) : null;
    const end = phase.endDate ? String(phase.endDate).slice(0, 10) : start;
    if (start || end) {
      events.push({
        id: `phase-${phase.id}`,
        uid: `phase-${phase.id}@tdesk`,
        type: 'phase',
        category: 'FASE',
        title: `${prefix}Fase: ${phase.name}`,
        date: end || start,
        startDate: start || end,
        endDate: end || start,
        status: phase.status,
        progress: phase.progress || 0,
        description: phase.description || ''
      });
    }
  }

  for (const sprint of sprints) {
    const start = sprint.startDate ? String(sprint.startDate).slice(0, 10) : null;
    const end = sprint.endDate ? String(sprint.endDate).slice(0, 10) : start;
    if (start || end) {
      events.push({
        id: `sprint-${sprint.id}`,
        uid: `sprint-${sprint.id}@tdesk`,
        type: 'sprint',
        category: 'SPRINT',
        title: `${prefix}${sprint.name}`,
        date: end || start,
        startDate: start || end,
        endDate: end || start,
        status: sprint.status,
        description: sprint.goal || ''
      });
    }
  }

  for (const task of tasks) {
    const isMilestone = Boolean(task.isMilestone || task.taskType === 'milestone');
    const due = task.dueDate ? String(task.dueDate).slice(0, 10) : null;
    const start = task.startDate ? String(task.startDate).slice(0, 10) : due;
    if (!due && !start) continue;

    events.push({
      id: `task-${task.id}`,
      uid: `task-${task.id}@tdesk`,
      type: isMilestone ? 'milestone' : 'task',
      category: isMilestone ? 'MARCO' : 'TAREFA',
      title: `${prefix}${isMilestone ? '◆ ' : ''}${task.title}`,
      date: due || start,
      startDate: start || due,
      endDate: due || start,
      status: task.status,
      priority: task.priority,
      isMilestone,
      assigneeName: task.assignee?.name || null,
      description: task.description || ''
    });
  }

  for (const raid of raidItems) {
    if (!raid.dueDate) continue;
    const date = String(raid.dueDate).slice(0, 10);
    events.push({
      id: `raid-${raid.id}`,
      uid: `raid-${raid.id}@tdesk`,
      type: 'raid',
      category: `RAID-${String(raid.type || 'risk').toUpperCase()}`,
      title: `${prefix}[RAID] ${raid.title}`,
      date,
      startDate: date,
      endDate: date,
      status: raid.status,
      description: raid.mitigationPlan || raid.description || ''
    });
  }

  events.sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  return events;
};

/**
 * Calcula Carga de Trabalho (Workload) por recurso com previsão de capacidade semanal.
 *
 * - Agrupa tarefas ativas (status !== 'done') por responsável + bucket "Não atribuídas"
 * - Calcula horas restantes = max(estimatedHours - actualHours, 2h default se sem estimativa)
 * - Distribui carga pelos próximos 4 blocos semanais ou pela semana atual quando vencida/sem prazo
 * - Marca `overloaded` quando utilização semanal > 100% (ou pico semanal > weeklyCapacityHours)
 */
export const calculateResourceWorkload = ({
  tasks = [],
  weeklyCapacityHours = 40,
  now = new Date()
} = {}) => {
  const cap = Math.max(1, Number(weeklyCapacityHours) || 40);
  const nowDate = new Date(now);
  const todayIso = nowDate.toISOString().slice(0, 10);

  // Construir 4 semanas rolantes (Semana 1..4)
  const weeks = [];
  const startOfHorizon = new Date(`${todayIso}T00:00:00Z`);
  for (let w = 0; w < 4; w += 1) {
    const start = new Date(startOfHorizon);
    start.setUTCDate(start.getUTCDate() + w * 7);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 6);
    weeks.push({
      index: w,
      label: w === 0 ? 'Esta Semana' : `Sem +${w}`,
      startDate: start.toISOString().slice(0, 10),
      endDate: end.toISOString().slice(0, 10),
      startMs: start.getTime(),
      endMs: end.getTime() + 86399999
    });
  }

  const buckets = new Map();

  const ensureBucket = (key, meta) => {
    if (!buckets.has(key)) {
      buckets.set(key, {
        userId: meta.userId || null,
        name: meta.name || 'Não atribuído',
        email: meta.email || null,
        avatar: meta.avatar || null,
        activeTasks: 0,
        completedTasks: 0,
        overdueTasks: 0,
        blockedTasks: 0,
        estimatedHours: 0,
        actualHours: 0,
        remainingHours: 0,
        weeklyHours: [0, 0, 0, 0],
        projects: new Set(),
        tasks: []
      });
    }
    return buckets.get(key);
  };

  for (const task of tasks) {
    const userId = task.assignedTo || task.assignee?.id || null;
    const key = userId || '__unassigned__';
    const bucket = ensureBucket(key, {
      userId,
      name: task.assignee?.name || (userId ? 'Utilizador' : 'Não atribuído'),
      email: task.assignee?.email || null,
      avatar: task.assignee?.avatar || null
    });

    if (task.project?.code || task.projectCode) {
      bucket.projects.add(task.project?.code || task.projectCode);
    }

    const est = Math.max(0, Number(task.estimatedHours) || 0);
    const act = Math.max(0, Number(task.actualHours) || 0);
    bucket.estimatedHours += est;
    bucket.actualHours += act;

    if (task.status === 'done') {
      bucket.completedTasks += 1;
      continue;
    }

    bucket.activeTasks += 1;
    if (task.isBlocked) bucket.blockedTasks += 1;

    const dueIso = task.dueDate ? String(task.dueDate).slice(0, 10) : null;
    const isOverdue = Boolean(dueIso && dueIso < todayIso);
    if (isOverdue) bucket.overdueTasks += 1;

    // Horas remanescentes (se não estimada, assume 4h padrão para não ficar invisível)
    const remaining = est > 0 ? Math.max(0, est - act) : 4;
    bucket.remainingHours += remaining;

    // Determinar em quais das 4 semanas a tarefa incide
    const taskStartMs = task.startDate
      ? new Date(`${String(task.startDate).slice(0, 10)}T00:00:00Z`).getTime()
      : startOfHorizon.getTime();
    const taskEndMs = dueIso
      ? new Date(`${dueIso}T23:59:59Z`).getTime()
      : startOfHorizon.getTime() + 6 * 86400000;

    const matchingWeeks = [];
    for (const w of weeks) {
      if (taskEndMs >= w.startMs && taskStartMs <= w.endMs) {
        matchingWeeks.push(w.index);
      }
    }

    if (matchingWeeks.length === 0) {
      // Atrasada ou antes do horizonte -> aloca na semana 0; muito futura -> semana 3
      const targetIdx = taskEndMs < weeks[0].startMs ? 0 : 3;
      bucket.weeklyHours[targetIdx] += remaining;
    } else {
      const perWeek = remaining / matchingWeeks.length;
      for (const idx of matchingWeeks) {
        bucket.weeklyHours[idx] += perWeek;
      }
    }

    bucket.tasks.push({
      id: task.id,
      title: task.title,
      status: task.status,
      priority: task.priority,
      dueDate: dueIso,
      isOverdue,
      isBlocked: Boolean(task.isBlocked),
      remainingHours: Math.round(remaining * 10) / 10,
      projectCode: task.project?.code || task.projectCode || null,
      projectId: task.projectId || task.project?.id || null
    });
  }

  const round1 = (v) => Math.round((Number(v) || 0) * 10) / 10;

  const resources = Array.from(buckets.values())
    .map((b) => {
      const peakWeeklyHours = Math.max(...b.weeklyHours, 0);
      const currentWeekHours = b.weeklyHours[0] || 0;
      const utilizationPercent = Math.round((peakWeeklyHours / cap) * 100);
      let status = 'available';
      if (b.userId) {
        if (utilizationPercent > 100) status = 'overloaded';
        else if (utilizationPercent >= 70) status = 'balanced';
      } else {
        status = 'unassigned';
      }

      return {
        userId: b.userId,
        name: b.name,
        email: b.email,
        avatar: b.avatar,
        activeTasks: b.activeTasks,
        completedTasks: b.completedTasks,
        overdueTasks: b.overdueTasks,
        blockedTasks: b.blockedTasks,
        estimatedHours: round1(b.estimatedHours),
        actualHours: round1(b.actualHours),
        remainingHours: round1(b.remainingHours),
        currentWeekHours: round1(currentWeekHours),
        peakWeeklyHours: round1(peakWeeklyHours),
        weeklyCapacityHours: cap,
        utilizationPercent,
        status,
        projectsCount: b.projects.size,
        weeklyBreakdown: weeks.map((w, idx) => ({
          label: w.label,
          startDate: w.startDate,
          endDate: w.endDate,
          hours: round1(b.weeklyHours[idx]),
          utilizationPercent: Math.round((b.weeklyHours[idx] / cap) * 100)
        })),
        tasks: b.tasks.slice(0, 15)
      };
    })
    .sort((a, b) => {
      if (!a.userId && b.userId) return 1;
      if (a.userId && !b.userId) return -1;
      return b.utilizationPercent - a.utilizationPercent;
    });

  const assignedResources = resources.filter((r) => r.userId);
  const overloadedCount = assignedResources.filter((r) => r.status === 'overloaded').length;
  const unassignedBucket = resources.find((r) => !r.userId);

  return {
    weeklyCapacityHours: cap,
    weeks: weeks.map(({ label, startDate, endDate }) => ({ label, startDate, endDate })),
    summary: {
      totalResources: assignedResources.length,
      overloadedCount,
      unassignedTasks: unassignedBucket ? unassignedBucket.activeTasks : 0,
      totalActiveTasks: resources.reduce((s, r) => s + r.activeTasks, 0),
      totalRemainingHours: round1(resources.reduce((s, r) => s + r.remainingHours, 0))
    },
    resources
  };
};

export default {
  ensureProjectGovernanceSchema,
  getRaidSeverity,
  calculateRaidSummary,
  calculateProjectEvm,
  escapeIcsText,
  generateIcsCalendar,
  buildProjectCalendarEvents,
  calculateResourceWorkload
};
