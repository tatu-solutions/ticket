import { Op } from 'sequelize';
import {
  Ticket,
  Organization,
  OrganizationUser,
  Tag,
  TicketTag,
  ItilProblem,
  ItilProblemTicket,
  ScheduledReport
} from '../models/index.js';
import { VALID_PROBLEM_STATUSES, VALID_PROBLEM_PRIORITIES } from './problemModel.js';
import { VALID_SCHEDULED_REPORT_TYPES, VALID_SCHEDULED_FREQUENCIES } from './scheduledReportModel.js';
import {
  ensureItsmEnterpriseSchema,
  computeNextProblemNumber,
  normalizeBusinessHoursConfig,
  computeNextScheduledRun
} from './itsmEnterpriseService.js';
import { dispatchScheduledReport } from '../../jobs/scheduledReportsJob.js';
import TimeEntry from '../tickets/timeEntryModel.js';
import ticketVisibilityService from '../../services/ticketVisibilityService.js';
import { logTicketChange } from '../tickets/ticketHistoryHelper.js';
import { applySlaPauseTransition, normalizePriorityKey } from '../../utils/slaPauseHelper.js';
import { emitToOrganization } from '../../socket/index.js';
import logger from '../../config/logger.js';

const VALID_BULK_STATUSES = [
  'novo',
  'aguardando_aprovacao',
  'em_progresso',
  'aguardando_cliente',
  'resolvido',
  'fechado'
];

// ==================== 1. BULK TICKET ACTIONS ====================

