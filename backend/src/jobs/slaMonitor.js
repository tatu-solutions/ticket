import cron from 'node-cron';
import { Op } from 'sequelize';
import { sequelize } from '../config/database.js';
import { Ticket, SLA, User, Organization, ClientUser, OrganizationUser } from '../modules/models/index.js';
import logger from '../config/logger.js';
import { computeEffectiveBusinessHours, normalizePriorityKey } from '../utils/slaPauseHelper.js';
import emailProcessor from '../services/emailProcessor.js';
import { getIO } from '../socket/index.js';

const SLA_STAGE_RANK = {
  ok: 0,
  attention: 1,
  warning: 2,
  critical: 3,
  violated: 4
};

/**
 * Progressão estritamente monotónica dos alertas de SLA.
 * Nunca regride um estágio já notificado (elimina loop infinito violated <-> critical).
 */
export const resolveNextSlaAlertStage = (percentageElapsed, currentStatus = 'ok') => {
  const pct = Number(percentageElapsed) || 0;
  let target = 'ok';
  if (pct >= 100) target = 'violated';
  else if (pct >= 90) target = 'critical';
  else if (pct >= 75) target = 'warning';
  else if (pct >= 50) target = 'attention';

  const currentRank = SLA_STAGE_RANK[currentStatus] ?? 0;
  const targetRank = SLA_STAGE_RANK[target] ?? 0;

  return targetRank > currentRank ? target : null;
};

class SLAMonitor {
  constructor() {
    this.job = null;
    this.businessHours = {
      start: 9, // 9:00
      end: 18,  // 18:00
      workDays: [1, 2, 3, 4, 5] // Segunda a Sexta
    };
    this.holidays = []; // Carregar de configuração ou API
    this.escalationRules = [];
  }

  async start() {
    try {
      // Executar a cada 5 minutos
      this.job = cron.schedule('*/5 * * * *', async () => {
        await this.checkSLAViolations();
      });

      // Carregar regras de escalação
      await this.loadEscalationRules();

      logger.info('⏰ Monitor de SLA iniciado (executa a cada 5 minutos)');

      // Executar verificação inicial
      await this.checkSLAViolations();
    } catch (error) {
      logger.error('Erro ao iniciar monitor de SLA:', error);
    }
  }

  async stop() {
    if (this.job) {
      this.job.stop();
      logger.info('⏰ Monitor de SLA parado');
    }
  }

  async checkSLAViolations() {
    try {
      const tickets = await Ticket.findAll({
        where: {
          status: {
            // Pausar contagem de SLA quando o ticket está fechado, resolvido, aguardando resposta do cliente ou aguardando aprovação
            [Op.notIn]: ['fechado', 'resolvido', 'aguardando_cliente', 'aguardando_aprovacao']
          }
        },
        include: [
          {
            model: Organization,
            as: 'organization',
            attributes: ['id', 'settings'],
            required: false
          },
          {
            model: SLA,
            as: 'sla'
          },
          {
            model: OrganizationUser, // Assignee is always OrganizationUser
            as: 'assignee'
          },
          // Polymorphic Requester
          {
            model: User,
            as: 'requesterUser',
            required: false
          },
          {
            model: OrganizationUser,
            as: 'requesterOrgUser',
            required: false
          },
          {
            model: ClientUser,
            as: 'requesterClientUser',
            required: false
          }
        ]
      });

      logger.info(`🔍 Verificando SLA de ${tickets.length} tickets ativos`);

      for (const ticket of tickets) {
        // Normalize requester for polymorphic associations
        const ticketData = ticket.toJSON();
        let requester = null;
        switch (ticketData.requesterType) {
          case 'provider': requester = ticketData.requesterUser; break;
          case 'organization': requester = ticketData.requesterOrgUser; break;
          case 'client': requester = ticketData.requesterClientUser; break;
        }
        ticket.requester = requester; // Attach normalized requester to model instance (virtual-ish)

        await this.checkTicketSLA(ticket);
      }
    } catch (error) {
      // Tabela client_users é ESSENCIAL - erro deve ser tratado como crítico
      if (error.message?.includes('client_users') && error.original?.code === '42P01') {
        logger.error('❌ ERRO CRÍTICO: Tabela client_users não existe! Sistema SaaS multi-nível incompleto.');
        logger.error('Execute: PGPASSWORD=postgres psql -h localhost -U postgres -d tatuticket -f backend/migrations/20251104000003-create-client-users-table.sql');
        throw error;
      }
      logger.error('Erro ao verificar violações de SLA:', error);
      throw error;
    }
  }

