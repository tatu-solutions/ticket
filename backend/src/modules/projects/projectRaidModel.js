import { DataTypes } from 'sequelize';
import { sequelize } from '../../config/database.js';

export const VALID_RAID_TYPES = ['risk', 'assumption', 'issue', 'dependency', 'decision'];
export const VALID_RAID_STATUSES = ['open', 'mitigating', 'monitoring', 'resolved', 'closed'];

const ProjectRaidItem = sequelize.define('ProjectRaidItem', {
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
  type: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'risk',
    validate: {
      isIn: [VALID_RAID_TYPES]
    }
  },
  title: {
    type: DataTypes.STRING(255),
    allowNull: false,
    validate: {
      notEmpty: true,
      len: [1, 255]
    }
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  probability: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 3,
    validate: {
      min: 1,
      max: 5
    }
  },
  impact: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 3,
    validate: {
      min: 1,
      max: 5
    }
  },
  score: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 9
  },
  status: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'open',
    validate: {
      isIn: [VALID_RAID_STATUSES]
    }
  },
  mitigationPlan: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'mitigation_plan'
  },
  contingencyPlan: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'contingency_plan'
  },
  ownerId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'owner_id'
  },
  dueDate: {
    type: DataTypes.DATEONLY,
    allowNull: true,
    field: 'due_date'
  },
  clientVisible: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    field: 'client_visible'
  },
  createdBy: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'created_by'
  }
}, {
  tableName: 'project_raid_items',
  timestamps: true,
  underscored: true,
  hooks: {
    beforeValidate: (item) => {
      const p = Math.min(Math.max(parseInt(item.probability ?? 3, 10) || 3, 1), 5);
      const i = Math.min(Math.max(parseInt(item.impact ?? 3, 10) || 3, 1), 5);
      item.probability = p;
      item.impact = i;
      item.score = p * i;
    }
  },
  indexes: [
    { fields: ['project_id'] },
    { fields: ['organization_id'] },
    { fields: ['type'] },
    { fields: ['status'] }
  ]
});

export default ProjectRaidItem;
