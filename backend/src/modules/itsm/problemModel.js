import { DataTypes } from 'sequelize';
import { sequelize } from '../../config/database.js';

export const VALID_PROBLEM_STATUSES = ['open', 'investigating', 'known_error', 'resolved', 'closed'];
export const VALID_PROBLEM_PRIORITIES = ['low', 'medium', 'high', 'critical'];

export const ItilProblem = sequelize.define('ItilProblem', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  organizationId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'organization_id',
    references: {
      model: 'organizations',
      key: 'id'
    }
  },
  problemNumber: {
    type: DataTypes.STRING(30),
    allowNull: false,
    field: 'problem_number'
  },
  title: {
    type: DataTypes.STRING(255),
    allowNull: false,
    validate: {
      notEmpty: true,
      len: [3, 255]
    }
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  status: {
    type: DataTypes.STRING(30),
    allowNull: false,
    defaultValue: 'open',
    validate: {
      isIn: [VALID_PROBLEM_STATUSES]
    }
  },
  priority: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'medium',
    validate: {
      isIn: [VALID_PROBLEM_PRIORITIES]
    }
  },
  category: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  rootCause: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'root_cause'
  },
  workaround: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  permanentFix: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'permanent_fix'
  },
  assigneeId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'assignee_id'
  },
  knownErrorArticleId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'known_error_article_id'
  },
  resolvedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'resolved_at'
  },
  createdBy: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'created_by'
  }
}, {
  tableName: 'itil_problems',
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['organization_id'] },
    { fields: ['status'] },
    { fields: ['organization_id', 'problem_number'], unique: true }
  ]
});

export const ItilProblemTicket = sequelize.define('ItilProblemTicket', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  organizationId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'organization_id'
  },
  problemId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'problem_id',
    references: {
      model: 'itil_problems',
      key: 'id'
    },
    onDelete: 'CASCADE'
  },
  ticketId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'ticket_id',
    references: {
      model: 'tickets',
      key: 'id'
    },
    onDelete: 'CASCADE'
  },
  linkedBy: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'linked_by'
  }
}, {
  tableName: 'itil_problem_tickets',
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['problem_id'] },
    { fields: ['ticket_id'] },
    { fields: ['problem_id', 'ticket_id'], unique: true }
  ]
});

export default { ItilProblem, ItilProblemTicket };
