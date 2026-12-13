import { Op } from 'sequelize';
import {
  Project,
  ProjectPhase,
  ProjectTask,
  ProjectTaskDependency,
  ProjectSprint
} from './index.js';
import { OrganizationUser } from '../models/index.js';
import {
  ensureProjectMethodologySchema,
  getMethodologyBlueprint,
  calculateCriticalPath,
  calculateSprintBurndown,
  calculateVelocityHistory,
  calculateKanbanMetrics
} from './projectMethodologyService.js';
import logger from '../../config/logger.js';

const VALID_TASK_TYPES = ['task', 'story', 'bug', 'epic', 'milestone'];

/**
 * GET /api/projects/:id/methodology-hub
 * Retorna blueprint dinâmico, configuração, sprints/burndown/velocity, métricas Kanban (WIP/Lead/Cycle)
 * e governança Waterfall (Marcos, Baseline, Caminho Crítico CPM).
 */
export const getMethodologyHub = async (req, res, next) => {
  try {
    await ensureProjectMethodologySchema();
    const { id } = req.params;
    const organizationId = req.user.organizationId;

    const project = await Project.findOne({ where: { id, organizationId } });
    if (!project) {
      return res.status(404).json({ success: false, error: 'Projeto não encontrado' });
    }

    const blueprint = getMethodologyBlueprint(project.methodology);
    const mergedConfig = {
      ...blueprint.defaultConfig,
      ...(project.methodologyConfig || {})
    };

    const [tasks, phases, sprints] = await Promise.all([
      ProjectTask.findAll({
        where: { projectId: id },
        order: [['orderIndex', 'ASC']],
        include: [
          { model: OrganizationUser, as: 'assignee', attributes: ['id', 'name', 'avatar'], required: false },
          { model: ProjectPhase, as: 'phase', attributes: ['id', 'name'], required: false }
        ]
      }),
      ProjectPhase.findAll({ where: { projectId: id }, order: [['orderIndex', 'ASC']] }),
      ProjectSprint.findAll({ where: { projectId: id }, order: [['orderIndex', 'ASC'], ['createdAt', 'ASC']] })
    ]);

    const taskIds = tasks.map(t => t.id);
    const dependencies = taskIds.length
      ? await ProjectTaskDependency.findAll({ where: { taskId: { [Op.in]: taskIds } } })
      : [];

    // 1. Waterfall / Hybrid: CPM + Baseline + Milestones
    const cpm = calculateCriticalPath(tasks, dependencies);
    const milestones = tasks.filter(t => t.isMilestone || t.taskType === 'milestone');
    let baselineVarianceDays = null;
    if (project.baselineEndDate && project.endDate) {
      const diffMs = new Date(project.endDate).getTime() - new Date(project.baselineEndDate).getTime();
      baselineVarianceDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
    }

    // 2. Scrum / Agile / Hybrid: Sprints + Backlog + Burndown + Velocity
    const activeSprint = sprints.find(s => s.status === 'active') || null;
    const activeSprintTasks = activeSprint ? tasks.filter(t => t.sprintId === activeSprint.id) : [];
    const backlogTasks = tasks.filter(t => !t.sprintId && t.status !== 'done');
    const burndown = activeSprint ? calculateSprintBurndown(activeSprint, activeSprintTasks) : [];
    const velocityHistory = calculateVelocityHistory(sprints, tasks);
    const completedVelocities = velocityHistory
      .filter(v => v.status === 'completed')
      .map(v => v.completedPoints);
    const averageVelocity = completedVelocities.length
      ? Number((completedVelocities.reduce((a, b) => a + b, 0) / completedVelocities.length).toFixed(1))
      : 0;

    // 3. Kanban / Agile / Hybrid: Lead Time, Cycle Time, Throughput, WIP Limits
    const kanbanMetrics = calculateKanbanMetrics(tasks, mergedConfig.wipLimits || {});

    res.json({
      success: true,
      hub: {
        blueprint,
        config: mergedConfig,
        governance: {
          objectives: project.objectives || '',
          scope: project.scope || '',
          baselineStartDate: project.baselineStartDate,
          baselineEndDate: project.baselineEndDate,
          currentStartDate: project.startDate,
          currentEndDate: project.endDate,
          baselineVarianceDays,
          milestones,
          criticalPath: {
            projectDurationDays: cpm.projectDurationDays,
            criticalTaskIds: cpm.criticalTaskIds,
            criticalTasks: tasks
              .filter(t => cpm.criticalTaskIds.includes(t.id))
              .map(t => ({
                id: t.id,
                title: t.title,
                status: t.status,
                startDate: t.startDate,
                dueDate: t.dueDate,
                phaseName: t.phase?.name || null,
                assignee: t.assignee || null,
                slack: cpm.nodes[t.id]?.slack ?? 0
              }))
          }
        },
        scrum: {
          sprints: sprints.map(s => {
            const sTasks = tasks.filter(t => t.sprintId === s.id);
            return {
              ...s.toJSON(),
              tasks: sTasks,
              totalPoints: sTasks.reduce((sum, t) => sum + (Number(t.storyPoints) || 0), 0),
              completedPoints: sTasks
                .filter(t => t.status === 'done')
                .reduce((sum, t) => sum + (Number(t.storyPoints) || 0), 0)
            };
          }),
          activeSprintId: activeSprint?.id || null,
          backlogTasks,
          burndown,
          velocityHistory,
          averageVelocity
        },
        kanban: kanbanMetrics,
        phasesCount: phases.length
      }
    });
  } catch (error) {
    logger.error('Erro ao obter methodology-hub:', error);
    next(error);
  }
};