export const bulkUpdateTickets = async (req, res, next) => {
  try {
    const organizationId = req.user.organizationId;
    const { ticketIds, action, value } = req.body || {};

    if (!Array.isArray(ticketIds) || ticketIds.length === 0) {
      return res.status(400).json({ success: false, error: 'Selecione pelo menos um ticket' });
    }
    if (ticketIds.length > 100) {
      return res.status(400).json({ success: false, error: 'Máximo de 100 tickets por ação em massa' });
    }

    const validActions = ['assign', 'status', 'priority', 'add_tag', 'close'];
    if (!validActions.includes(action)) {
      return res.status(400).json({ success: false, error: 'Ação em massa inválida' });
    }

    const tickets = await Ticket.findAll({
      where: {
        id: { [Op.in]: ticketIds },
        organizationId
      }
    });

    // Garantir visibilidade estrutural do utilizador autenticado sobre os tickets selecionados
    const visibleTickets = tickets.filter((t) => ticketVisibilityService.canViewTicket(req.user, t));

    if (visibleTickets.length === 0) {
      return res.status(404).json({ success: false, error: 'Nenhum ticket elegível encontrado na organização' });
    }

    const isPendingApproval = (t) =>
      t.status === 'aguardando_aprovacao' || (t.requiresApproval && t.approvalStatus === 'pending');
    const isTerminalTicket = (t) =>
      ['fechado', 'resolvido'].includes(t.status) ||
      t.approvalStatus === 'rejected' ||
      t.approvalStatus === 'cancelled' ||
      Boolean(t.metadata?.cancelledByClient);

    let updatedCount = 0;
    let skippedCount = 0;
    const updatedIds = [];

    if (action === 'assign') {
      if (value) {
        const assignee = await OrganizationUser.findOne({
          where: { id: value, organizationId, isActive: true },
          attributes: ['id']
        });
        if (!assignee) {
          return res.status(400).json({ success: false, error: 'Agente selecionado inválido para esta organização' });
        }
      }
      for (const t of visibleTickets) {
        if (isTerminalTicket(t)) {
          skippedCount += 1;
          continue;
        }
        const canAssign = value === req.user.id || ticketVisibilityService.canAssignTicket(req.user, t);
        if (!canAssign) {
          skippedCount += 1;
          continue;
        }
        const oldAssignee = t.assigneeId || null;
        await t.update({ assigneeId: value || null });
        await logTicketChange(t.id, req.user.id, {
          action: 'assigned',
          field: 'assigneeId',
          oldValue: oldAssignee,
          newValue: value || null,
          description: 'Atribuição atualizada em massa'
        });
        updatedIds.push(t.id);
        updatedCount += 1;
      }
    } else if (action === 'status' || action === 'close') {
      const targetStatus = action === 'close' ? 'fechado' : value;
      if (!VALID_BULK_STATUSES.includes(targetStatus)) {
        return res.status(400).json({ success: false, error: 'Status inválido' });
      }
      const now = new Date();
      for (const t of visibleTickets) {
        // Impedir bypass de aprovação formal ou alteração em tickets já cancelados/rejeitados
        if (isPendingApproval(t) || t.approvalStatus === 'rejected' || t.approvalStatus === 'cancelled' || t.metadata?.cancelledByClient) {
          skippedCount += 1;
          continue;
        }
        const oldStatus = t.status;
        if (oldStatus === targetStatus) {
          skippedCount += 1;
          continue;
        }
        const updatePayload = {
          status: targetStatus,
          metadata: applySlaPauseTransition(t.metadata, oldStatus, targetStatus, now)
        };
        if (targetStatus === 'resolvido' && !t.resolvedAt) updatePayload.resolvedAt = now;
        if (targetStatus === 'fechado' && !t.closedAt) updatePayload.closedAt = now;

        // Parar cronómetros ativos ao resolver/fechar em massa
        if (['resolvido', 'fechado'].includes(targetStatus)) {
          const activeTimers = await TimeEntry.findAll({ where: { ticketId: t.id, isActive: true } });
          for (const timer of activeTimers) {
            const elapsedSeconds = Math.floor((now - new Date(timer.startTime)) / 1000);
            const totalDuration = (timer.totalPausedTime || 0) > 0
              ? Math.max(0, elapsedSeconds - timer.totalPausedTime)
              : Math.max(0, elapsedSeconds);
            await timer.update({ endTime: now, duration: totalDuration, isActive: false });
          }
        }

        await t.update(updatePayload);
        await logTicketChange(t.id, req.user.id, {
          action: 'status_changed',
          field: 'status',
          oldValue: oldStatus,
          newValue: targetStatus,
          description: `Status alterado em massa de "${oldStatus}" para "${targetStatus}"`
        });
        updatedIds.push(t.id);
        updatedCount += 1;
      }
    } else if (action === 'priority') {
      const normalizedPriority = normalizePriorityKey(String(value || ''));
      if (!normalizedPriority) {
        return res.status(400).json({ success: false, error: 'Prioridade obrigatória' });
      }
      for (const t of visibleTickets) {
        if (isTerminalTicket(t)) {
          skippedCount += 1;
          continue;
        }
        const oldPriority = t.priority;
        await t.update({ priority: normalizedPriority });
        await logTicketChange(t.id, req.user.id, {
          action: 'priority_changed',
          field: 'priority',
          oldValue: oldPriority,
          newValue: normalizedPriority,
          description: `Prioridade alterada em massa para "${normalizedPriority}"`
        });
        updatedIds.push(t.id);
        updatedCount += 1;
      }
    } else if (action === 'add_tag') {
      const tag = await Tag.findOne({ where: { id: value, organizationId } });
      if (!tag) {
        return res.status(404).json({ success: false, error: 'Tag não encontrada' });
      }
      for (const t of visibleTickets) {
        await TicketTag.findOrCreate({
          where: { ticketId: t.id, tagId: tag.id }
        });
        updatedIds.push(t.id);
        updatedCount += 1;
      }
    }

    if (updatedIds.length > 0) {
      emitToOrganization(organizationId, 'tickets_bulk_updated', {
        action,
        count: updatedCount,
        ticketIds: updatedIds
      });
    }

    res.json({
      success: true,
      updatedCount,
      skippedCount,
      message: skippedCount > 0
        ? `${updatedCount} ticket(s) atualizado(s) (${skippedCount} ignorado(s) por regra de aprovação/estado/permissão)`
        : `${updatedCount} ticket(s) atualizado(s) com sucesso`
    });
  } catch (error) {
    logger.error('Erro em bulkUpdateTickets:', error);
    next(error);
  }
};