  async checkTicketSLA(ticket) {
    try {
      if (!ticket.sla) {
        // Atribuir SLA padrão baseado na prioridade
        await this.assignDefaultSLA(ticket);
        return;
      }

      const now = new Date();
      const createdAt = new Date(ticket.createdAt);

      // Calcular tempo decorrido em horas úteis descontando pausas reais (aguardando_aprovacao / aguardando_cliente)
      const orgBusinessHours = ticket.organization?.settings?.businessHours || null;
      const prevMeta = (ticket.metadata && typeof ticket.metadata === 'object') ? ticket.metadata : {};
      const prevSlaState = (prevMeta.slaState && typeof prevMeta.slaState === 'object') ? prevMeta.slaState : {};
      const businessHoursElapsed = computeEffectiveBusinessHours(
        createdAt,
        now,
        prevSlaState,
        (s, e, cfg) => this.calculateBusinessHours(s, e, cfg),
        orgBusinessHours
      );

      // Persistir tempo decorrido no metadata.slaState (coluna real JSONB do modelo Ticket)
      const updatedMeta = {
        ...prevMeta,
        slaState: {
          ...prevSlaState,
          timeElapsed: Math.round(businessHoursElapsed * 100) / 100
        }
      };
      ticket.metadata = updatedMeta;
      await ticket.update({ metadata: updatedMeta }, { silent: true });

      // Verificar SLA de primeira resposta
      if (!ticket.firstResponseAt) {
        await this.checkResponseTimeSLA(ticket, businessHoursElapsed);
      }

      // Verificar SLA de resolução
      await this.checkResolutionTimeSLA(ticket, businessHoursElapsed);

    } catch (error) {
      logger.error(`Erro ao verificar SLA do ticket #${ticket.ticketNumber}:`, error);
    }
  }

  async assignDefaultSLA(ticket) {
    const defaultSLA = await SLA.findOne({
      where: {
        organizationId: ticket.organizationId,
        priority: ticket.priority,
        isActive: true
      }
    });

    if (defaultSLA) {
      await ticket.update({ slaId: defaultSLA.id });
      logger.info(`📋 SLA padrão atribuído ao ticket #${ticket.ticketNumber}`);
    }
  }

  resolveSlaHours(sla, type) {
    if (!sla) return 0;
    if (type === 'response') {
      if (sla.responseTimeMinutes != null && Number(sla.responseTimeMinutes) > 0) {
        return Number(sla.responseTimeMinutes) / 60;
      }
      return Number(sla.responseTime) > 0 ? Number(sla.responseTime) : 0;
    }
    if (sla.resolutionTimeMinutes != null && Number(sla.resolutionTimeMinutes) > 0) {
      return Number(sla.resolutionTimeMinutes) / 60;
    }
    return Number(sla.resolutionTime) > 0 ? Number(sla.resolutionTime) : 0;
  }

  getTicketSlaStage(ticket, type) {
    const slaState = ticket?.metadata?.slaState || {};
    if (type === 'response') {
      return slaState.responseStatus || ticket?.slaResponseStatus || 'ok';
    }
    return slaState.resolutionStatus || ticket?.slaResolutionStatus || 'ok';
  }

  async persistTicketSlaStage(ticket, type, nextStage) {
    const prevMeta = (ticket.metadata && typeof ticket.metadata === 'object') ? ticket.metadata : {};
    const prevSlaState = (prevMeta.slaState && typeof prevMeta.slaState === 'object') ? prevMeta.slaState : {};
    const nowIso = new Date().toISOString();

    const nextSlaState = { ...prevSlaState };
    if (type === 'response') {
      nextSlaState.responseStatus = nextStage;
      if (nextStage === 'violated') nextSlaState.responseViolatedAt = nowIso;
    } else {
      nextSlaState.resolutionStatus = nextStage;
      if (nextStage === 'violated') nextSlaState.resolutionViolatedAt = nowIso;
    }

    const nextMeta = { ...prevMeta, slaState: nextSlaState };
    ticket.metadata = nextMeta;

    const payload = { metadata: nextMeta };
    if (nextStage === 'violated') {
      payload.slaBreached = true;
      ticket.slaBreached = true;
    }
    await ticket.update(payload, { silent: true });
  }

