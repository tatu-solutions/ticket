import { Op } from 'sequelize';
import TicketHistory from './ticketHistoryModel.js';
import { User, OrganizationUser, ClientUser, Department, Direction, Section, CatalogCategory } from '../models/index.js';

const findAnyUserById = async (id) => {
  if (!id) return null;
  const orgUser = await OrganizationUser.findByPk(id, { attributes: ['id', 'name', 'email'] });
  if (orgUser) return orgUser;
  const clientUser = await ClientUser.findByPk(id, { attributes: ['id', 'name', 'email'] });
  if (clientUser) return clientUser;
  return User.findByPk(id, { attributes: ['id', 'name', 'email'] });
};

const serializeHistoryValue = (value) => {
  if (value === undefined || value === null) return null;
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
};

/**
 * Registra uma mudança no histórico do ticket
 */
export const logTicketChange = async (ticketId, userId, changeData, transaction = null) => {
  const { action, field, oldValue, newValue, description } = changeData;

  try {
    await TicketHistory.create({
      ticketId,
      userId,
      action,
      field,
      oldValue: serializeHistoryValue(oldValue),
      newValue: serializeHistoryValue(newValue),
      description
    }, { transaction });
  } catch (error) {
    console.error('Erro ao registrar histórico:', error);
    // Se estiver dentro de transação PostgreSQL, propagar para evitar 25P02 silencioso no commit
    if (transaction) {
      throw error;
    }
  }
};

/**
 * Cria descrição legível para mudanças
 */
export const createChangeDescription = async (field, oldValue, newValue, models = {}) => {
  const descriptions = {
    status: (old, newVal) => `Status alterado de "${old}" para "${newVal}"`,
    priority: (old, newVal) => `Prioridade alterada de "${old}" para "${newVal}"`,
    internalPriority: (old, newVal) => `Prioridade interna alterada de "${old || 'Não definida'}" para "${newVal}"`,
    resolutionStatus: (old, newVal) => {
      const labels = {
        pendente: 'Pendente',
        em_analise: 'Em Análise',
        aguardando_terceiro: 'Aguardando Terceiro',
        solucao_proposta: 'Solução Proposta',
        resolvido: 'Resolvido',
        nao_resolvido: 'Não Resolvido',
        workaround: 'Workaround Aplicado'
      };
      return `Estado de resolução alterado de "${labels[old] || old || 'Não definido'}" para "${labels[newVal] || newVal}"`;
    },
    assigneeId: async (old, newVal) => {
      // Se ambos são null/undefined, não houve mudança real
      if (!old && !newVal) {
        return 'Ticket não atribuído';
      }
      
      const oldUser = old ? await findAnyUserById(old) : null;
      const newUser = newVal ? await findAnyUserById(newVal) : null;
      
      // Se está removendo atribuição
      if (old && !newVal) {
        return `Atribuição removida (era: ${oldUser?.name || 'Desconhecido'})`;
      }
      
      // Se está atribuindo pela primeira vez
      if (!old && newVal) {
        return `Atribuído para ${newUser?.name || 'Desconhecido'}`;
      }
      
      // Se está mudando de um usuário para outro
      return `Atribuído de "${oldUser?.name || 'Não atribuído'}" para "${newUser?.name || 'Não atribuído'}"`;
    },
    departmentId: async (old, newVal) => {
      const oldDept = old ? await Department.findByPk(old, { attributes: ['name'] }) : null;
      const newDept = newVal ? await Department.findByPk(newVal, { attributes: ['name'] }) : null;
      return `Departamento alterado de "${oldDept?.name || 'Não definido'}" para "${newDept?.name || 'Não definido'}"`;
    },
    directionId: async (old, newVal) => {
      const oldDir = old ? await Direction.findByPk(old, { attributes: ['name'] }) : null;
      const newDir = newVal ? await Direction.findByPk(newVal, { attributes: ['name'] }) : null;
      return `Direção alterada de "${oldDir?.name || 'Não definida'}" para "${newDir?.name || 'Não definida'}"`;
    },
    sectionId: async (old, newVal) => {
      const oldSec = old ? await Section.findByPk(old, { attributes: ['name'] }) : null;
      const newSec = newVal ? await Section.findByPk(newVal, { attributes: ['name'] }) : null;
      return `Seção alterada de "${oldSec?.name || 'Não definida'}" para "${newSec?.name || 'Não definida'}"`;
    },
    catalogCategoryId: async (old, newVal) => {
      const oldCat = old ? await CatalogCategory.findByPk(old, { attributes: ['name'] }) : null;
      const newCat = newVal ? await CatalogCategory.findByPk(newVal, { attributes: ['name'] }) : null;
      return `Categoria alterada de "${oldCat?.name || 'Não definida'}" para "${newCat?.name || 'Não definida'}"`;
    },
    type: (old, newVal) => `Tipo alterado de "${old}" para "${newVal}"`,
    subject: (old, newVal) => `Assunto alterado`,
    description: (old, newVal) => `Descrição alterada`
  };

  const descriptionFn = descriptions[field];
  if (!descriptionFn) {
    return `${field} alterado`;
  }

  if (typeof descriptionFn === 'function') {
    const result = descriptionFn(oldValue, newValue);
    return result instanceof Promise ? await result : result;
  }

  return descriptionFn;
};