// ==================== 2. BUSINESS HOURS & HOLIDAYS ====================

export const getBusinessHoursSettings = async (req, res, next) => {
  try {
    const organizationId = req.user.organizationId;
    const organization = await Organization.findByPk(organizationId, {
      attributes: ['id', 'name', 'settings']
    });
    if (!organization) {
      return res.status(404).json({ success: false, error: 'Organização não encontrada' });
    }

    const businessHours = normalizeBusinessHoursConfig(organization.settings?.businessHours || {});
    res.json({
      success: true,
      businessHours
    });
  } catch (error) {
    logger.error('Erro ao carregar horário comercial:', error);
    next(error);
  }
};

export const updateBusinessHoursSettings = async (req, res, next) => {
  try {
    const organizationId = req.user.organizationId;
    const organization = await Organization.findByPk(organizationId);
    if (!organization) {
      return res.status(404).json({ success: false, error: 'Organização não encontrada' });
    }

    const normalized = normalizeBusinessHoursConfig(req.body || {});
    const currentSettings = organization.settings && typeof organization.settings === 'object'
      ? { ...organization.settings }
      : {};
    currentSettings.businessHours = normalized;

    organization.settings = currentSettings;
    organization.changed('settings', true);
    await organization.save();

    res.json({
      success: true,
      businessHours: normalized,
      message: 'Horário comercial e feriados guardados com sucesso'
    });
  } catch (error) {
    logger.error('Erro ao atualizar horário comercial:', error);
    next(error);
  }
};

// ==================== 3. ITIL v4 PROBLEM MANAGEMENT ====================

export const getProblems = async (req, res, next) => {
  try {
    await ensureItsmEnterpriseSchema();
    const organizationId = req.user.organizationId;
    const { status, priority, search } = req.query;

    const where = { organizationId };
    if (status && VALID_PROBLEM_STATUSES.includes(status)) where.status = status;
    if (priority && VALID_PROBLEM_PRIORITIES.includes(priority)) where.priority = priority;
    if (search) {
      where[Op.or] = [
        { problemNumber: { [Op.iLike]: `%${search}%` } },
        { title: { [Op.iLike]: `%${search}%` } },
        { rootCause: { [Op.iLike]: `%${search}%` } }
      ];
    }

    const problems = await ItilProblem.findAll({
      where,
      include: [
        { model: OrganizationUser, as: 'assignee', attributes: ['id', 'name', 'email'], required: false },
        {
          model: ItilProblemTicket,
          as: 'linkedTickets',
          include: [
            { model: Ticket, as: 'ticket', attributes: ['id', 'ticketNumber', 'subject', 'status', 'priority'] }
          ]
        }
      ],
      order: [['createdAt', 'DESC']]
    });

    const summary = {
      total: problems.length,
      open: problems.filter((p) => p.status === 'open').length,
      investigating: problems.filter((p) => p.status === 'investigating').length,
      knownError: problems.filter((p) => p.status === 'known_error').length,
      resolved: problems.filter((p) => ['resolved', 'closed'].includes(p.status)).length
    };

    res.json({ success: true, problems, summary });
  } catch (error) {
    logger.error('Erro ao listar problemas ITIL:', error);
    next(error);
  }
};