  async checkResponseTimeSLA(ticket, hoursElapsed) {
    const responseTime = this.resolveSlaHours(ticket.sla, 'response');
    if (!responseTime || responseTime <= 0) return;
    const percentageElapsed = (hoursElapsed / responseTime) * 100;
    const currentStage = this.getTicketSlaStage(ticket, 'response');
    const nextStage = resolveNextSlaAlertStage(percentageElapsed, currentStage);
    if (!nextStage) return;

    if (nextStage === 'violated') {
      await this.handleSLAViolation(ticket, 'response');
    } else if (nextStage === 'critical') {
      await this.persistTicketSlaStage(ticket, 'response', 'critical');
      await this.sendSLAWarning(ticket, 'response', 90);
    } else if (nextStage === 'warning') {
      await this.persistTicketSlaStage(ticket, 'response', 'warning');
      await this.sendSLAWarning(ticket, 'response', 75);
    } else if (nextStage === 'attention') {
      await this.persistTicketSlaStage(ticket, 'response', 'attention');
    }
  }

  async checkResolutionTimeSLA(ticket, hoursElapsed) {
    const resolutionTime = this.resolveSlaHours(ticket.sla, 'resolution');
    if (!resolutionTime || resolutionTime <= 0) return;
    const percentageElapsed = (hoursElapsed / resolutionTime) * 100;
    const currentStage = this.getTicketSlaStage(ticket, 'resolution');
    const nextStage = resolveNextSlaAlertStage(percentageElapsed, currentStage);
    if (!nextStage) return;

    if (nextStage === 'violated') {
      await this.handleSLAViolation(ticket, 'resolution');
    } else if (nextStage === 'critical') {
      await this.persistTicketSlaStage(ticket, 'resolution', 'critical');
      await this.sendSLAWarning(ticket, 'resolution', 90);
    } else if (nextStage === 'warning') {
      await this.persistTicketSlaStage(ticket, 'resolution', 'warning');
      await this.sendSLAWarning(ticket, 'resolution', 75);
    } else if (nextStage === 'attention') {
      await this.persistTicketSlaStage(ticket, 'resolution', 'attention');
    }
  }

  async handleSLAViolation(ticket, type) {
    logger.warn(`⚠️ SLA violado: Ticket #${ticket.ticketNumber} - ${type}`);

    // Persistir PRIMEIRO na BD antes de enviar notificações (evita reenvio se email falhar)
    await this.persistTicketSlaStage(ticket, type, 'violated');

    // Executar escalação
    await this.escalateTicket(ticket, type);

    // Notificar via WebSocket
    const io = getIO();
    if (io) {
      io.to(`org_${ticket.organizationId}`).emit('sla:violated', {
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        type: type,
        priority: ticket.priority
      });
    }

    // Enviar notificações
    await this.sendViolationNotifications(ticket, type);
  }

  async escalateTicket(ticket, violationType) {
    const rule = this.findEscalationRule(ticket.priority, violationType);

    if (!rule) {
      logger.info(`Sem regra de escalação para ticket #${ticket.ticketNumber}`);
      return;
    }

    // Aplicar escalação
    const updates = {};

    // Aumentar prioridade
    if (rule.increasePriority) {
      updates.priority = this.getNextPriority(ticket.priority);
    }

    // Reatribuir para supervisor/gerente
    if (rule.reassignTo === 'supervisor' && ticket.assignee) {
      const supervisor = await this.findSupervisor(ticket.assignee, ticket.organizationId);
      if (supervisor) {
        updates.assigneeId = supervisor.id;
      }
    } else if (rule.reassignTo === 'manager') {
      const manager = await this.findManager(ticket);
      if (manager) {
        updates.assigneeId = manager.id;
      }
    }

    // Adicionar tags de escalação
    const currentTags = ticket.tags || [];
    updates.tags = [...currentTags, 'sla-violated', `escalated-${violationType}`];

    await ticket.update(updates);

    // Registrar escalação
    await this.logEscalation(ticket, violationType, rule);

    logger.info(`📈 Ticket #${ticket.ticketNumber} escalado: ${JSON.stringify(updates)}`);
  }

  findEscalationRule(priority, violationType) {
    return this.escalationRules.find(rule =>
      rule.priority === priority &&
      rule.violationType === violationType
    );
  }

