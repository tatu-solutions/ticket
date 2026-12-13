import { Op } from 'sequelize';
import {
  Project,
  ProjectPhase,
  ProjectTask,
  ProjectSprint,
  ProjectTicket,
  ProjectRaidItem,
  ProjectExpense
} from './index.js';
import { VALID_RAID_TYPES, VALID_RAID_STATUSES } from './projectRaidModel.js';
import { VALID_EXPENSE_CATEGORIES, VALID_EXPENSE_STATUSES } from './projectExpenseModel.js';
import { OrganizationUser, TimeTracking } from '../models/index.js';
import {
  ensureProjectGovernanceSchema,
  calculateRaidSummary,
  calculateProjectEvm,
  buildProjectCalendarEvents,
  generateIcsCalendar,
  calculateResourceWorkload
} from './projectGovernanceService.js';
import { ensureProjectMethodologySchema } from './projectMethodologyService.js';
import logger from '../../config/logger.js';

const ensureSchemas = async () => {
  await ensureProjectMethodologySchema();
  await ensureProjectGovernanceSchema();
};

const findScopedProject = async (projectId, organizationId) => {
  return Project.findOne({
    where: { id: projectId, organizationId }
  });
};

// ==================== RAID LOG ====================

export const getRaidItems = async (req, res, next) => {
  try {
    await ensureSchemas();
    const { id } = req.params;
    const { type, status } = req.query;
    const organizationId = req.user.organizationId;

    const project = await findScopedProject(id, organizationId);
    if (!project) {
      return res.status(404).json({ success: false, error: 'Projeto não encontrado' });
    }

    const where = { projectId: id, organizationId };
    if (type && VALID_RAID_TYPES.includes(type)) where.type = type;
    if (status && VALID_RAID_STATUSES.includes(status)) where.status = status;

    const allItems = await ProjectRaidItem.findAll({
      where: { projectId: id, organizationId },
      include: [
        { model: OrganizationUser, as: 'owner', attributes: ['id', 'name', 'email', 'avatar'], required: false }
      ],
      order: [['score', 'DESC'], ['createdAt', 'DESC']]
    });

    const filteredItems = allItems.filter((item) => {
      if (where.type && item.type !== where.type) return false;
      if (where.status && item.status !== where.status) return false;
      return true;
    });

    const summary = calculateRaidSummary(allItems);

    res.json({
      success: true,
      items: filteredItems,
      summary
    });
  } catch (error) {
    logger.error('Error getting project RAID items:', error);
    next(error);
  }
};

export const createRaidItem = async (req, res, next) => {
  try {
    await ensureSchemas();
    const { id } = req.params;
    const organizationId = req.user.organizationId;

    const project = await findScopedProject(id, organizationId);
    if (!project) {
      return res.status(404).json({ success: false, error: 'Projeto não encontrado' });
    }

    const {
      type = 'risk',
      title,
      description,
      probability = 3,
      impact = 3,
      status = 'open',
      mitigationPlan,
      contingencyPlan,
      ownerId,
      dueDate,
      clientVisible = false
    } = req.body || {};

    if (!title || !String(title).trim()) {
      return res.status(400).json({ success: false, error: 'Título é obrigatório' });
    }
    if (!VALID_RAID_TYPES.includes(type)) {
      return res.status(400).json({ success: false, error: 'Tipo RAID inválido' });
    }
    if (!VALID_RAID_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, error: 'Estado RAID inválido' });
    }

    const item = await ProjectRaidItem.create({
      organizationId,
      projectId: id,
      type,
      title: String(title).trim(),
      description: description || null,
      probability: parseInt(probability, 10) || 3,
      impact: parseInt(impact, 10) || 3,
      status,
      mitigationPlan: mitigationPlan || null,
      contingencyPlan: contingencyPlan || null,
      ownerId: ownerId || null,
      dueDate: dueDate || null,
      clientVisible: Boolean(clientVisible),
      createdBy: req.user.id
    });

    const reloaded = await ProjectRaidItem.findByPk(item.id, {
      include: [
        { model: OrganizationUser, as: 'owner', attributes: ['id', 'name', 'email', 'avatar'], required: false }
      ]
    });

    res.status(201).json({ success: true, item: reloaded || item });
  } catch (error) {
    logger.error('Error creating RAID item:', error);
    next(error);
  }
};