export const createProblem = async (req, res, next) => {
  try {
    await ensureItsmEnterpriseSchema();
    const organizationId = req.user.organizationId;
    const {
      title,
      description,
      status = 'open',
      priority = 'medium',
      category,
      rootCause,
      workaround,
      permanentFix,
      assigneeId,
      ticketIds = []
    } = req.body || {};

    if (!title || String(title).trim().length < 3) {
      return res.status(400).json({ success: false, error: 'Título do problema é obrigatório (mín. 3 caracteres)' });
    }
    if (!VALID_PROBLEM_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, error: 'Estado de problema inválido' });
    }
    if (!VALID_PROBLEM_PRIORITIES.includes(priority)) {
      return res.status(400).json({ success: false, error: 'Prioridade inválida' });
    }

    const existing = await ItilProblem.findAll({
      where: { organizationId },
      attributes: ['problemNumber']
    });
    const problemNumber = computeNextProblemNumber(existing.map((p) => p.problemNumber));

    const problem = await ItilProblem.create({
      organizationId,
      problemNumber,
      title: String(title).trim(),
      description: description || null,
      status,
      priority,
      category: category || null,
      rootCause: rootCause || null,
      workaround: workaround || null,
      permanentFix: permanentFix || null,
      assigneeId: assigneeId || null,
      resolvedAt: ['resolved', 'closed'].includes(status) ? new Date() : null,
      createdBy: req.user.id
    });

    if (Array.isArray(ticketIds) && ticketIds.length > 0) {
      const validTickets = await Ticket.findAll({
        where: { id: { [Op.in]: ticketIds }, organizationId },
        attributes: ['id']
      });
      for (const t of validTickets) {
        await ItilProblemTicket.findOrCreate({
          where: { problemId: problem.id, ticketId: t.id },
          defaults: { organizationId, linkedBy: req.user.id }
        });
      }
    }

    import('./omnichannelService.js')
      .then(({ dispatchOmnichannelEvent }) =>
        dispatchOmnichannelEvent({
          organizationId,
          event: 'problem.created',
          data: {
            Número: problem.problemNumber,
            title: problem.title,
            Prioridade: problem.priority,
            Estado: problem.status
          }
        })
      )
      .catch(() => {});

    res.status(201).json({ success: true, problem });
  } catch (error) {
    logger.error('Erro ao criar problema ITIL:', error);
    next(error);
  }
};

export const updateProblem = async (req, res, next) => {
  try {
    await ensureItsmEnterpriseSchema();
    const { id } = req.params;
    const organizationId = req.user.organizationId;

    const problem = await ItilProblem.findOne({ where: { id, organizationId } });
    if (!problem) {
      return res.status(404).json({ success: false, error: 'Problema não encontrado' });
    }

    const body = req.body || {};
    const updates = {};
    if (body.title !== undefined) updates.title = String(body.title).trim();
    if (body.description !== undefined) updates.description = body.description || null;
    if (body.category !== undefined) updates.category = body.category || null;
    if (body.rootCause !== undefined) updates.rootCause = body.rootCause || null;
    if (body.workaround !== undefined) updates.workaround = body.workaround || null;
    if (body.permanentFix !== undefined) updates.permanentFix = body.permanentFix || null;
    if (body.assigneeId !== undefined) updates.assigneeId = body.assigneeId || null;
    if (body.priority !== undefined) {
      if (!VALID_PROBLEM_PRIORITIES.includes(body.priority)) {
        return res.status(400).json({ success: false, error: 'Prioridade inválida' });
      }
      updates.priority = body.priority;
    }
    if (body.status !== undefined) {
      if (!VALID_PROBLEM_STATUSES.includes(body.status)) {
        return res.status(400).json({ success: false, error: 'Estado de problema inválido' });
      }
      updates.status = body.status;
      if (['resolved', 'closed'].includes(body.status) && !problem.resolvedAt) {
        updates.resolvedAt = new Date();
      }
    }

    await problem.update(updates);
    res.json({ success: true, problem });
  } catch (error) {
    logger.error('Erro ao atualizar problema ITIL:', error);
    next(error);
  }
};

export const deleteProblem = async (req, res, next) => {
  try {
    await ensureItsmEnterpriseSchema();
    const { id } = req.params;
    const organizationId = req.user.organizationId;

    const problem = await ItilProblem.findOne({ where: { id, organizationId } });
    if (!problem) {
      return res.status(404).json({ success: false, error: 'Problema não encontrado' });
    }

    await problem.destroy();
    res.json({ success: true, message: 'Problema removido com sucesso' });
  } catch (error) {
    logger.error('Erro ao remover problema ITIL:', error);
    next(error);
  }
};

