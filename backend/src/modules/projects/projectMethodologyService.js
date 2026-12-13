import { sequelize } from '../../config/database.js';
import logger from '../../config/logger.js';

let schemaReadyPromise = null;

/**
 * Garante idempotentemente as tabelas e colunas PMO (Sprints, Baseline, WIP, Story Points, Marcos, Bloqueios)
 * sem exigir migração manual na VPS.
 */
export const ensureProjectMethodologySchema = async () => {
  if (process.env.NODE_ENV === 'test') return false;

  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      try {
        await sequelize.query(`
          ALTER TABLE projects
            ADD COLUMN IF NOT EXISTS methodology_config JSONB DEFAULT '{}'::jsonb,
            ADD COLUMN IF NOT EXISTS baseline_start_date DATE,
            ADD COLUMN IF NOT EXISTS baseline_end_date DATE,
            ADD COLUMN IF NOT EXISTS objectives TEXT,
            ADD COLUMN IF NOT EXISTS scope TEXT;
        `);

        await sequelize.query(`
          CREATE TABLE IF NOT EXISTS project_sprints (
            id UUID PRIMARY KEY,
            project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
            name VARCHAR(120) NOT NULL,
            goal TEXT,
            start_date DATE,
            end_date DATE,
            status VARCHAR(30) NOT NULL DEFAULT 'planned',
            capacity_points INTEGER,
            velocity_points INTEGER,
            retrospective_notes TEXT,
            order_index INTEGER NOT NULL DEFAULT 0,
            created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
          );
          CREATE INDEX IF NOT EXISTS idx_project_sprints_project_id ON project_sprints(project_id);
        `);

        await sequelize.query(`
          ALTER TABLE project_tasks
            ADD COLUMN IF NOT EXISTS task_type VARCHAR(30) NOT NULL DEFAULT 'task',
            ADD COLUMN IF NOT EXISTS story_points INTEGER,
            ADD COLUMN IF NOT EXISTS sprint_id UUID REFERENCES project_sprints(id) ON DELETE SET NULL,
            ADD COLUMN IF NOT EXISTS is_milestone BOOLEAN NOT NULL DEFAULT FALSE,
            ADD COLUMN IF NOT EXISTS is_blocked BOOLEAN NOT NULL DEFAULT FALSE,
            ADD COLUMN IF NOT EXISTS blocked_reason TEXT,
            ADD COLUMN IF NOT EXISTS started_at TIMESTAMP WITH TIME ZONE,
            ADD COLUMN IF NOT EXISTS parent_task_id UUID REFERENCES project_tasks(id) ON DELETE SET NULL;
        `);

        logger.info('✅ Schema PMO (Metodologias, Sprints, Baseline, WIP, CPM) verificado com sucesso');
        return true;
      } catch (err) {
        logger.warn('⚠️ Falha ao verificar schema PMO:', err.message);
        schemaReadyPromise = null;
        return false;
      }
    })();
  }

  return schemaReadyPromise;
};

/**
 * Blueprint dinâmico por metodologia (define artefactos, abas, terminologia e métricas).
 */
