import { DataTypes } from 'sequelize';
import { sequelize } from '../../config/database.js';

export const VALID_CHANGE_TYPES = ['standard', 'normal', 'emergency'];
export const VALID_CHANGE_STATUSES = [
  'draft',
  'submitted',
  'cab_review',
  'approved',
  'scheduled',
  'in_progress',
  'completed',
  'rolled_back',
  'rejected',
  'cancelled'
];
export const VALID_CHANGE_RISK_LEVELS = ['low', 'medium', 'high', 'critical'];
export const VALID_CHANGE_IMPACTS = ['low', 'medium', 'high', 'enterprise'];
export const VALID_CAB_DECISIONS = ['pending', 'approved', 'rejected'];
export const VALID_CHANGE_LINK_TYPES = ['ticket', 'problem'];

export const ItilChange = sequelize.define('ItilChange', {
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
  changeNumber: {
    type: DataTypes.STRING(30),
    allowNull: false,
    field: 'change_number'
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
  changeType: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'normal',
    field: 'change_type',
    validate: {
      isIn: [VALID_CHANGE_TYPES]
    }
  },
  status: {
    type: DataTypes.STRING(30),
    allowNull: false,
    defaultValue: 'draft',
    validate: {
      isIn: [VALID_CHANGE_STATUSES]
    }
  },
  priority: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'medium',
    validate: {
      isIn: [VALID_CHANGE_RISK_LEVELS]
    }
  },
  impact: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'medium',
    validate: {
      isIn: [VALID_CHANGE_IMPACTS]
    }
  },
  riskLevel: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'medium',
    field: 'risk_level',
    validate: {
      isIn: [VALID_CHANGE_RISK_LEVELS]
    }
  },
  riskScore: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 50,
    field: 'risk_score'
  },
  category: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  affectedServices: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'affected_services'
  },
  justification: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  implementationPlan: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'implementation_plan'
  },
  rollbackPlan: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'rollback_plan'
  },
  rollbackTested: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    field: 'rollback_tested'
  },
  hasDowntime: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    field: 'has_downtime'
  },
  expectedDowntimeMinutes: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    field: 'expected_downtime_minutes'
  },
  plannedStartAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'planned_start_at'
  },
  plannedEndAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'planned_end_at'
  },
  actualStartAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'actual_start_at'
  },
  actualEndAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'actual_end_at'
  },
  cabApprovalsRequired: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 1,
    field: 'cab_approvals_required',
    validate: {
      min: 0,
      max: 10
    }
  },
  postImplementationReview: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'post_implementation_review'
  },
  requesterId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'requester_id'
  },
  implementerId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'implementer_id'
  }
}, {
  tableName: 'itil_changes',
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['organization_id'] },
    { fields: ['status'] },
    { fields: ['change_type'] },
    { fields: ['planned_start_at', 'planned_end_at'] },
    { fields: ['organization_id', 'change_number'], unique: true }
  ]
});

export const ItilChangeApproval = sequelize.define('ItilChangeApproval', {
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
  changeId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'change_id',
    references: {
      model: 'itil_changes',
      key: 'id'
    },
    onDelete: 'CASCADE'
  },
  approverId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'approver_id'
  },
  roleLabel: {
    type: DataTypes.STRING(80),
    allowNull: true,
    defaultValue: 'Membro CAB',
    field: 'role_label'
  },
  decision: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'pending',
    validate: {
      isIn: [VALID_CAB_DECISIONS]
    }
  },
  comments: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  decidedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'decided_at'
  }
}, {
  tableName: 'itil_change_approvals',
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['change_id'] },
    { fields: ['approver_id'] },
    { fields: ['change_id', 'approver_id'], unique: true }
  ]
});

export const ItilChangeLink = sequelize.define('ItilChangeLink', {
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
  changeId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'change_id',
    references: {
      model: 'itil_changes',
      key: 'id'
    },
    onDelete: 'CASCADE'
  },
  targetType: {
    type: DataTypes.STRING(20),
    allowNull: false,
    field: 'target_type',
    validate: {
      isIn: [VALID_CHANGE_LINK_TYPES]
    }
  },
  ticketId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'ticket_id',
    references: {
      model: 'tickets',
      key: 'id'
    },
    onDelete: 'CASCADE'
  },
  problemId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'problem_id',
    references: {
      model: 'itil_problems',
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
  tableName: 'itil_change_links',
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['change_id'] },
    { fields: ['ticket_id'] },
    { fields: ['problem_id'] }
  ]
});

export default {
  ItilChange,
  ItilChangeApproval,
  ItilChangeLink
};