/**
 * PUT /api/projects/:id/methodology-config
 * Atualiza limites WIP, objetivos, escopo, duração de sprint e opcionalmente congela Baseline.
 */
export const updateMethodologyConfig = async (req, res, next) => {
  try {
    await ensureProjectMethodologySchema();
    const { id } = req.params;
    const organizationId = req.user.organizationId;
    const {
      wipLimits,
      sprintDurationDays,
      objectives,
      scope,
      freezeBaseline
    } = req.body || {};

    const project = await Project.findOne({ where: { id, organizationId } });
    if (!project) {
      return res.status(404).json({ success: false, error: 'Projeto não encontrado' });
    }

    const nextConfig = { ...(project.methodologyConfig || {}) };
    if (wipLimits !== undefined && typeof wipLimits === 'object') {
      nextConfig.wipLimits = wipLimits;
    }
    if (sprintDurationDays !== undefined) {
      const days = parseInt(sprintDurationDays, 10);
      if (days >= 1 && days <= 60) nextConfig.sprintDurationDays = days;
    }

    const updates = { methodologyConfig: nextConfig };
    if (objectives !== undefined) updates.objectives = objectives;
    if (scope !== undefined) updates.scope = scope;

    if (freezeBaseline) {
      updates.baselineStartDate = project.startDate || new Date().toISOString().split('T')[0];
      updates.baselineEndDate = project.endDate || updates.baselineStartDate;
    }

    await project.update(updates);

    res.json({
      success: true,
      message: freezeBaseline
        ? 'Linha de base (Baseline) congelada com sucesso!'
        : 'Configurações da metodologia atualizadas com sucesso!',
      project: {
        id: project.id,
        methodology: project.methodology,
        methodologyConfig: project.methodologyConfig,
        baselineStartDate: project.baselineStartDate,
        baselineEndDate: project.baselineEndDate,
        objectives: project.objectives,
        scope: project.scope
      }
    });
  } catch (error) {
    logger.error('Erro ao atualizar methodology-config:', error);
    next(error);
  }
};

// ==================== SPRINTS CRUD (SCRUM / AGILE / HYBRID) ====================

export const getSprints = async (req, res, next) => {
  try {
    await ensureProjectMethodologySchema();
    const { id } = req.params;
    const organizationId = req.user.organizationId;

    const project = await Project.findOne({ where: { id, organizationId }, attributes: ['id'] });
    if (!project) return res.status(404).json({ success: false, error: 'Projeto não encontrado' });

    const sprints = await ProjectSprint.findAll({
      where: { projectId: id },
      order: [['orderIndex', 'ASC'], ['createdAt', 'ASC']]
    });

    res.json({ success: true, sprints });
  } catch (error) {
    next(error);
  }
};