export const getMethodologyBlueprint = (methodology = 'waterfall') => {
  const key = String(methodology || 'waterfall').toLowerCase();

  const blueprints = {
    waterfall: {
      methodology: 'waterfall',
      label: 'Waterfall (Cascata / PMBOK)',
      primaryView: 'gantt',
      phaseLabel: 'Fases (WBS)',
      taskLabel: 'Atividades',
      features: {
        sprints: false,
        backlog: false,
        storyPoints: false,
        wipLimits: false,
        ganttCpm: true,
        baseline: true,
        milestones: true,
        flowMetrics: false
      },
      recommendedTabs: ['overview', 'phases', 'governance', 'stakeholders', 'tickets'],
      defaultConfig: {
        wipLimits: {},
        sprintDurationDays: 14
      }
    },
    scrum: {
      methodology: 'scrum',
      label: 'Scrum',
      primaryView: 'sprints',
      phaseLabel: 'Épicos / Módulos',
      taskLabel: 'User Stories & Tarefas',
      features: {
        sprints: true,
        backlog: true,
        storyPoints: true,
        wipLimits: true,
        ganttCpm: false,
        baseline: false,
        milestones: false,
        flowMetrics: true
      },
      recommendedTabs: ['overview', 'sprints', 'phases', 'stakeholders', 'tickets'],
      defaultConfig: {
        wipLimits: { in_progress: 5, in_review: 3 },
        sprintDurationDays: 14
      }
    },
    agile: {
      methodology: 'agile',
      label: 'Agile (Iterativo)',
      primaryView: 'sprints',
      phaseLabel: 'Épicos / Releases',
      taskLabel: 'Itens de Backlog',
      features: {
        sprints: true,
        backlog: true,
        storyPoints: true,
        wipLimits: true,
        ganttCpm: false,
        baseline: false,
        milestones: true,
        flowMetrics: true
      },
      recommendedTabs: ['overview', 'sprints', 'phases', 'stakeholders', 'tickets'],
      defaultConfig: {
        wipLimits: { in_progress: 5, in_review: 3 },
        sprintDurationDays: 14
      }
    },
    kanban: {
      methodology: 'kanban',
      label: 'Kanban (Fluxo Contínuo)',
      primaryView: 'kanban',
      phaseLabel: 'Fluxos / Áreas',
      taskLabel: 'Cartões',
      features: {
        sprints: false,
        backlog: false,
        storyPoints: false,
        wipLimits: true,
        ganttCpm: false,
        baseline: false,
        milestones: false,
        flowMetrics: true
      },
      recommendedTabs: ['overview', 'phases', 'stakeholders', 'tickets'],
      defaultConfig: {
        wipLimits: { todo: 10, in_progress: 4, in_review: 3 },
        sprintDurationDays: 14
      }
    },
    hybrid: {
      methodology: 'hybrid',
      label: 'Híbrido (Water-Scrum-Fall)',
      primaryView: 'gantt',
      phaseLabel: 'Macro-Fases (WBS)',
      taskLabel: 'Entregas & Stories',
      features: {
        sprints: true,
        backlog: true,
        storyPoints: true,
        wipLimits: true,
        ganttCpm: true,
        baseline: true,
        milestones: true,
        flowMetrics: true
      },
      recommendedTabs: ['overview', 'phases', 'sprints', 'governance', 'stakeholders', 'tickets'],
      defaultConfig: {
        wipLimits: { in_progress: 6, in_review: 4 },
        sprintDurationDays: 14
      }
    }
  };

  return blueprints[key] || blueprints.waterfall;
};

/**
 * Calcula duração em dias de uma tarefa (mínimo 1 dia, 0 para milestone).
 */
const getTaskDurationDays = (task) => {
  if (task.isMilestone || task.taskType === 'milestone') return 0;
  if (task.startDate && task.dueDate) {
    const start = new Date(task.startDate).getTime();
    const end = new Date(task.dueDate).getTime();
    if (!Number.isNaN(start) && !Number.isNaN(end) && end >= start) {
      return Math.max(1, Math.round((end - start) / (1000 * 60 * 60 * 24)) + 1);
    }
  }
  const est = Number(task.estimatedHours);
  if (Number.isFinite(est) && est > 0) {
    return Math.max(1, Math.ceil(est / 8));
  }
  return 1;
};

/**
 * Critical Path Method (CPM) — Calcula Early Start, Early Finish, Late Start, Late Finish,
 * Folga (Slack) e identifica todas as tarefas no Caminho Crítico (slack === 0).
 * @param {Array} tasks - Lista de tarefas ({ id, startDate, dueDate, estimatedHours, isMilestone, taskType })
 * @param {Array} dependencies - Lista de dependências ({ taskId, dependsOnTaskId } ou { targetTaskId, sourceTaskId })
 */