export const linkTicketToProblem = async (req, res, next) => {
  try {
    await ensureItsmEnterpriseSchema();
    const { id } = req.params;
    const { ticketId } = req.body || {};
    const organizationId = req.user.organizationId;

    const [problem, ticket] = await Promise.all([
      ItilProblem.findOne({ where: { id, organizationId } }),
      Ticket.findOne({ where: { id: ticketId, organizationId } })
    ]);

    if (!problem) return res.status(404).json({ success: false, error: 'Problema não encontrado' });
    if (!ticket) return res.status(404).json({ success: false, error: 'Ticket não encontrado' });

    const [link] = await ItilProblemTicket.findOrCreate({
      where: { problemId: id, ticketId },
      defaults: { organizationId, linkedBy: req.user.id }
    });

    res.status(201).json({ success: true, link });
  } catch (error) {
    logger.error('Erro ao associar ticket ao problema:', error);
    next(error);
  }
};

export const unlinkTicketFromProblem = async (req, res, next) => {
  try {
    await ensureItsmEnterpriseSchema();
    const { id, ticketId } = req.params;
    const organizationId = req.user.organizationId;

    const deleted = await ItilProblemTicket.destroy({
      where: { problemId: id, ticketId, organizationId }
    });

    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Associação não encontrada' });
    }
    res.json({ success: true, message: 'Incidente desassociado do problema' });
  } catch (error) {
    logger.error('Erro ao desassociar ticket do problema:', error);
    next(error);
  }
};

// ==================== 4. SCHEDULED EMAIL REPORTS ====================

export const getScheduledReports = async (req, res, next) => {
  try {
    await ensureItsmEnterpriseSchema();
    const organizationId = req.user.organizationId;

    const reports = await ScheduledReport.findAll({
      where: { organizationId },
      order: [['createdAt', 'DESC']]
    });

    res.json({ success: true, reports });
  } catch (error) {
    logger.error('Erro ao listar relatórios agendados:', error);
    next(error);
  }
};

export const createScheduledReport = async (req, res, next) => {
  try {
    await ensureItsmEnterpriseSchema();
    const organizationId = req.user.organizationId;
    const {
      name,
      reportType = 'tickets_summary',
      frequency = 'weekly',
      dayOfWeek = 1,
      dayOfMonth = 1,
      sendHour = 8,
      recipients = [],
      isActive = true
    } = req.body || {};

    if (!name || String(name).trim().length < 2) {
      return res.status(400).json({ success: false, error: 'Nome do agendamento é obrigatório' });
    }
    if (!VALID_SCHEDULED_REPORT_TYPES.includes(reportType)) {
      return res.status(400).json({ success: false, error: 'Tipo de relatório inválido' });
    }
    if (!VALID_SCHEDULED_FREQUENCIES.includes(frequency)) {
      return res.status(400).json({ success: false, error: 'Frequência inválida' });
    }

    const cleanRecipients = (Array.isArray(recipients) ? recipients : String(recipients || '').split(/[,;]/))
      .map((e) => String(e || '').trim().toLowerCase())
      .filter((e) => e.includes('@'));

    if (cleanRecipients.length === 0) {
      return res.status(400).json({ success: false, error: 'Informe pelo menos um email destinatário válido' });
    }

    const scheduleSpec = {
      frequency,
      dayOfWeek: parseInt(dayOfWeek, 10) || 1,
      dayOfMonth: parseInt(dayOfMonth, 10) || 1,
      sendHour: parseInt(sendHour, 10) || 8
    };

    const report = await ScheduledReport.create({
      organizationId,
      name: String(name).trim(),
      reportType,
      ...scheduleSpec,
      recipients: Array.from(new Set(cleanRecipients)),
      isActive: Boolean(isActive),
      nextRunAt: computeNextScheduledRun(scheduleSpec),
      createdBy: req.user.id
    });

    res.status(201).json({ success: true, report });
  } catch (error) {
    logger.error('Erro ao criar relatório agendado:', error);
    next(error);
  }
};

