import { Ticket, Comment, Attachment, User, OrganizationUser } from '../models/index.js';
import { TicketTag } from '../tags/tagModel.js';
import { TimeTracking } from '../timeTracking/timeTrackingModel.js';
import TimeEntry from './timeEntryModel.js';
import { HoursTransaction } from '../hours/hoursBankModel.js';
import { logTicketChange } from './ticketHistoryHelper.js';
import { applySlaPauseTransition } from '../../utils/slaPauseHelper.js';
import logger from '../../config/logger.js';
import { sequelize } from '../../config/database.js';
import { Op } from 'sequelize';

// Fusão de tickets duplicados
export const mergeTickets = async (req, res, next) => {
  const transaction = await sequelize.transaction();
  
  try {
    const { targetTicketId, sourceTicketIds } = req.body;

    if (!targetTicketId || !Array.isArray(sourceTicketIds) || sourceTicketIds.length === 0) {
      await transaction.rollback();
      return res.status(400).json({
        error: 'targetTicketId e sourceTicketIds são obrigatórios'
      });
    }

    const uniqueSourceIds = [...new Set(sourceTicketIds)];
    if (uniqueSourceIds.includes(targetTicketId)) {
      await transaction.rollback();
      return res.status(400).json({
        error: 'Não é possível mesclar um ticket consigo próprio'
      });
    }

    // Buscar ticket de destino
    const targetTicket = await Ticket.findOne({
      where: {
        id: targetTicketId,
        organizationId: req.user.organizationId
      },
      include: [
        { model: User, as: 'requester', attributes: ['id', 'name'] },
        { model: OrganizationUser, as: 'assignee', attributes: ['id', 'name'] }
      ],
      transaction
    });

    if (!targetTicket) {
      await transaction.rollback();
      return res.status(404).json({ error: 'Ticket de destino não encontrado' });
    }

    if (['fechado', 'resolvido', 'aguardando_aprovacao'].includes(targetTicket.status)) {
      await transaction.rollback();
      return res.status(400).json({
        error: 'Não é possível mesclar tickets para um ticket fechado, resolvido ou aguardando aprovação'
      });
    }

    // Buscar tickets de origem
    const sourceTickets = await Ticket.findAll({
      where: {
        id: uniqueSourceIds,
        organizationId: req.user.organizationId
      },
      include: [
        { model: User, as: 'requester', attributes: ['id', 'name'] }
      ],
      transaction
    });

    if (sourceTickets.length !== uniqueSourceIds.length) {
      await transaction.rollback();
      return res.status(404).json({ error: 'Alguns tickets de origem não foram encontrados' });
    }

    for (const src of sourceTickets) {
      if (['fechado', 'resolvido', 'aguardando_aprovacao'].includes(src.status)) {
        await transaction.rollback();
        return res.status(400).json({
          error: `Ticket #${src.ticketNumber} não pode ser mesclado no estado "${src.status}"`
        });
      }
      // Impedir fuga de dados/anexos entre empresas clientes B2B distintas
      if (targetTicket.clientId && src.clientId && targetTicket.clientId !== src.clientId) {
        await transaction.rollback();
        return res.status(403).json({
          error: `Não é permitido mesclar tickets de empresas clientes diferentes (#${src.ticketNumber})`
        });
      }
    }

    const mergedInfo = {
      targetTicket: targetTicket.ticketNumber,
      mergedTickets: [],
      movedComments: 0,
      movedAttachments: 0,
      movedTags: 0,
      movedTimeTracking: 0,
      movedTransactions: 0
    };

    // Processar cada ticket de origem
    for (const sourceTicket of sourceTickets) {
      mergedInfo.mergedTickets.push(sourceTicket.ticketNumber);

      // Mover comentários
      const comments = await Comment.findAll({
        where: { ticketId: sourceTicket.id },
        transaction
      });
      for (const comment of comments) {
        await comment.update({ ticketId: targetTicket.id }, { transaction });
        mergedInfo.movedComments++;
      }

      // Mover anexos
      const attachments = await Attachment.findAll({
        where: { ticketId: sourceTicket.id },
        transaction
      });
      for (const attachment of attachments) {
        await attachment.update({ ticketId: targetTicket.id }, { transaction });
        mergedInfo.movedAttachments++;
      }

      // Mover tags (evitar duplicatas)
      const sourceTags = await TicketTag.findAll({
        where: { ticketId: sourceTicket.id },
        transaction
      });
      for (const sourceTag of sourceTags) {
        const existing = await TicketTag.findOne({
          where: {
            ticketId: targetTicket.id,
            tagId: sourceTag.tagId
          },
          transaction
        });
        if (!existing) {
          await TicketTag.create({
            ticketId: targetTicket.id,
            tagId: sourceTag.tagId
          }, { transaction });
          mergedInfo.movedTags++;
        }
        await sourceTag.destroy({ transaction });
      }

      // Mover time tracking (legado + TimeEntry atual)
      const timeTrackings = await TimeTracking.findAll({
        where: { ticketId: sourceTicket.id },
        transaction
      });
      for (const tt of timeTrackings) {
        await tt.update({ ticketId: targetTicket.id }, { transaction });
        mergedInfo.movedTimeTracking++;
      }

      // Parar eventuais cronómetros ativos antes de mover os registos de tempo
      const activeTimers = await TimeEntry.findAll({
        where: { ticketId: sourceTicket.id, isActive: true },
        transaction
      });
      const mergeNow = new Date();
      for (const timer of activeTimers) {
        const elapsedSeconds = Math.floor((mergeNow - new Date(timer.startTime)) / 1000);
        const totalDuration = Math.max(0, elapsedSeconds - (timer.totalPausedTime || 0));
        await timer.update({ endTime: mergeNow, duration: totalDuration, isActive: false }, { transaction });
      }

      const [movedEntriesCount] = await TimeEntry.update(
        { ticketId: targetTicket.id },
        { where: { ticketId: sourceTicket.id }, transaction }
      );
      mergedInfo.movedTimeTracking += movedEntriesCount || 0;

      // Mover transações de horas
      const hoursTransactions = await HoursTransaction.findAll({
        where: { ticketId: sourceTicket.id },
        transaction
      });
      for (const ht of hoursTransactions) {
        await ht.update({ ticketId: targetTicket.id }, { transaction });
        mergedInfo.movedTransactions++;
      }

      // Adicionar comentário de fusão no ticket de origem (com autor polimórfico)
      await Comment.create({
        ticketId: sourceTicket.id,
        userId: req.user.id,
        authorType: 'organization',
        authorOrgUserId: req.user.id,
        organizationId: req.user.organizationId,
        content: `🔀 Este ticket foi mesclado com #${targetTicket.ticketNumber}`,
        isInternal: true,
        isPrivate: false
      }, { transaction });

      // Fechar ticket de origem com atualização de SLA
      await sourceTicket.update({
        status: 'fechado',
        closedAt: mergeNow,
        metadata: applySlaPauseTransition(sourceTicket.metadata, sourceTicket.status, 'fechado', mergeNow)
      }, { transaction });

      await logTicketChange(sourceTicket.id, req.user.id, {
        action: 'merged',
        field: 'status',
        oldValue: sourceTicket.status,
        newValue: 'fechado',
        description: `Mesclado com #${targetTicket.ticketNumber}`
      }, transaction);
    }

    // Adicionar comentário no ticket de destino (com autor polimórfico)
    const mergedList = mergedInfo.mergedTickets.map(num => `#${num}`).join(', ');
    await Comment.create({
      ticketId: targetTicket.id,
      userId: req.user.id,
      authorType: 'organization',
      authorOrgUserId: req.user.id,
      organizationId: req.user.organizationId,
      content: `🔀 Tickets mesclados: ${mergedList}\n\n` +
               `📊 Resumo da fusão:\n` +
               `- ${mergedInfo.movedComments} comentário(s)\n` +
               `- ${mergedInfo.movedAttachments} anexo(s)\n` +
               `- ${mergedInfo.movedTags} tag(s)\n` +
               `- ${mergedInfo.movedTimeTracking} registro(s) de tempo\n` +
               `- ${mergedInfo.movedTransactions} transação(ões) de horas`,
      isInternal: true,
      isPrivate: false
    }, { transaction });

    await logTicketChange(targetTicket.id, req.user.id, {
      action: 'merged',
      field: 'merge',
      oldValue: null,
      newValue: mergedInfo.mergedTickets,
      description: `Recebeu fusão de ${mergedList}`
    }, transaction);

    await transaction.commit();

    logger.info(`Tickets mesclados: ${mergedList} -> #${targetTicket.ticketNumber} por ${req.user.name}`);

    res.json({
      success: true,
      message: `${sourceTickets.length} ticket(s) mesclado(s) com sucesso`,
      mergeInfo: mergedInfo
    });

  } catch (error) {
    await transaction.rollback();
    logger.error('Erro ao mesclar tickets:', error);
    next(error);
  }
};