export const updateRaidItem = async (req, res, next) => {
  try {
    await ensureSchemas();
    const { id, raidId } = req.params;
    const organizationId = req.user.organizationId;

    const item = await ProjectRaidItem.findOne({
      where: { id: raidId, projectId: id, organizationId }
    });
    if (!item) {
      return res.status(404).json({ success: false, error: 'Item RAID não encontrado' });
    }

    const updates = {};
    const body = req.body || {};
    if (body.type !== undefined) {
      if (!VALID_RAID_TYPES.includes(body.type)) {
        return res.status(400).json({ success: false, error: 'Tipo RAID inválido' });
      }
      updates.type = body.type;
    }
    if (body.status !== undefined) {
      if (!VALID_RAID_STATUSES.includes(body.status)) {
        return res.status(400).json({ success: false, error: 'Estado RAID inválido' });
      }
      updates.status = body.status;
    }
    if (body.title !== undefined) updates.title = String(body.title).trim();
    if (body.description !== undefined) updates.description = body.description || null;
    if (body.probability !== undefined) updates.probability = parseInt(body.probability, 10) || 3;
    if (body.impact !== undefined) updates.impact = parseInt(body.impact, 10) || 3;
    if (body.mitigationPlan !== undefined) updates.mitigationPlan = body.mitigationPlan || null;
    if (body.contingencyPlan !== undefined) updates.contingencyPlan = body.contingencyPlan || null;
    if (body.ownerId !== undefined) updates.ownerId = body.ownerId || null;
    if (body.dueDate !== undefined) updates.dueDate = body.dueDate || null;
    if (body.clientVisible !== undefined) updates.clientVisible = Boolean(body.clientVisible);

    await item.update(updates);

    const reloaded = await ProjectRaidItem.findByPk(item.id, {
      include: [
        { model: OrganizationUser, as: 'owner', attributes: ['id', 'name', 'email', 'avatar'], required: false }
      ]
    });

    res.json({ success: true, item: reloaded || item });
  } catch (error) {
    logger.error('Error updating RAID item:', error);
    next(error);
  }
};

export const deleteRaidItem = async (req, res, next) => {
  try {
    await ensureSchemas();
    const { id, raidId } = req.params;
    const organizationId = req.user.organizationId;

    const item = await ProjectRaidItem.findOne({
      where: { id: raidId, projectId: id, organizationId }
    });
    if (!item) {
      return res.status(404).json({ success: false, error: 'Item RAID não encontrado' });
    }

    await item.destroy();
    res.json({ success: true, message: 'Item RAID removido com sucesso' });
  } catch (error) {
    logger.error('Error deleting RAID item:', error);
    next(error);
  }
};

// ==================== BUDGET & EVM ====================

