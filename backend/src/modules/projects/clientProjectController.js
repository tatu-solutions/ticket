import { Op } from 'sequelize';
import {
  Project,
  ProjectPhase,
  ProjectTask,
  ProjectTicket,
  ProjectRaidItem
} from './index.js';
import { Ticket } from '../models/index.js';
import {
  ensureProjectGovernanceSchema,
  buildProjectCalendarEvents,
  generateIcsCalendar
} from './projectGovernanceService.js';
import { ensureProjectMethodologySchema } from './projectMethodologyService.js';
import logger from '../../config/logger.js';

const ensureSchemas = async () => {
  await ensureProjectMethodologySchema();
  await ensureProjectGovernanceSchema();
};

/**
 * Garante que apenas utilizadores autenticados de um cliente (com clientId + organizationId)
 * possam consultar a vista read-only de "Meus Projetos".
 */
export const assertClientProjectScope = (user) => {
  if (!user || !user.organizationId || !user.clientId) {
    return null;
  }
  return {
    organizationId: user.organizationId,
    clientId: user.clientId
  };
};

/**
 * Sanitiza um projeto para exposição read-only ao cliente final.
 * Nunca expõe orçamento interno, custo/hora, notas privadas ou metadados sensíveis.
 */
export const sanitizeProjectForClient = (project, extra = {}) => {
  const raw = typeof project?.toJSON === 'function' ? project.toJSON() : (project || {});
  return {
    id: raw.id,
    code: raw.code,
    name: raw.name,
    description: raw.description || null,
    methodology: raw.methodology,
    status: raw.status,
    progress: Number(raw.progress) || 0,
    startDate: raw.startDate || null,
    endDate: raw.endDate || null,
    objectives: raw.objectives || null,
    scope: raw.scope || null,
    createdAt: raw.createdAt || null,
    updatedAt: raw.updatedAt || null,
    ...extra
  };
};

// GET /api/client/projects — Lista read-only dos projetos associados ao clientId do utilizador
export const getClientProjects = async (req, res, next) => {
  try {
    await ensureSchemas();
    const scope = assertClientProjectScope(req.user);
    if (!scope) {
      return res.status(403).json({
        success: false,
        error: 'Acesso restrito a utilizadores de empresas clientes'
      });
    }

    const { status, search } = req.query;
    const where = {
      organizationId: scope.organizationId,
      clientId: scope.clientId,
      archivedAt: null
    };
    if (status) where.status = status;
    if (search) {
      where[Op.or] = [
        { name: { [Op.iLike]: `%${search}%` } },
        { code: { [Op.iLike]: `%${search}%` } }
      ];
    }

    const projects = await Project.findAll({
      where,
      order: [['updatedAt', 'DESC']]
    });

    const projectIds = projects.map((p) => p.id);
    const [phases, tasks] = projectIds.length > 0
      ? await Promise.all([
          ProjectPhase.findAll({
            where: { projectId: { [Op.in]: projectIds } },
            attributes: ['id', 'projectId', 'status']
          }),
          ProjectTask.findAll({
            where: { projectId: { [Op.in]: projectIds } },
            attributes: ['id', 'projectId', 'status', 'isMilestone', 'taskType', 'dueDate']
          })
        ])
      : [[], []];

    const sanitized = projects.map((project) => {
      const pPhases = phases.filter((ph) => ph.projectId === project.id);
      const pTasks = tasks.filter((t) => t.projectId === project.id);
      const milestones = pTasks.filter((t) => t.isMilestone || t.taskType === 'milestone');

      return sanitizeProjectForClient(project, {
        summary: {
          totalPhases: pPhases.length,
          completedPhases: pPhases.filter((ph) => ph.status === 'completed').length,
          totalTasks: pTasks.length,
          completedTasks: pTasks.filter((t) => t.status === 'done').length,
          totalMilestones: milestones.length,
          completedMilestones: milestones.filter((m) => m.status === 'done').length
        }
      });
    });

    res.json({
      success: true,
      projects: sanitized,
      total: sanitized.length
    });
  } catch (error) {
    logger.error('Error listing client projects:', error);
    next(error);
  }
};

