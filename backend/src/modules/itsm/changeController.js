import { Op } from 'sequelize';
import {
  ItilChange,
  ItilChangeApproval,
  ItilChangeLink,
  ItilProblem,
  Ticket,
  Organization,
  OrganizationUser
} from '../models/index.js';
import {
  VALID_CHANGE_TYPES,
  VALID_CHANGE_STATUSES,
  VALID_CHANGE_IMPACTS,
  VALID_CHANGE_RISK_LEVELS,
  VALID_CAB_DECISIONS
} from './changeModel.js';
import {
  ensureChangeManagementSchema,
  computeNextChangeNumber,
  calculateChangeRiskAssessment,
  validateChangeGovernance,
  detectMaintenanceWindowConflicts,
  evaluateCabConsensus,
  generateChangesIcs
} from './changeService.js';
import { ensureItsmEnterpriseSchema } from './itsmEnterpriseService.js';
import logger from '../../config/logger.js';

const ensureSchemas = async () => {
  await ensureItsmEnterpriseSchema();
  await ensureChangeManagementSchema();
};

const changeIncludes = [
  { model: OrganizationUser, as: 'requester', attributes: ['id', 'name', 'email'], required: false },
  { model: OrganizationUser, as: 'implementer', attributes: ['id', 'name', 'email'], required: false },
  {
    model: ItilChangeApproval,
    as: 'approvals',
    include: [
      { model: OrganizationUser, as: 'approver', attributes: ['id', 'name', 'email', 'role'], required: false }
    ]
  },
  {
    model: ItilChangeLink,
    as: 'links',
    include: [
      { model: Ticket, as: 'ticket', attributes: ['id', 'ticketNumber', 'subject', 'status', 'priority'], required: false },
      { model: ItilProblem, as: 'problem', attributes: ['id', 'problemNumber', 'title', 'status', 'priority'], required: false }
    ]
  }
];