export const getProjectBudgetEvm = async (req, res, next) => {
  try {
    await ensureSchemas();
    const { id } = req.params;
    const organizationId = req.user.organizationId;

    const project = await findScopedProject(id, organizationId);
    if (!project) {
      return res.status(404).json({ success: false, error: 'Projeto não encontrado' });
    }

    const [tasks, expenses, linkedTickets] = await Promise.all([
      ProjectTask.findAll({
        where: { projectId: id },
        attributes: ['id', 'title', 'status', 'estimatedHours', 'actualHours']
      }),
      ProjectExpense.findAll({
        where: { projectId: id, organizationId },
        order: [['expenseDate', 'DESC'], ['createdAt', 'DESC']]
      }),
      ProjectTicket.findAll({
        where: { projectId: id },
        attributes: ['ticketId']
      })
    ]);

    let ticketTrackedHours = 0;
    const ticketIds = linkedTickets.map((lt) => lt.ticketId).filter(Boolean);
    if (ticketIds.length > 0 && TimeTracking) {
      try {
        const trackedRows = await TimeTracking.findAll({
          where: {
            organizationId,
            ticketId: { [Op.in]: ticketIds }
          },
          attributes: ['totalSeconds']
        });
        const totalSec = trackedRows.reduce((acc, r) => acc + (Number(r.totalSeconds) || 0), 0);
        ticketTrackedHours = totalSec / 3600;
      } catch (err) {
        logger.warn('Não foi possível somar horas de TimeTracking para EVM:', err.message);
      }
    }

    const evm = calculateProjectEvm({
      project,
      tasks,
      expenses,
      ticketTrackedHours
    });

    res.json({
      success: true,
      budget: {
        budgetPlanned: Number(project.budgetPlanned) || 0,
        budgetCurrency: project.budgetCurrency || 'AOA',
        hourlyRate: Number(project.hourlyRate) || 0
      },
      evm,
      expenses
    });
  } catch (error) {
    logger.error('Error getting project budget/EVM:', error);
    next(error);
  }
};

export const updateProjectBudget = async (req, res, next) => {
  try {
    await ensureSchemas();
    const { id } = req.params;
    const organizationId = req.user.organizationId;

    const project = await findScopedProject(id, organizationId);
    if (!project) {
      return res.status(404).json({ success: false, error: 'Projeto não encontrado' });
    }

    const { budgetPlanned, budgetCurrency, hourlyRate } = req.body || {};
    const updates = {};

    if (budgetPlanned !== undefined) {
      const val = Number(budgetPlanned);
      if (!Number.isFinite(val) || val < 0) {
        return res.status(400).json({ success: false, error: 'Orçamento planeado inválido' });
      }
      updates.budgetPlanned = val;
    }

    if (hourlyRate !== undefined) {
      const val = Number(hourlyRate);
      if (!Number.isFinite(val) || val < 0) {
        return res.status(400).json({ success: false, error: 'Custo/hora inválido' });
      }
      updates.hourlyRate = val;
    }

    if (budgetCurrency !== undefined) {
      const cur = String(budgetCurrency || 'AOA').trim().toUpperCase().slice(0, 10);
      updates.budgetCurrency = cur || 'AOA';
    }

    await project.update(updates, { hooks: false });

    res.json({
      success: true,
      budget: {
        budgetPlanned: Number(project.budgetPlanned) || 0,
        budgetCurrency: project.budgetCurrency || 'AOA',
        hourlyRate: Number(project.hourlyRate) || 0
      }
    });
  } catch (error) {
    logger.error('Error updating project budget:', error);
    next(error);
  }
};

export const createProjectExpense = async (req, res, next) => {
  try {
    await ensureSchemas();
    const { id } = req.params;
    const organizationId = req.user.organizationId;

    const project = await findScopedProject(id, organizationId);
    if (!project) {
      return res.status(404).json({ success: false, error: 'Projeto não encontrado' });
    }

    const {
      category = 'other',
      description,
      amount,
      expenseDate,
      status = 'paid',
      notes
    } = req.body || {};

    if (!description || !String(description).trim()) {
      return res.status(400).json({ success: false, error: 'Descrição da despesa é obrigatória' });
    }
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      return res.status(400).json({ success: false, error: 'Valor da despesa inválido' });
    }
    if (!VALID_EXPENSE_CATEGORIES.includes(category)) {
      return res.status(400).json({ success: false, error: 'Categoria de despesa inválida' });
    }
    if (!VALID_EXPENSE_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, error: 'Estado da despesa inválido' });
    }

    const expense = await ProjectExpense.create({
      organizationId,
      projectId: id,
      category,
      description: String(description).trim(),
      amount: parsedAmount,
      expenseDate: expenseDate || new Date().toISOString().slice(0, 10),
      status,
      notes: notes || null,
      createdBy: req.user.id
    });

    res.status(201).json({ success: true, expense });
  } catch (error) {
    logger.error('Error creating project expense:', error);
    next(error);
  }
};