// Listar possíveis duplicatas (baseado em similaridade)
export const findDuplicates = async (req, res, next) => {
  try {
    const { ticketId } = req.params;

    const ticket = await Ticket.findOne({
      where: {
        id: ticketId,
        organizationId: req.user.organizationId
      }
    });

    if (!ticket) {
      return res.status(404).json({ error: 'Ticket não encontrado' });
    }

    // Buscar tickets similares (mesmo solicitante polimórfico, período próximo, apenas status válidos no ENUM)
    const requesterFilter = {};
    if (ticket.requesterClientUserId) {
      requesterFilter.requesterClientUserId = ticket.requesterClientUserId;
    } else if (ticket.requesterOrgUserId) {
      requesterFilter.requesterOrgUserId = ticket.requesterOrgUserId;
    } else if (ticket.requesterId) {
      requesterFilter.requesterId = ticket.requesterId;
    } else if (ticket.clientId) {
      requesterFilter.clientId = ticket.clientId;
    }

    const similarTickets = await Ticket.findAll({
      where: {
        organizationId: req.user.organizationId,
        id: { [Op.ne]: ticketId },
        ...requesterFilter,
        status: { [Op.notIn]: ['fechado'] },
        createdAt: {
          [Op.gte]: new Date(ticket.createdAt.getTime() - 7 * 24 * 60 * 60 * 1000), // últimos 7 dias
          [Op.lte]: new Date(ticket.createdAt.getTime() + 7 * 24 * 60 * 60 * 1000)
        }
      },
      include: [
        { model: User, as: 'requester', attributes: ['id', 'name'] },
        { model: OrganizationUser, as: 'assignee', attributes: ['id', 'name'] }
      ],
      limit: 10,
      order: [['createdAt', 'DESC']]
    });

    res.json({
      success: true,
      possibleDuplicates: similarTickets
    });

  } catch (error) {
    next(error);
  }
};

export default {
  mergeTickets,
  findDuplicates
};