// GET /api/itsm/changes
export const getChanges = async (req, res, next) => {
  try {
    await ensureSchemas();
    const organizationId = req.user.organizationId;
    const { status, changeType, riskLevel, search } = req.query;

    const where = { organizationId };
    if (status && VALID_CHANGE_STATUSES.includes(status)) where.status = status;
    if (changeType && VALID_CHANGE_TYPES.includes(changeType)) where.changeType = changeType;
    if (riskLevel && VALID_CHANGE_RISK_LEVELS.includes(riskLevel)) where.riskLevel = riskLevel;
    if (search) {
      where[Op.or] = [
        { changeNumber: { [Op.iLike]: `%${search}%` } },
        { title: { [Op.iLike]: `%${search}%` } },
        { affectedServices: { [Op.iLike]: `%${search}%` } }
      ];
    }

    const allOrgChanges = await ItilChange.findAll({
      where: { organizationId },
      include: changeIncludes,
      order: [['createdAt', 'DESC']]
    });

    const filtered = allOrgChanges.filter((ch) => {
      if (where.status && ch.status !== where.status) return false;
      if (where.changeType && ch.changeType !== where.changeType) return false;
      if (where.riskLevel && ch.riskLevel !== where.riskLevel) return false;
      if (search) {
        const q = String(search).toLowerCase();
        const hay = `${ch.changeNumber} ${ch.title} ${ch.affectedServices || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const enriched = filtered.map((ch) => {
      const json = ch.toJSON();
      json.cabSummary = evaluateCabConsensus(json.approvals || [], json.cabApprovalsRequired);
      json.windowConflicts = detectMaintenanceWindowConflicts(json, allOrgChanges);
      return json;
    });

    const summary = {
      total: allOrgChanges.length,
      draft: allOrgChanges.filter((c) => c.status === 'draft').length,
      awaitingCab: allOrgChanges.filter((c) => ['submitted', 'cab_review'].includes(c.status)).length,
      scheduled: allOrgChanges.filter((c) => ['approved', 'scheduled', 'in_progress'].includes(c.status)).length,
      completed: allOrgChanges.filter((c) => c.status === 'completed').length,
      rolledBack: allOrgChanges.filter((c) => c.status === 'rolled_back').length
    };

    res.json({ success: true, changes: enriched, summary });
  } catch (error) {
    logger.error('Erro ao listar mudanças ITIL:', error);
    next(error);
  }
};

// GET /api/itsm/changes/fsc.ics
export const exportChangesFscIcs = async (req, res, next) => {
  try {
    await ensureSchemas();
    const organizationId = req.user.organizationId;

    const [org, changes] = await Promise.all([
      Organization.findByPk(organizationId, { attributes: ['id', 'name'] }),
      ItilChange.findAll({
        where: {
          organizationId,
          status: { [Op.in]: ['approved', 'scheduled', 'in_progress', 'completed'] },
          plannedStartAt: { [Op.ne]: null },
          plannedEndAt: { [Op.ne]: null }
        },
        order: [['plannedStartAt', 'ASC']]
      })
    ]);

    const ics = generateChangesIcs(changes, org?.name || 'T-Desk');
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="tdesk-fsc-mudancas.ics"');
    res.send(ics);
  } catch (error) {
    logger.error('Erro ao exportar FSC .ics:', error);
    next(error);
  }
};

// GET /api/itsm/changes/:id
export const getChangeById = async (req, res, next) => {
  try {
    await ensureSchemas();
    const { id } = req.params;
    const organizationId = req.user.organizationId;

    const change = await ItilChange.findOne({
      where: { id, organizationId },
      include: changeIncludes
    });
    if (!change) {
      return res.status(404).json({ success: false, error: 'Mudança (RFC) não encontrada' });
    }

    const otherChanges = await ItilChange.findAll({
      where: { organizationId, id: { [Op.ne]: id } },
      attributes: ['id', 'changeNumber', 'title', 'status', 'plannedStartAt', 'plannedEndAt']
    });

    const json = change.toJSON();
    json.cabSummary = evaluateCabConsensus(json.approvals || [], json.cabApprovalsRequired);
    json.windowConflicts = detectMaintenanceWindowConflicts(json, otherChanges);

    res.json({ success: true, change: json });
  } catch (error) {
    logger.error('Erro ao carregar mudança ITIL:', error);
    next(error);
  }
};

// POST /api/itsm/changes
export const createChange = async (req, res, next) => {
  try {
    await ensureSchemas();
    const organizationId = req.user.organizationId;
    const body = req.body || {};

    if (!body.title || String(body.title).trim().length < 3) {
      return res.status(400).json({ success: false, error: 'Título da RFC é obrigatório (mín. 3 caracteres)' });
    }

    const changeType = VALID_CHANGE_TYPES.includes(body.changeType) ? body.changeType : 'normal';
    const impact = VALID_CHANGE_IMPACTS.includes(body.impact) ? body.impact : 'medium';
    const priority = VALID_CHANGE_RISK_LEVELS.includes(body.priority) ? body.priority : 'medium';

    const { riskScore, riskLevel } = calculateChangeRiskAssessment({
      changeType,
      impact,
      priority,
      hasDowntime: Boolean(body.hasDowntime),
      expectedDowntimeMinutes: parseInt(body.expectedDowntimeMinutes, 10) || 0,
      rollbackTested: Boolean(body.rollbackTested),
      rollbackPlan: body.rollbackPlan || ''
    });

    const existingNumbers = await ItilChange.findAll({
      where: { organizationId },
      attributes: ['changeNumber']
    });
    const changeNumber = computeNextChangeNumber(existingNumbers.map((c) => c.changeNumber));

    // Mudanças padrão podem iniciar já pré-aprovadas se o utilizador solicitar; caso contrário draft
    const initialStatus = changeType === 'standard' && body.autoApproveStandard
      ? 'approved'
      : 'draft';

    const change = await ItilChange.create({
      organizationId,
      changeNumber,
      title: String(body.title).trim(),
      description: body.description || null,
      changeType,
      status: initialStatus,
      priority,
      impact,
      riskLevel,
      riskScore,
      category: body.category || null,
      affectedServices: body.affectedServices || null,
      justification: body.justification || null,
      implementationPlan: body.implementationPlan || null,
      rollbackPlan: body.rollbackPlan || null,
      rollbackTested: Boolean(body.rollbackTested),
      hasDowntime: Boolean(body.hasDowntime),
      expectedDowntimeMinutes: parseInt(body.expectedDowntimeMinutes, 10) || 0,
      plannedStartAt: body.plannedStartAt || null,
      plannedEndAt: body.plannedEndAt || null,
      cabApprovalsRequired: changeType === 'standard' ? 0 : Math.max(1, parseInt(body.cabApprovalsRequired, 10) || 1),
      requesterId: req.user.id,
      implementerId: body.implementerId || req.user.id
    });

    // Convidar membros CAB iniciais (validando multi-tenant)
    if (Array.isArray(body.cabApproverIds) && body.cabApproverIds.length > 0) {
      const validApprovers = await OrganizationUser.findAll({
        where: { id: { [Op.in]: body.cabApproverIds }, organizationId, isActive: true },
        attributes: ['id']
      });
      for (const app of validApprovers) {
        await ItilChangeApproval.findOrCreate({
          where: { changeId: change.id, approverId: app.id },
          defaults: { organizationId, roleLabel: 'Membro CAB', decision: 'pending' }
        });
      }
    }

    // Ligar automaticamente a um Problema ITIL ou Ticket se indicado
    if (body.problemId) {
      const prob = await ItilProblem.findOne({ where: { id: body.problemId, organizationId }, attributes: ['id'] });
      if (prob) {
        await ItilChangeLink.create({
          organizationId,
          changeId: change.id,
          targetType: 'problem',
          problemId: prob.id,
          linkedBy: req.user.id
        });
      }
    }
    if (body.ticketId) {
      const tick = await Ticket.findOne({ where: { id: body.ticketId, organizationId }, attributes: ['id'] });
      if (tick) {
        await ItilChangeLink.create({
          organizationId,
          changeId: change.id,
          targetType: 'ticket',
          ticketId: tick.id,
          linkedBy: req.user.id
        });
      }
    }

    const reloaded = await ItilChange.findByPk(change.id, { include: changeIncludes });
    res.status(201).json({ success: true, change: reloaded || change });
  } catch (error) {
    logger.error('Erro ao criar mudança ITIL:', error);
    next(error);
  }
};

// PUT /api/itsm/changes/:id
export const updateChange = async (req, res, next) => {
  try {
    await ensureSchemas();
    const { id } = req.params;
    const organizationId = req.user.organizationId;

    const change = await ItilChange.findOne({ where: { id, organizationId } });
    if (!change) {
      return res.status(404).json({ success: false, error: 'Mudança (RFC) não encontrada' });
    }

    const body = req.body || {};
    const updates = {};
    const fields = [
      'title', 'description', 'category', 'affectedServices', 'justification',
      'implementationPlan', 'rollbackPlan', 'postImplementationReview',
      'plannedStartAt', 'plannedEndAt', 'implementerId'
    ];
    for (const f of fields) {
      if (body[f] !== undefined) updates[f] = body[f] === '' ? null : body[f];
    }
    if (body.changeType !== undefined && VALID_CHANGE_TYPES.includes(body.changeType)) {
      updates.changeType = body.changeType;
    }
    if (body.impact !== undefined && VALID_CHANGE_IMPACTS.includes(body.impact)) {
      updates.impact = body.impact;
    }
    if (body.priority !== undefined && VALID_CHANGE_RISK_LEVELS.includes(body.priority)) {
      updates.priority = body.priority;
    }
    if (body.rollbackTested !== undefined) updates.rollbackTested = Boolean(body.rollbackTested);
    if (body.hasDowntime !== undefined) updates.hasDowntime = Boolean(body.hasDowntime);
    if (body.expectedDowntimeMinutes !== undefined) {
      updates.expectedDowntimeMinutes = Math.max(0, parseInt(body.expectedDowntimeMinutes, 10) || 0);
    }
    if (body.cabApprovalsRequired !== undefined) {
      updates.cabApprovalsRequired = Math.min(Math.max(parseInt(body.cabApprovalsRequired, 10) || 1, 0), 10);
    }

    // Recalcular avaliação de risco ITIL
    const risk = calculateChangeRiskAssessment({
      changeType: updates.changeType ?? change.changeType,
      impact: updates.impact ?? change.impact,
      priority: updates.priority ?? change.priority,
      hasDowntime: updates.hasDowntime ?? change.hasDowntime,
      expectedDowntimeMinutes: updates.expectedDowntimeMinutes ?? change.expectedDowntimeMinutes,
      rollbackTested: updates.rollbackTested ?? change.rollbackTested,
      rollbackPlan: updates.rollbackPlan ?? change.rollbackPlan
    });
    updates.riskScore = risk.riskScore;
    updates.riskLevel = risk.riskLevel;

    await change.update(updates);
    const reloaded = await ItilChange.findByPk(change.id, { include: changeIncludes });
    res.json({ success: true, change: reloaded || change });
  } catch (error) {
    logger.error('Erro ao atualizar mudança ITIL:', error);
    next(error);
  }
};

// DELETE /api/itsm/changes/:id
export const deleteChange = async (req, res, next) => {
  try {
    await ensureSchemas();
    const { id } = req.params;
    const organizationId = req.user.organizationId;

    const change = await ItilChange.findOne({ where: { id, organizationId } });
    if (!change) {
      return res.status(404).json({ success: false, error: 'Mudança (RFC) não encontrada' });
    }

    await change.destroy();
    res.json({ success: true, message: 'Mudança (RFC) removida com sucesso' });
  } catch (error) {
    logger.error('Erro ao remover mudança ITIL:', error);
    next(error);
  }
};

// POST /api/itsm/changes/:id/transition
export const transitionChangeStatus = async (req, res, next) => {
  try {
    await ensureSchemas();
    const { id } = req.params;
    const organizationId = req.user.organizationId;
    const { targetStatus, postImplementationReview } = req.body || {};

    if (!VALID_CHANGE_STATUSES.includes(targetStatus)) {
      return res.status(400).json({ success: false, error: 'Estado de destino inválido' });
    }

    const change = await ItilChange.findOne({
      where: { id, organizationId },
      include: [{ model: ItilChangeApproval, as: 'approvals' }]
    });
    if (!change) {
      return res.status(404).json({ success: false, error: 'Mudança (RFC) não encontrada' });
    }

    // Guardas ITIL v4 (Plano de Implementação, Rollback & Janela válida)
    const gov = validateChangeGovernance(change, targetStatus);
    if (!gov.valid) {
      return res.status(400).json({
        success: false,
        error: gov.errors.join(' | '),
        validationErrors: gov.errors
      });
    }

    // Exigir aprovação CAB para agendar/executar mudanças Normais ou Emergência se ainda não aprovadas
    if (
      ['scheduled', 'in_progress'].includes(targetStatus) &&
      change.changeType !== 'standard' &&
      !['approved', 'scheduled', 'in_progress'].includes(change.status)
    ) {
      const cab = evaluateCabConsensus(change.approvals || [], change.cabApprovalsRequired);
      if (cab.consensus !== 'approved') {
        return res.status(400).json({
          success: false,
          error: `Aprovação do CAB pendente (${cab.approvedCount}/${cab.required} aprovações)`
        });
      }
    }

    const updates = { status: targetStatus };
    if (targetStatus === 'in_progress' && !change.actualStartAt) {
      updates.actualStartAt = new Date();
    }
    if (['completed', 'rolled_back'].includes(targetStatus)) {
      updates.actualEndAt = new Date();
    }
    if (postImplementationReview !== undefined) {
      updates.postImplementationReview = postImplementationReview || null;
    }

    await change.update(updates);
    if (targetStatus === 'cab_review') {
      import('./omnichannelService.js')
        .then(({ dispatchOmnichannelEvent }) =>
          dispatchOmnichannelEvent({
            organizationId,
            event: 'change.cab_review',
            data: {
              RFC: change.changeNumber,
              title: change.title,
              Tipo: change.changeType,
              Risco: `${change.riskLevel} (${change.riskScore}/100)`
            }
          })
        )
        .catch(() => {});
    }
    const reloaded = await ItilChange.findByPk(change.id, { include: changeIncludes });
    res.json({ success: true, change: reloaded || change });
  } catch (error) {
    logger.error('Erro ao transitar estado da RFC:', error);
    next(error);
  }
};

// POST /api/itsm/changes/:id/cab/members
export const addCabMember = async (req, res, next) => {
  try {
    await ensureSchemas();
    const { id } = req.params;
    const { approverId, roleLabel = 'Membro CAB' } = req.body || {};
    const organizationId = req.user.organizationId;

    const [change, approver] = await Promise.all([
      ItilChange.findOne({ where: { id, organizationId } }),
      OrganizationUser.findOne({ where: { id: approverId, organizationId, isActive: true }, attributes: ['id', 'name'] })
    ]);
    if (!change) return res.status(404).json({ success: false, error: 'Mudança (RFC) não encontrada' });
    if (!approver) return res.status(404).json({ success: false, error: 'Aprovador não encontrado na organização' });

    const [approval] = await ItilChangeApproval.findOrCreate({
      where: { changeId: id, approverId },
      defaults: { organizationId, roleLabel, decision: 'pending' }
    });

    res.status(201).json({ success: true, approval });
  } catch (error) {
    logger.error('Erro ao adicionar membro CAB:', error);
    next(error);
  }
};

// POST /api/itsm/changes/:id/cab/vote
export const submitCabVote = async (req, res, next) => {
  try {
    await ensureSchemas();
    const { id } = req.params;
    const { decision, comments = '' } = req.body || {};
    const organizationId = req.user.organizationId;

    if (!['approved', 'rejected'].includes(decision) || !VALID_CAB_DECISIONS.includes(decision)) {
      return res.status(400).json({ success: false, error: 'Decisão CAB deve ser approved ou rejected' });
    }

    const change = await ItilChange.findOne({ where: { id, organizationId } });
    if (!change) {
      return res.status(404).json({ success: false, error: 'Mudança (RFC) não encontrada' });
    }

    if (decision === 'approved') {
      const gov = validateChangeGovernance(change, 'approved');
      if (!gov.valid) {
        return res.status(400).json({ success: false, error: gov.errors.join(' | ') });
      }
    }

    const [approval] = await ItilChangeApproval.findOrCreate({
      where: { changeId: id, approverId: req.user.id },
      defaults: {
        organizationId,
        roleLabel: req.user.role === 'org-admin' ? 'Presidente CAB' : 'Membro CAB',
        decision,
        comments: comments || null,
        decidedAt: new Date()
      }
    });

    await approval.update({
      decision,
      comments: comments || null,
      decidedAt: new Date()
    });

    const allApprovals = await ItilChangeApproval.findAll({ where: { changeId: id } });
    const cab = evaluateCabConsensus(allApprovals, change.cabApprovalsRequired);

    if (cab.consensus === 'approved' && ['draft', 'submitted', 'cab_review'].includes(change.status)) {
      await change.update({ status: 'approved' });
    } else if (cab.consensus === 'rejected') {
      await change.update({ status: 'rejected' });
    }

    const reloaded = await ItilChange.findByPk(change.id, { include: changeIncludes });
    res.json({
      success: true,
      cabSummary: cab,
      change: reloaded || change
    });
  } catch (error) {
    logger.error('Erro ao votar no CAB:', error);
    next(error);
  }
};

// POST /api/itsm/changes/:id/links
export const linkItemToChange = async (req, res, next) => {
  try {
    await ensureSchemas();
    const { id } = req.params;
    const { targetType, ticketId, problemId } = req.body || {};
    const organizationId = req.user.organizationId;

    const change = await ItilChange.findOne({ where: { id, organizationId } });
    if (!change) return res.status(404).json({ success: false, error: 'Mudança (RFC) não encontrada' });

    if (targetType === 'ticket') {
      const ticket = await Ticket.findOne({ where: { id: ticketId, organizationId }, attributes: ['id'] });
      if (!ticket) return res.status(404).json({ success: false, error: 'Ticket não encontrado' });
      const [link] = await ItilChangeLink.findOrCreate({
        where: { changeId: id, targetType: 'ticket', ticketId },
        defaults: { organizationId, linkedBy: req.user.id }
      });
      return res.status(201).json({ success: true, link });
    }

    if (targetType === 'problem') {
      const problem = await ItilProblem.findOne({ where: { id: problemId, organizationId }, attributes: ['id'] });
      if (!problem) return res.status(404).json({ success: false, error: 'Problema ITIL não encontrado' });
      const [link] = await ItilChangeLink.findOrCreate({
        where: { changeId: id, targetType: 'problem', problemId },
        defaults: { organizationId, linkedBy: req.user.id }
      });
      return res.status(201).json({ success: true, link });
    }

    return res.status(400).json({ success: false, error: 'targetType deve ser ticket ou problem' });
  } catch (error) {
    logger.error('Erro ao associar item à RFC:', error);
    next(error);
  }
};

// DELETE /api/itsm/changes/:id/links/:linkId
export const unlinkItemFromChange = async (req, res, next) => {
  try {
    await ensureSchemas();
    const { id, linkId } = req.params;
    const organizationId = req.user.organizationId;

    const deleted = await ItilChangeLink.destroy({
      where: { id: linkId, changeId: id, organizationId }
    });
    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Associação não encontrada' });
    }
    res.json({ success: true, message: 'Associação removida com sucesso' });
  } catch (error) {
    logger.error('Erro ao remover associação da RFC:', error);
    next(error);
  }
};

export default {
  getChanges,
  exportChangesFscIcs,
  getChangeById,
  createChange,
  updateChange,
  deleteChange,
  transitionChangeStatus,
  addCabMember,
  submitCabVote,
  linkItemToChange,
  unlinkItemFromChange
};