export const updateProjectExpense = async (req, res, next) => {
  try {
    await ensureSchemas();
    const { id, expenseId } = req.params;
    const organizationId = req.user.organizationId;

    const expense = await ProjectExpense.findOne({
      where: { id: expenseId, projectId: id, organizationId }
    });
    if (!expense) {
      return res.status(404).json({ success: false, error: 'Despesa não encontrada' });
    }

    const body = req.body || {};
    const updates = {};
    if (body.category !== undefined) {
      if (!VALID_EXPENSE_CATEGORIES.includes(body.category)) {
        return res.status(400).json({ success: false, error: 'Categoria de despesa inválida' });
      }
      updates.category = body.category;
    }
    if (body.status !== undefined) {
      if (!VALID_EXPENSE_STATUSES.includes(body.status)) {
        return res.status(400).json({ success: false, error: 'Estado da despesa inválido' });
      }
      updates.status = body.status;
    }
    if (body.description !== undefined) updates.description = String(body.description).trim();
    if (body.amount !== undefined) {
      const parsed = Number(body.amount);
      if (!Number.isFinite(parsed) || parsed < 0) {
        return res.status(400).json({ success: false, error: 'Valor da despesa inválido' });
      }
      updates.amount = parsed;
    }
    if (body.expenseDate !== undefined) updates.expenseDate = body.expenseDate || null;
    if (body.notes !== undefined) updates.notes = body.notes || null;

    await expense.update(updates);
    res.json({ success: true, expense });
  } catch (error) {
    logger.error('Error updating project expense:', error);
    next(error);
  }
};

export const deleteProjectExpense = async (req, res, next) => {
  try {
    await ensureSchemas();
    const { id, expenseId } = req.params;
    const organizationId = req.user.organizationId;

    const expense = await ProjectExpense.findOne({
      where: { id: expenseId, projectId: id, organizationId }
    });
    if (!expense) {
      return res.status(404).json({ success: false, error: 'Despesa não encontrada' });
    }

    await expense.destroy();
    res.json({ success: true, message: 'Despesa removida com sucesso' });
  } catch (error) {
    logger.error('Error deleting project expense:', error);
    next(error);
  }
};

// ==================== CALENDAR & ICS EXPORT ====================

const fetchCalendarContext = async (projectId, organizationId) => {
  const [phases, tasks, sprints, raidItems] = await Promise.all([
    ProjectPhase.findAll({
      where: { projectId },
      order: [['orderIndex', 'ASC']]
    }),
    ProjectTask.findAll({
      where: { projectId },
      include: [
        { model: OrganizationUser, as: 'assignee', attributes: ['id', 'name'], required: false }
      ],
      order: [['dueDate', 'ASC']]
    }),
    ProjectSprint.findAll({
      where: { projectId },
      order: [['orderIndex', 'ASC']]
    }),
    ProjectRaidItem.findAll({
      where: { projectId, organizationId }
    })
  ]);

  return { phases, tasks, sprints, raidItems };
};

export const getProjectCalendar = async (req, res, next) => {
  try {
    await ensureSchemas();
    const { id } = req.params;
    const organizationId = req.user.organizationId;

    const project = await findScopedProject(id, organizationId);
    if (!project) {
      return res.status(404).json({ success: false, error: 'Projeto não encontrado' });
    }

    const ctx = await fetchCalendarContext(id, organizationId);
    const events = buildProjectCalendarEvents({ project, ...ctx });

    res.json({
      success: true,
      project: {
        id: project.id,
        code: project.code,
        name: project.name,
        startDate: project.startDate,
        endDate: project.endDate
      },
      events
    });
  } catch (error) {
    logger.error('Error getting project calendar:', error);
    next(error);
  }
};