export const updateScheduledReport = async (req, res, next) => {
  try {
    await ensureItsmEnterpriseSchema();
    const { id } = req.params;
    const organizationId = req.user.organizationId;

    const report = await ScheduledReport.findOne({ where: { id, organizationId } });
    if (!report) {
      return res.status(404).json({ success: false, error: 'Agendamento não encontrado' });
    }

    const body = req.body || {};
    const updates = {};
    if (body.name !== undefined) updates.name = String(body.name).trim();
    if (body.reportType !== undefined && VALID_SCHEDULED_REPORT_TYPES.includes(body.reportType)) {
      updates.reportType = body.reportType;
    }
    if (body.frequency !== undefined && VALID_SCHEDULED_FREQUENCIES.includes(body.frequency)) {
      updates.frequency = body.frequency;
    }
    if (body.dayOfWeek !== undefined) updates.dayOfWeek = parseInt(body.dayOfWeek, 10);
    if (body.dayOfMonth !== undefined) updates.dayOfMonth = parseInt(body.dayOfMonth, 10);
    if (body.sendHour !== undefined) updates.sendHour = parseInt(body.sendHour, 10);
    if (body.isActive !== undefined) updates.isActive = Boolean(body.isActive);
    if (body.recipients !== undefined) {
      const clean = (Array.isArray(body.recipients) ? body.recipients : String(body.recipients || '').split(/[,;]/))
        .map((e) => String(e || '').trim().toLowerCase())
        .filter((e) => e.includes('@'));
      if (clean.length > 0) updates.recipients = Array.from(new Set(clean));
    }

    const nextSpec = {
      frequency: updates.frequency ?? report.frequency,
      dayOfWeek: updates.dayOfWeek ?? report.dayOfWeek,
      dayOfMonth: updates.dayOfMonth ?? report.dayOfMonth,
      sendHour: updates.sendHour ?? report.sendHour
    };
    updates.nextRunAt = computeNextScheduledRun(nextSpec);

    await report.update(updates);
    res.json({ success: true, report });
  } catch (error) {
    logger.error('Erro ao atualizar relatório agendado:', error);
    next(error);
  }
};

export const deleteScheduledReport = async (req, res, next) => {
  try {
    await ensureItsmEnterpriseSchema();
    const { id } = req.params;
    const organizationId = req.user.organizationId;

    const report = await ScheduledReport.findOne({ where: { id, organizationId } });
    if (!report) {
      return res.status(404).json({ success: false, error: 'Agendamento não encontrado' });
    }

    await report.destroy();
    res.json({ success: true, message: 'Agendamento removido com sucesso' });
  } catch (error) {
    logger.error('Erro ao remover relatório agendado:', error);
    next(error);
  }
};

export const runScheduledReportNow = async (req, res, next) => {
  try {
    await ensureItsmEnterpriseSchema();
    const { id } = req.params;
    const organizationId = req.user.organizationId;

    const report = await ScheduledReport.findOne({ where: { id, organizationId } });
    if (!report) {
      return res.status(404).json({ success: false, error: 'Agendamento não encontrado' });
    }

    const result = await dispatchScheduledReport(report);
    res.json({
      success: true,
      message: `Relatório enviado para ${result.sentCount} destinatário(s)`,
      ...result
    });
  } catch (error) {
    logger.error('Erro ao disparar relatório agendado manualmente:', error);
    res.status(500).json({ success: false, error: error.message || 'Falha ao enviar relatório' });
  }
};

export default {
  bulkUpdateTickets,
  getBusinessHoursSettings,
  updateBusinessHoursSettings,
  getProblems,
  createProblem,
  updateProblem,
  deleteProblem,
  linkTicketToProblem,
  unlinkTicketFromProblem,
  getScheduledReports,
  createScheduledReport,
  updateScheduledReport,
  deleteScheduledReport,
  runScheduledReportNow
};