export const createSprint = async (req, res, next) => {
  try {
    await ensureProjectMethodologySchema();
    const { id } = req.params;
    const organizationId = req.user.organizationId;
    const { name, goal, startDate, endDate, capacityPoints } = req.body || {};

    const project = await Project.findOne({ where: { id, organizationId } });
    if (!project) return res.status(404).json({ success: false, error: 'Projeto não encontrado' });

    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, error: 'Nome da sprint é obrigatório' });
    }

    const maxOrder = (await ProjectSprint.max('orderIndex', { where: { projectId: id } })) || 0;
    const defaultDays = Number(project.methodologyConfig?.sprintDurationDays) || 14;
    const resolvedStart = startDate || new Date().toISOString().split('T')[0];
    const resolvedEnd = endDate || new Date(new Date(resolvedStart).getTime() + (defaultDays - 1) * 86400000).toISOString().split('T')[0];

    const sprint = await ProjectSprint.create({
      projectId: id,
      name: String(name).trim(),
      goal: goal || null,
      startDate: resolvedStart,
      endDate: resolvedEnd,
      capacityPoints: capacityPoints ? parseInt(capacityPoints, 10) : null,
      status: 'planned',
      orderIndex: maxOrder + 1
    });

    res.status(201).json({ success: true, message: 'Sprint criada com sucesso', sprint });
  } catch (error) {
    next(error);
  }
};

export const updateSprint = async (req, res, next) => {
  try {
    await ensureProjectMethodologySchema();
    const { id, sprintId } = req.params;
    const organizationId = req.user.organizationId;
    const { name, goal, startDate, endDate, capacityPoints, retrospectiveNotes } = req.body || {};

    const project = await Project.findOne({ where: { id, organizationId }, attributes: ['id'] });
    if (!project) return res.status(404).json({ success: false, error: 'Projeto não encontrado' });

    const sprint = await ProjectSprint.findOne({ where: { id: sprintId, projectId: id } });
    if (!sprint) return res.status(404).json({ success: false, error: 'Sprint não encontrada' });

    await sprint.update({
      ...(name !== undefined && { name: String(name).trim() }),
      ...(goal !== undefined && { goal }),
      ...(startDate !== undefined && { startDate }),
      ...(endDate !== undefined && { endDate }),
      ...(capacityPoints !== undefined && { capacityPoints: capacityPoints === '' ? null : parseInt(capacityPoints, 10) }),
      ...(retrospectiveNotes !== undefined && { retrospectiveNotes })
    });

    res.json({ success: true, message: 'Sprint atualizada', sprint });
  } catch (error) {
    next(error);
  }
};

export const startSprint = async (req, res, next) => {
  try {
    await ensureProjectMethodologySchema();
    const { id, sprintId } = req.params;
    const organizationId = req.user.organizationId;

    const project = await Project.findOne({ where: { id, organizationId }, attributes: ['id'] });
    if (!project) return res.status(404).json({ success: false, error: 'Projeto não encontrado' });

    const sprint = await ProjectSprint.findOne({ where: { id: sprintId, projectId: id } });
    if (!sprint) return res.status(404).json({ success: false, error: 'Sprint não encontrada' });

    // Garantir apenas 1 sprint ativa por vez
    const existingActive = await ProjectSprint.findOne({
      where: { projectId: id, status: 'active', id: { [Op.ne]: sprintId } }
    });
    if (existingActive) {
      return res.status(400).json({
        success: false,
        error: `A sprint "${existingActive.name}" já está ativa. Conclua-a antes de iniciar outra.`
      });
    }

    await sprint.update({
      status: 'active',
      startDate: sprint.startDate || new Date().toISOString().split('T')[0]
    });

    res.json({ success: true, message: `Sprint "${sprint.name}" iniciada!`, sprint });
  } catch (error) {
    next(error);
  }
};

