import { DataTypes } from 'sequelize';
import { sequelize } from '../../config/database.js';

const ProjectSprint = sequelize.define('ProjectSprint', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  projectId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'project_id',
    references: {
      model: 'projects',
      key: 'id'
    }
  },
  name: {
    type: DataTypes.STRING(120),
    allowNull: false,
    validate: {
      notEmpty: true,
      len: [1, 120]
    }
  },
  goal: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  startDate: {
    type: DataTypes.DATEONLY,
    allowNull: true,
    field: 'start_date'
  },
  endDate: {
    type: DataTypes.DATEONLY,
    allowNull: true,
    field: 'end_date'
  },
  status: {
    type: DataTypes.STRING(30),
    allowNull: false,
    defaultValue: 'planned',
    validate: {
      isIn: {
        args: [['planned', 'active', 'completed']],
        msg: 'Status must be one of: planned, active, completed'
      }
    }
  },
  capacityPoints: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'capacity_points',
    validate: { min: 0 }
  },
  velocityPoints: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'velocity_points',
    validate: { min: 0 }
  },
  retrospectiveNotes: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'retrospective_notes'
  },
  orderIndex: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    field: 'order_index'
  }
}, {
  tableName: 'project_sprints',
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['project_id'] },
    { fields: ['status'] },
    { fields: ['project_id', 'order_index'] }
  ]
});

export default ProjectSprint;