export const calculateCriticalPath = (tasks = [], dependencies = []) => {
  if (!Array.isArray(tasks) || tasks.length === 0) {
    return {
      criticalTaskIds: [],
      projectDurationDays: 0,
      nodes: {}
    };
  }

  const taskMap = new Map();
  const preds = new Map();
  const succs = new Map();

  for (const t of tasks) {
    taskMap.set(t.id, {
      id: t.id,
      duration: getTaskDurationDays(t),
      es: 0,
      ef: 0,
      ls: 0,
      lf: 0,
      slack: 0,
      isCritical: false
    });
    preds.set(t.id, []);
    succs.set(t.id, []);
  }

  for (const dep of dependencies) {
    const target = dep.taskId || dep.targetTaskId;
    const source = dep.dependsOnTaskId || dep.sourceTaskId;
    if (taskMap.has(target) && taskMap.has(source) && target !== source) {
      preds.get(target).push(source);
      succs.get(source).push(target);
    }
  }

  // Kahn's topological sort
  const inDegree = new Map();
  for (const id of taskMap.keys()) {
    inDegree.set(id, preds.get(id).length);
  }
  const queue = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const topoOrder = [];
  while (queue.length > 0) {
    const curr = queue.shift();
    topoOrder.push(curr);
    for (const next of succs.get(curr)) {
      const nextDeg = inDegree.get(next) - 1;
      inDegree.set(next, nextDeg);
      if (nextDeg === 0) queue.push(next);
    }
  }

  // Fallback se existir ciclo inesperado
  if (topoOrder.length < taskMap.size) {
    for (const id of taskMap.keys()) {
      if (!topoOrder.includes(id)) topoOrder.push(id);
    }
  }

  // Forward pass (ES / EF)
  let projectDurationDays = 0;
  for (const id of topoOrder) {
    const node = taskMap.get(id);
    const predIds = preds.get(id);
    node.es = predIds.length > 0
      ? Math.max(...predIds.map(p => taskMap.get(p).ef))
      : 0;
    node.ef = node.es + node.duration;
    if (node.ef > projectDurationDays) {
      projectDurationDays = node.ef;
    }
  }

  // Backward pass (LS / LF / Slack)
  for (let i = topoOrder.length - 1; i >= 0; i--) {
    const id = topoOrder[i];
    const node = taskMap.get(id);
    const succIds = succs.get(id);
    node.lf = succIds.length > 0
      ? Math.min(...succIds.map(s => taskMap.get(s).ls))
      : projectDurationDays;
    node.ls = node.lf - node.duration;
    node.slack = Math.max(0, node.ls - node.es);
    node.isCritical = node.slack === 0 && projectDurationDays > 0;
  }

  const criticalTaskIds = [];
  const nodes = {};
  for (const [id, node] of taskMap.entries()) {
    nodes[id] = node;
    if (node.isCritical) criticalTaskIds.push(id);
  }

  return {
    criticalTaskIds,
    projectDurationDays,
    nodes
  };
};

/**
 * Calcula curva de Burndown (ideal vs real) para uma Sprint Scrum/Agile.
 */
export const calculateSprintBurndown = (sprint, sprintTasks = []) => {
  if (!sprint) return [];
  const totalPoints = sprintTasks.reduce((sum, t) => sum + (Number(t.storyPoints) || 1), 0);
  const start = sprint.startDate ? new Date(sprint.startDate) : new Date();
  const end = sprint.endDate
    ? new Date(sprint.endDate)
    : new Date(start.getTime() + 13 * 24 * 60 * 60 * 1000);

  const totalDays = Math.max(1, Math.round((end - start) / (1000 * 60 * 60 * 24)));
  const today = new Date();
  today.setHours(23, 59, 59, 999);

  const series = [];
  for (let day = 0; day <= totalDays; day++) {
    const d = new Date(start.getTime() + day * 24 * 60 * 60 * 1000);
    const dateIso = d.toISOString().split('T')[0];
    const idealRemaining = Number((totalPoints - (totalPoints * day) / totalDays).toFixed(1));

    let actualRemaining = null;
    if (d <= today || sprint.status === 'completed') {
      const doneByDay = sprintTasks
        .filter(t => t.status === 'done' && t.completedAt && new Date(t.completedAt) <= new Date(`${dateIso}T23:59:59.999Z`))
        .reduce((sum, t) => sum + (Number(t.storyPoints) || 1), 0);
      actualRemaining = Math.max(0, totalPoints - doneByDay);
    }

    series.push({
      day: day + 1,
      date: dateIso,
      ideal: idealRemaining,
      actual: actualRemaining
    });
  }

  return series;
};