export const completeSprint = async (req, res, next) => {
  try {
    await ensureProjectMethodologySchema();
    const { id, sprintId } = req.params;
    const { carryOverToSprintId = null, retrospectiveNotes } = req.body || {};
    const organizationId = req.user.organizationId;

    const project = await Project.findOne({ where: { id, organizationId }, attributes: ['id'] });
    if (!project) return res.status(404).json({ success: false, error: 'Projeto não encontrado' });

    const sprint = await ProjectSprint.findOne({ where: { id: sprintId, projectId: id } });
    if (!sprint) return res.status(404).json({ success: false, error: 'Sprint não encontrada' });

    const sprintTasks = await ProjectTask.findAll({ where: { projectId: id, sprintId } });
    const completedPoints = sprintTasks
      .filter(t => t.status === 'done')
      .reduce((sum, t) => sum + (Number(t.storyPoints) || 1), 0);

    const unfinishedIds = sprintTasks.filter(t => t.status !== 'done').map(t => t.id);

    // Carry-over de tarefas inacabadas para a próxima sprint ou de volta ao Backlog (null)
    if (unfinishedIds.length > 0) {
      let targetSprintId = null;
      if (carryOverToSprintId) {
        const target = await ProjectSprint.findOne({ where: { id: carryOverToSprintId, projectId: id } });
        if (target) targetSprintId = target.id;
      }
      await ProjectTask.update(
        { sprintId: targetSprintId },
        { where: { id: { [Op.in]: unfinishedIds } }, hooks: false }
      );
    }

    await sprint.update({
      status: 'completed',
      velocityPoints: completedPoints,
      endDate: new Date().toISOString().split('T')[0],
      ...(retrospectiveNotes !== undefined && { retrospectiveNotes })
    });

    res.json({
      success: true,
      message: `Sprint "${sprint.name}" concluída! Velocity: ${completedPoints} pts (${unfinishedIds.length} item(ns) movido(s)).`,
      sprint,
      completedPoints,
      carriedOverCount: unfinishedIds.length
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/projects/:id/tasks/:taskId/methodology
 * Atualiza atributos de metodologia numa tarefa: sprintId, storyPoints, taskType, isMilestone, isBlocked, blockedReason.
 */
export const updateTaskMethodologyFields = async (req, res, next) => {
  try {
    await ensureProjectMethodologySchema();
    const { id, taskId } = req.params;
    const organizationId = req.user.organizationId;
    const {
      sprintId,
      storyPoints,
      taskType,
      isMilestone,
      isBlocked,
      blockedReason
    } = req.body || {};

    const project = await Project.findOne({ where: { id, organizationId }, attributes: ['id'] });
    if (!project) return res.status(404).json({ success: false, error: 'Projeto não encontrado' });

    const task = await ProjectTask.findOne({ where: { id: taskId, projectId: id } });
    if (!task) return res.status(404).json({ success: false, error: 'Tarefa não encontrada' });

    const updates = {};
    if (sprintId !== undefined) {
      if (sprintId === null || sprintId === '') {
        updates.sprintId = null;
      } else {
        const sp = await ProjectSprint.findOne({ where: { id: sprintId, projectId: id }, attributes: ['id'] });
        if (!sp) return res.status(404).json({ success: false, error: 'Sprint não encontrada' });
        updates.sprintId = sp.id;
      }
    }
    if (storyPoints !== undefined) {
      updates.storyPoints = storyPoints === null || storyPoints === '' ? null : Math.max(0, parseInt(storyPoints, 10));
    }
    if (taskType !== undefined) {
      if (!VALID_TASK_TYPES.includes(taskType)) {
        return res.status(400).json({ success: false, error: `Tipo de tarefa inválido: ${taskType}` });
      }
      updates.taskType = taskType;
      if (taskType === 'milestone') updates.isMilestone = true;
    }
    if (isMilestone !== undefined) {
      updates.isMilestone = Boolean(isMilestone);
      if (updates.isMilestone && !updates.taskType) updates.taskType = 'milestone';
    }
    if (isBlocked !== undefined) {
      updates.isBlocked = Boolean(isBlocked);
      if (!updates.isBlocked) updates.blockedReason = null;
    }
    if (blockedReason !== undefined) {
      updates.blockedReason = blockedReason;
    }

    await task.update(updates);

    res.json({
      success: true,
      message: 'Atributos da tarefa atualizados',
      task
    });
  } catch (error) {
    next(error);
  }
};