  async loadEscalationRules() {
    // Por enquanto, regras hardcoded. Futuramente, carregar do banco
    this.escalationRules = [
      {
        priority: 'baixa',
        violationType: 'response',
        increasePriority: true,
        reassignTo: null,
        notifyManagement: false
      },
      {
        priority: 'media',
        violationType: 'response',
        increasePriority: true,
        reassignTo: 'supervisor',
        notifyManagement: false
      },
      {
        priority: 'alta',
        violationType: 'response',
        increasePriority: true,
        reassignTo: 'manager',
        notifyManagement: true
      },
      {
        priority: 'urgente',
        violationType: 'response',
        increasePriority: false, // Já está no máximo
        reassignTo: 'manager',
        notifyManagement: true
      },
      {
        priority: 'critica',
        violationType: 'response',
        increasePriority: false,
        reassignTo: 'manager',
        notifyManagement: true
      },
      {
        priority: 'baixa',
        violationType: 'resolution',
        increasePriority: true,
        reassignTo: 'supervisor',
        notifyManagement: false
      },
      {
        priority: 'media',
        violationType: 'resolution',
        increasePriority: true,
        reassignTo: 'manager',
        notifyManagement: true
      },
      {
        priority: 'alta',
        violationType: 'resolution',
        increasePriority: true,
        reassignTo: 'manager',
        notifyManagement: true
      },
      {
        priority: 'urgente',
        violationType: 'resolution',
        increasePriority: false,
        reassignTo: 'manager',
        notifyManagement: true
      },
      {
        priority: 'critica',
        violationType: 'resolution',
        increasePriority: false,
        reassignTo: 'manager',
        notifyManagement: true
      }
    ];
  }

  getNextPriority(currentPriority) {
    const normalized = normalizePriorityKey(currentPriority) || currentPriority;
    const priorities = ['baixa', 'media', 'alta', 'urgente', 'critica'];
    const currentIndex = priorities.indexOf(normalized);

    if (currentIndex >= 0 && currentIndex < priorities.length - 1) {
      return priorities[currentIndex + 1];
    }

    return normalized; // Já está no máximo
  }

  async findSupervisor(user, organizationId = null) {
    // Buscar supervisor do departamento na tabela organization_users (isolado por organização)
    const where = {
      role: { [Op.in]: ['org-admin', 'org-manager', 'supervisor'] },
      isActive: true
    };
    const orgId = organizationId || user?.organizationId;
    if (orgId) where.organizationId = orgId;
    if (user?.departmentId) where.departmentId = user.departmentId;

    const supervisor = await OrganizationUser.findOne({
      where,
      order: [['createdAt', 'ASC']]
    });

    return supervisor;
  }

  async findManager(ticket) {
    // Buscar gerente da organização (tabela organization_users)
    const manager = await OrganizationUser.findOne({
      where: {
        organizationId: ticket.organizationId,
        role: 'org-admin',
        isActive: true
      },
      order: [['createdAt', 'ASC']]
    });

    return manager;
  }

  async logEscalation(ticket, violationType, rule) {
    // Criar registro de auditoria
    logger.info(`📝 Escalação registrada: Ticket #${ticket.ticketNumber}, Tipo: ${violationType}`);

    // TODO: Criar modelo de auditoria de escalação
    // await EscalationLog.create({
    //   ticketId: ticket.id,
    //   violationType,
    //   rule: JSON.stringify(rule),
    //   timestamp: new Date()
    // });
  }

  async sendSLAWarning(ticket, type, percentage) {
    logger.info(`⚠️ Aviso SLA ${percentage}%: Ticket #${ticket.ticketNumber} - ${type}`);

    // Notificar agente responsável
    if (ticket.assignee?.email) {
      await emailProcessor.sendTicketUpdate(
        ticket,
        {
          slaWarning: {
            type,
            percentage,
            timeRemaining: this.calculateTimeRemaining(ticket, type)
          }
        },
        ticket.assignee.email,
        { recipientType: 'organization', recipientName: ticket.assignee.name || '' }
      );
    }

    // Notificar via WebSocket
    const io = getIO();
    if (io) {
      io.to(`org_${ticket.organizationId}`).emit('sla:warning', {
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        type: type,
        percentage: percentage,
        priority: ticket.priority
      });
    }

    import('../modules/itsm/omnichannelService.js')
      .then(({ dispatchOmnichannelEvent }) =>
        dispatchOmnichannelEvent({
          organizationId: ticket.organizationId,
          event: 'sla.warning',
          data: {
            ticketNumber: ticket.ticketNumber,
            Assunto: ticket.subject,
            Tipo: type === 'response' ? '1ª Resposta' : 'Resolução',
            Consumido: `${percentage}%`,
            Prioridade: ticket.priority
          }
        })
      )
      .catch(() => {});
  }