// GET /api/client/projects/:id — Detalhe read-only de um projeto pertencente ao cliente
export const getClientProjectDetail = async (req, res, next) => {
  try {
    await ensureSchemas();
    const scope = assertClientProjectScope(req.user);
    if (!scope) {
      return res.status(403).json({
        success: false,
        error: 'Acesso restrito a utilizadores de empresas clientes'
      });
    }

    const { id } = req.params;
    const project = await Project.findOne({
      where: {
        id,
        organizationId: scope.organizationId,
        clientId: scope.clientId,
        archivedAt: null
      }
    });

    if (!project) {
      return res.status(404).json({
        success: false,
        error: 'Projeto não encontrado'
      });
    }

    const [phases, tasks, raidItems, projectTickets] = await Promise.all([
      ProjectPhase.findAll({
        where: { projectId: id },
        attributes: ['id', 'name', 'description', 'startDate', 'endDate', 'status', 'progress', 'orderIndex'],
        order: [['orderIndex', 'ASC']]
      }),
      ProjectTask.findAll({
        where: { projectId: id },
        attributes: [
          'id', 'phaseId', 'title', 'status', 'priority',
          'startDate', 'dueDate', 'progress', 'isMilestone', 'taskType', 'completedAt'
        ],
        order: [['dueDate', 'ASC'], ['orderIndex', 'ASC']]
      }),
      ProjectRaidItem.findAll({
        where: {
          projectId: id,
          organizationId: scope.organizationId,
          clientVisible: true
        },
        attributes: ['id', 'type', 'title', 'description', 'status', 'probability', 'impact', 'score', 'dueDate', 'mitigationPlan'],
        order: [['score', 'DESC'], ['createdAt', 'DESC']]
      }),
      ProjectTicket.findAll({
        where: { projectId: id },
        include: [
          {
            model: Ticket,
            as: 'ticket',
            where: {
              organizationId: scope.organizationId,
              clientId: scope.clientId
            },
            attributes: ['id', 'ticketNumber', 'subject', 'status', 'priority', 'createdAt', 'updatedAt'],
            required: true
          }
        ]
      })
    ]);

    const milestones = tasks.filter((t) => t.isMilestone || t.taskType === 'milestone');
    const taskStats = {
      total: tasks.length,
      todo: tasks.filter((t) => t.status === 'todo').length,
      inProgress: tasks.filter((t) => t.status === 'in_progress').length,
      inReview: tasks.filter((t) => t.status === 'in_review').length,
      done: tasks.filter((t) => t.status === 'done').length
    };

    const phasesWithCounts = phases.map((ph) => {
      const phTasks = tasks.filter((t) => t.phaseId === ph.id);
      return {
        ...ph.toJSON(),
        taskCount: phTasks.length,
        completedTaskCount: phTasks.filter((t) => t.status === 'done').length
      };
    });

    res.json({
      success: true,
      project: sanitizeProjectForClient(project),
      phases: phasesWithCounts,
      milestones,
      taskStats,
      raidHighlights: raidItems,
      linkedTickets: projectTickets.map((pt) => pt.ticket).filter(Boolean)
    });
  } catch (error) {
    logger.error('Error getting client project detail:', error);
    next(error);
  }
};

// GET /api/client/projects/:id/calendar.ics — Export .ics read-only para o cliente (fases + marcos)
export const exportClientProjectCalendarIcs = async (req, res, next) => {
  try {
    await ensureSchemas();
    const scope = assertClientProjectScope(req.user);
    if (!scope) {
      return res.status(403).json({
        success: false,
        error: 'Acesso restrito a utilizadores de empresas clientes'
      });
    }

    const { id } = req.params;
    const project = await Project.findOne({
      where: {
        id,
        organizationId: scope.organizationId,
        clientId: scope.clientId,
        archivedAt: null
      }
    });

    if (!project) {
      return res.status(404).json({ success: false, error: 'Projeto não encontrado' });
    }

    const [phases, milestones] = await Promise.all([
      ProjectPhase.findAll({
        where: { projectId: id },
        order: [['orderIndex', 'ASC']]
      }),
      ProjectTask.findAll({
        where: {
          projectId: id,
          [Op.or]: [{ isMilestone: true }, { taskType: 'milestone' }]
        }
      })
    ]);

    const events = buildProjectCalendarEvents({
      project,
      phases,
      tasks: milestones,
      sprints: [],
      raidItems: []
    });

    const icsContent = generateIcsCalendar({
      calendarName: `${project.code} - ${project.name}`,
      events
    });

    const safeFileName = `${String(project.code || 'projeto').replace(/[^a-zA-Z0-9_-]/g, '_')}.ics`;
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
    res.send(icsContent);
  } catch (error) {
    logger.error('Error exporting client project ICS:', error);
    next(error);
  }
};

export default {
  assertClientProjectScope,
  sanitizeProjectForClient,
  getClientProjects,
  getClientProjectDetail,
  exportClientProjectCalendarIcs
};