export const exportProjectCalendarIcs = async (req, res, next) => {
  try {
    await ensureSchemas();
    const { id } = req.params;
    const organizationId = req.user.organizationId;

    const project = await findScopedProject(id, organizationId);
    if (!project) {
      return res.status(404).json({ success: false, error: 'Projeto não encontrado' });
    }

    const ctx = await fetchCalendarContext(id, organizationId);
    const events = buildProjectCalendarEvents({ project, ...ctx });
    const icsContent = generateIcsCalendar({
      calendarName: `${project.code} - ${project.name}`,
      events
    });

    const safeFileName = `${String(project.code || 'projeto').replace(/[^a-zA-Z0-9_-]/g, '_')}.ics`;
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
    res.send(icsContent);
  } catch (error) {
    logger.error('Error exporting project ICS:', error);
    next(error);
  }
};

// ==================== WORKLOAD (PROJECT & PORTFOLIO) ====================

export const getProjectWorkload = async (req, res, next) => {
  try {
    await ensureSchemas();
    const { id } = req.params;
    const organizationId = req.user.organizationId;
    const weeklyCapacityHours = parseInt(req.query.weeklyCapacityHours, 10) || 40;

    const project = await findScopedProject(id, organizationId);
    if (!project) {
      return res.status(404).json({ success: false, error: 'Projeto não encontrado' });
    }

    const tasks = await ProjectTask.findAll({
      where: { projectId: id },
      include: [
        { model: OrganizationUser, as: 'assignee', attributes: ['id', 'name', 'email', 'avatar'], required: false }
      ]
    });

    const enrichedTasks = tasks.map((t) => ({
      ...t.toJSON(),
      projectCode: project.code
    }));

    const workload = calculateResourceWorkload({
      tasks: enrichedTasks,
      weeklyCapacityHours
    });

    res.json({
      success: true,
      scope: 'project',
      project: { id: project.id, code: project.code, name: project.name },
      workload
    });
  } catch (error) {
    logger.error('Error getting project workload:', error);
    next(error);
  }
};

export const getPortfolioWorkload = async (req, res, next) => {
  try {
    await ensureSchemas();
    const organizationId = req.user.organizationId;
    const weeklyCapacityHours = parseInt(req.query.weeklyCapacityHours, 10) || 40;

    const activeProjects = await Project.findAll({
      where: {
        organizationId,
        archivedAt: null,
        status: { [Op.in]: ['planning', 'in_progress', 'on_hold'] }
      },
      attributes: ['id', 'code', 'name', 'status']
    });

    const projectIds = activeProjects.map((p) => p.id);
    if (projectIds.length === 0) {
      return res.json({
        success: true,
        scope: 'portfolio',
        activeProjectsCount: 0,
        workload: calculateResourceWorkload({ tasks: [], weeklyCapacityHours })
      });
    }

    const projectMap = new Map(activeProjects.map((p) => [p.id, p]));

    const tasks = await ProjectTask.findAll({
      where: { projectId: { [Op.in]: projectIds } },
      include: [
        { model: OrganizationUser, as: 'assignee', attributes: ['id', 'name', 'email', 'avatar'], required: false }
      ]
    });

    const enrichedTasks = tasks.map((t) => {
      const proj = projectMap.get(t.projectId);
      return {
        ...t.toJSON(),
        projectCode: proj?.code || null
      };
    });

    const workload = calculateResourceWorkload({
      tasks: enrichedTasks,
      weeklyCapacityHours
    });

    res.json({
      success: true,
      scope: 'portfolio',
      activeProjectsCount: activeProjects.length,
      workload
    });
  } catch (error) {
    logger.error('Error getting portfolio workload:', error);
    next(error);
  }
};

export default {
  getRaidItems,
  createRaidItem,
  updateRaidItem,
  deleteRaidItem,
  getProjectBudgetEvm,
  updateProjectBudget,
  createProjectExpense,
  updateProjectExpense,
  deleteProjectExpense,
  getProjectCalendar,
  exportProjectCalendarIcs,
  getProjectWorkload,
  getPortfolioWorkload
};