  async sendViolationNotifications(ticket, type) {
    const recipientsMap = new Map();

    // Adicionar agente responsável
    if (ticket.assignee?.email) {
      recipientsMap.set(ticket.assignee.email.toLowerCase(), {
        email: ticket.assignee.email,
        name: ticket.assignee.name || ''
      });
    }

    // Adicionar gerentes se necessário
    const rule = this.findEscalationRule(ticket.priority, type);
    if (rule?.notifyManagement) {
      const managers = await OrganizationUser.findAll({
        where: {
          organizationId: ticket.organizationId,
          role: 'org-admin',
          isActive: true
        }
      });

      managers.forEach(manager => {
        if (manager.email) {
          const key = manager.email.toLowerCase();
          if (!recipientsMap.has(key)) {
            recipientsMap.set(key, { email: manager.email, name: manager.name || '' });
          }
        }
      });
    }

    // Enviar notificações (sem duplicar caso o agente seja também org-admin)
    for (const recipient of recipientsMap.values()) {
      await emailProcessor.sendTicketUpdate(
        ticket,
        {
          slaViolation: {
            type,
            violatedAt: new Date()
          }
        },
        recipient.email,
        { recipientType: 'organization', recipientName: recipient.name }
      );
    }

    import('../modules/itsm/omnichannelService.js')
      .then(({ dispatchOmnichannelEvent }) =>
        dispatchOmnichannelEvent({
          organizationId: ticket.organizationId,
          event: 'sla.violated',
          data: {
            ticketNumber: ticket.ticketNumber,
            Assunto: ticket.subject,
            Tipo: type === 'response' ? '1ª Resposta' : 'Resolução',
            Prioridade: ticket.priority
          }
        })
      )
      .catch(() => {});
  }

  calculateBusinessHours(startDate, endDate, customBusinessHours = null) {
    const normalizedHolidays = (Array.isArray(customBusinessHours?.holidays)
      ? customBusinessHours.holidays
      : this.holidays
    ).map((h) => (typeof h === 'string' ? h.slice(0, 10) : String(h?.date || '').slice(0, 10))).filter(Boolean);

    const bh = {
      start: Number(customBusinessHours?.start ?? this.businessHours.start) || 9,
      end: Number(customBusinessHours?.end ?? this.businessHours.end) || 18,
      workDays: Array.isArray(customBusinessHours?.workDays) && customBusinessHours.workDays.length > 0
        ? customBusinessHours.workDays
        : this.businessHours.workDays,
      holidays: normalizedHolidays,
    };

    let totalHours = 0;
    let current = new Date(startDate);
    const end = new Date(endDate);

    while (current < end) {
      const dayOfWeek = current.getDay();
      if (bh.workDays.includes(dayOfWeek)) {
        const dateStr = current.toISOString().split('T')[0];
        if (!bh.holidays.includes(dateStr)) {
          const dayStart = new Date(current);
          dayStart.setHours(bh.start, 0, 0, 0);

          const dayEnd = new Date(current);
          dayEnd.setHours(bh.end, 0, 0, 0);

          const actualStart = dayStart > startDate ? dayStart : startDate;
          const actualEnd = dayEnd < end ? dayEnd : end;

          if (actualEnd > actualStart) {
            const hoursInDay = (actualEnd - actualStart) / (1000 * 60 * 60);
            totalHours += Math.max(0, hoursInDay);
          }
        }
      }

      current.setDate(current.getDate() + 1);
      current.setHours(0, 0, 0, 0);
    }

    return totalHours;
  }

  isHoliday(date) {
    // Verificar se a data está na lista de feriados
    const dateStr = date.toISOString().split('T')[0];
    return this.holidays.includes(dateStr);
  }

  calculateTimeRemaining(ticket, type) {
    const slaTime = this.resolveSlaHours(ticket?.sla, type);

    const elapsed = ticket?.metadata?.slaState?.timeElapsed ?? ticket?.slaTimeElapsed ?? 0;
    const remaining = Math.max(0, slaTime - elapsed);

    return {
      hours: Math.floor(remaining),
      minutes: Math.round((remaining % 1) * 60)
    };
  }

  async getStatistics() {
    const stats = await Ticket.findAll({
      attributes: [
        [sequelize.fn('COUNT', sequelize.col('id')), 'total'],
        [sequelize.fn('SUM', sequelize.literal("CASE WHEN metadata->'slaState'->>'responseStatus' = 'violated' THEN 1 ELSE 0 END")), 'responseViolations'],
        [sequelize.fn('SUM', sequelize.literal("CASE WHEN metadata->'slaState'->>'resolutionStatus' = 'violated' OR sla_breached = true THEN 1 ELSE 0 END")), 'resolutionViolations'],
        [sequelize.fn('AVG', sequelize.literal("NULLIF(metadata->'slaState'->>'timeElapsed', '')::numeric")), 'avgTimeElapsed']
      ],
      where: {
        createdAt: {
          [Op.gte]: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) // Últimos 30 dias
        }
      }
    });

    return stats[0];
  }
}

export default new SLAMonitor();
