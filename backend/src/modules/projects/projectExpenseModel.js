import { DataTypes } from 'sequelize';
import { sequelize } from '../../config/database.js';

export const VALID_EXPENSE_CATEGORIES = ['labor', 'software', 'hardware', 'vendor', 'travel', 'other'];
export const VALID_EXPENSE_STATUSES = ['planned', 'committed', 'paid'];

const ProjectExpense = sequelize.define('ProjectExpense', {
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
  projectId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'project_id',
    references: {
      model: 'projects',
      key: 'id'
    },
    onDelete: 'CASCADE'
  },
  category: {
    type: DataTypes.STRING(30),
    allowNull: false,
    defaultValue: 'other',
    validate: {
      isIn: [VALID_EXPENSE_CATEGORIES]
    }
  },
  description: {
    type: DataTypes.STRING(255),
    allowNull: false,
    validate: {
      notEmpty: true,
      len: [1, 255]
    }
  },
  amount: {
    type: DataTypes.DECIMAL(14, 2),
    allowNull: false,
    defaultValue: 0,
    validate: {
      min: 0
    }
  },
  expenseDate: {
    type: DataTypes.DATEONLY,
    allowNull: true,
    field: 'expense_date'
  },
  status: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'paid',
    validate: {
      isIn: [VALID_EXPENSE_STATUSES]
    }
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  createdBy: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'created_by'
  }
}, {
  tableName: 'project_expenses',
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['project_id'] },
    { fields: ['organization_id'] },
    { fields: ['category'] },
    { fields: ['status'] }
  ]
});

export default ProjectExpense;