/**
 * Calcula histórico de Velocity (pontos planeados vs concluídos) por sprint.
 */
export const calculateVelocityHistory = (sprints = [], allTasks = []) => {
  return sprints.map(sprint => {
    const tasks = allTasks.filter(t => t.sprintId === sprint.id);
    const committedPoints = tasks.reduce((sum, t) => sum + (Number(t.storyPoints) || 1), 0);
    const completedPoints = tasks
      .filter(t => t.status === 'done')
      .reduce((sum, t) => sum + (Number(t.storyPoints) || 1), 0);

    return {
      sprintId: sprint.id,
      name: sprint.name,
      status: sprint.status,
      capacityPoints: sprint.capacityPoints || null,
      committedPoints,
      completedPoints: sprint.status === 'completed' && sprint.velocityPoints != null
        ? sprint.velocityPoints
        : completedPoints,
      taskCount: tasks.length,
      completedTaskCount: tasks.filter(t => t.status === 'done').length
    };
  });
};

/**
 * Calcula métricas de fluxo Kanban: Lead Time, Cycle Time, Throughput, Bloqueios e Violações WIP.
 */
export const calculateKanbanMetrics = (tasks = [], wipLimits = {}, now = new Date()) => {
  const byStatus = {
    todo: 0,
    in_progress: 0,
    in_review: 0,
    done: 0
  };

  const leadTimesHours = [];
  const cycleTimesHours = [];
  const ms7d = now.getTime() - 7 * 24 * 60 * 60 * 1000;
  const ms30d = now.getTime() - 30 * 24 * 60 * 60 * 1000;
  let throughput7d = 0;
  let throughput30d = 0;
  let blockedCount = 0;

  for (const t of tasks) {
    if (byStatus[t.status] !== undefined) byStatus[t.status] += 1;
    if (t.isBlocked && t.status !== 'done') blockedCount += 1;

    if (t.status === 'done' && t.completedAt) {
      const completedMs = new Date(t.completedAt).getTime();
      if (!Number.isNaN(completedMs)) {
        if (completedMs >= ms7d) throughput7d += 1;
        if (completedMs >= ms30d) throughput30d += 1;

        if (t.createdAt) {
          const createdMs = new Date(t.createdAt).getTime();
          if (completedMs >= createdMs) {
            leadTimesHours.push((completedMs - createdMs) / (1000 * 60 * 60));
          }
        }
        const cycleStart = t.startedAt || t.startDate || t.createdAt;
        if (cycleStart) {
          const startMs = new Date(cycleStart).getTime();
          if (completedMs >= startMs) {
            cycleTimesHours.push((completedMs - startMs) / (1000 * 60 * 60));
          }
        }
      }
    }
  }

  const avg = (arr) => (arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1)) : 0);

  const wipViolations = [];
  for (const [col, limit] of Object.entries(wipLimits || {})) {
    const parsedLimit = Number(limit);
    if (parsedLimit > 0 && (byStatus[col] || 0) > parsedLimit) {
      wipViolations.push({
        column: col,
        current: byStatus[col] || 0,
        limit: parsedLimit
      });
    }
  }

  return {
    countsByStatus: byStatus,
    blockedCount,
    avgLeadTimeHours: avg(leadTimesHours),
    avgCycleTimeHours: avg(cycleTimesHours),
    throughput7d,
    throughput30d,
    wipLimits: wipLimits || {},
    wipViolations
  };
};