/**
 * Obtém histórico completo de um ticket
 */
export const getTicketHistory = async (ticketId, options = {}) => {
  const { limit = 100, offset = 0, action = null } = options;

  const where = { ticketId };
  if (action) {
    where.action = action;
  }

  const history = await TicketHistory.findAll({
    attributes: ['id', 'ticketId', 'userId', 'action', 'field', 'oldValue', 'newValue', 'description', 'createdAt'],
    where,
    order: [['created_at', 'DESC']],
    limit,
    offset
  });

  // Enriquecer cada entrada com o autor real (polimórfico: OrgUser, ClientUser ou User)
  const userIds = [...new Set(history.map((h) => h.userId).filter(Boolean))];
  if (userIds.length === 0) return history;

  const [orgUsers, clientUsers, legacyUsers] = await Promise.all([
    OrganizationUser.findAll({ where: { id: { [Op.in]: userIds } }, attributes: ['id', 'name', 'email'] }),
    ClientUser.findAll({ where: { id: { [Op.in]: userIds } }, attributes: ['id', 'name', 'email'] }),
    User.findAll({ where: { id: { [Op.in]: userIds } }, attributes: ['id', 'name', 'email'] })
  ]);

  const userMap = new Map();
  for (const u of legacyUsers) userMap.set(u.id, { id: u.id, name: u.name, email: u.email });
  for (const u of clientUsers) userMap.set(u.id, { id: u.id, name: u.name, email: u.email });
  for (const u of orgUsers) userMap.set(u.id, { id: u.id, name: u.name, email: u.email });

  return history.map((entry) => {
    const plain = entry.toJSON ? entry.toJSON() : { ...entry };
    plain.user = plain.userId ? (userMap.get(plain.userId) || null) : null;
    return plain;
  });
};

/**
 * Compara valores antigos e novos de um ticket e registra mudanças
 */
export const trackTicketChanges = async (oldTicket, newTicket, userId, transaction = null) => {
  const fieldsToTrack = [
    'status',
    'priority',
    'internalPriority',
    'resolutionStatus',
    'assigneeId',
    'departmentId',
    'directionId',
    'sectionId',
    'catalogCategoryId',
    'type',
    'subject',
    'description'
  ];

  for (const field of fieldsToTrack) {
    const oldValue = oldTicket[field];
    const newValue = newTicket[field];

    // Verificar se houve mudança real
    // Considerar null e undefined como equivalentes
    const oldNormalized = oldValue === null || oldValue === undefined ? null : oldValue;
    const newNormalized = newValue === null || newValue === undefined ? null : newValue;

    if (oldNormalized !== newNormalized && newValue !== undefined) {
      const description = await createChangeDescription(field, oldValue, newValue);

      await logTicketChange(
        oldTicket.id,
        userId,
        {
          action: 'updated',
          field,
          oldValue,
          newValue,
          description
        },
        transaction
      );
    }
  }
};

export default {
  logTicketChange,
  createChangeDescription,
  getTicketHistory,
  trackTicketChanges
};
