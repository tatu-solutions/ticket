import { DataTypes } from 'sequelize';
import { sequelize } from '../../config/database.js';

export const VALID_SCHEDULED_REPORT_TYPES = [
  'tickets_summary',
  'sla_compliance',
  'agent_performance',
  'projects_status'
];
export const VALID_SCHEDULED_FREQUENCIES = ['daily', 'weekly', 'monthly'];

const ScheduledReport = sequelize.define('ScheduledReport', {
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
  name: {
    type: DataTypes.STRING(150),
    allowNull: false,
    validate: {
      notEmpty: true,
      len: [2, 150]
    }
  },
  reportType: {
    type: DataTypes.STRING(50),
    allowNull: false,
    defaultValue: 'tickets_summary',
    field: 'report_type',
    validate: {
      isIn: [VALID_SCHEDULED_REPORT_TYPES]
    }
  },
  frequency: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'weekly',
    validate: {
      isIn: [VALID_SCHEDULED_FREQUENCIES]
    }
  },
  dayOfWeek: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 1, // Segunda-feira
    field: 'day_of_week',
    validate: { min: 0, max: 6 }
  },
  dayOfMonth: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 1,
    field: 'day_of_month',
    validate: { min: 1, max: 28 }
  },
  sendHour: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 8,
    field: 'send_hour',
    validate: { min: 0, max: 23 }
  },
  recipients: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: []
  },
  isActive: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true,
    field: 'is_active'
  },
  lastRunAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'last_run_at'
  },
  nextRunAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'next_run_at'
  },
  lastError: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'last_error'
  },
  createdBy: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'created_by'
  }
}, {
  tableName: 'scheduled_reports',
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['organization_id'] },
    { fields: ['is_active', 'next_run_at'] }
  ]
});

export default ScheduledReport;
