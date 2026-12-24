import { DataTypes } from 'sequelize';
import { sequelize } from '../../config/database.js';

const TicketHistory = sequelize.define('TicketHistory', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  ticketId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'tickets',
      key: 'id'
    }
  },
  userId: {
    type: DataTypes.UUID,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  action: {
    type: DataTypes.ENUM(
      'created',
      'updated',
      'status_changed',
      'priority_changed',
      'assigned',
      'commented',
      'attachment_added',
      'tag_added',
      'tag_removed',
      'relationship_added',
      'relationship_removed',
      'approval',
      'rejection',
      'cancelled',
      'merged'
    ),
    allowNull: false
  },
  field: {
    type: DataTypes.STRING,
    allowNull: true,
    // Campo que foi alterado: status, priority, assignee, department, etc.
  },
  oldValue: {
    type: DataTypes.TEXT,
    allowNull: true,
    get() {
      const rawValue = this.getDataValue('oldValue');
      if (!rawValue) return null;
      try {
        return JSON.parse(rawValue);
      } catch {
        return rawValue;
      }
    },
    set(value) {
      if (value === undefined || value === null) {
        this.setDataValue('oldValue', null);
      } else if (typeof value === 'string') {
        this.setDataValue('oldValue', value);
      } else {
        this.setDataValue('oldValue', JSON.stringify(value));
      }
    }
  },
  newValue: {
    type: DataTypes.TEXT,
    allowNull: true,
    get() {
      const rawValue = this.getDataValue('newValue');
      if (!rawValue) return null;
      try {
        return JSON.parse(rawValue);
      } catch {
        return rawValue;
      }
    },
    set(value) {
      if (value === undefined || value === null) {
        this.setDataValue('newValue', null);
      } else if (typeof value === 'string') {
        this.setDataValue('newValue', value);
      } else {
        this.setDataValue('newValue', JSON.stringify(value));
      }
    }
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  createdAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
    field: 'created_at'
  }
}, {
  tableName: 'ticket_history',
  timestamps: false,
  underscored: true,
  defaultScope: {
    attributes: {
      exclude: []
    }
  },
  indexes: [
    { fields: ['ticket_id'] },
    { fields: ['user_id'] },
    { fields: ['action'] },
    { fields: ['created_at'] }
  ]
});

export default TicketHistory;
