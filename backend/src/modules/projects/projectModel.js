import { DataTypes } from 'sequelize';
import { sequelize } from '../../config/database.js';

/**
 * Calcula numericamente o próximo código PRJ-XXX (evita colisão lexicográfica em PRJ-999 -> PRJ-1000).
 */
export const computeNextProjectCode = (existingCodes = []) => {
  let maxNum = 0;
  for (const code of existingCodes) {
    if (!code) continue;
    const match = String(code).match(/^PRJ-(\d+)$/i);
    if (match) {
      const parsed = parseInt(match[1], 10);
      if (parsed > maxNum) maxNum = parsed;
    }
  }
  return `PRJ-${String(maxNum + 1).padStart(3, '0')}`;
};

const Project = sequelize.define('Project', {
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
  clientId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'client_id',
    references: {
      model: 'clients',
      key: 'id'
    },
    comment: 'Client associated with this project (null for internal projects)'
  },
  code: {
    type: DataTypes.STRING(20),
    allowNull: false,
    comment: 'Unique project code within organization (e.g., PRJ-001)'
  },
  name: {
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
  methodology: {
    type: DataTypes.STRING(50),
    allowNull: false,
    defaultValue: 'waterfall',
    validate: {
      isIn: {
        args: [['waterfall', 'agile', 'scrum', 'kanban', 'hybrid']],
        msg: 'Methodology must be one of: waterfall, agile, scrum, kanban, hybrid'
      }
    }
  },
  status: {
    type: DataTypes.STRING(50),
    allowNull: false,
    defaultValue: 'planning',
    validate: {
      isIn: {
        args: [['planning', 'in_progress', 'on_hold', 'completed', 'cancelled']],
        msg: 'Status must be one of: planning, in_progress, on_hold, completed, cancelled'
      }
    }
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
  progress: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    validate: {
      min: 0,
      max: 100
    }
  },
  createdBy: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'created_by'
    // No foreign key - can reference organization_users or users
  },
  archivedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'archived_at'
  },
  methodologyConfig: {
    type: DataTypes.JSONB,
    allowNull: true,
    defaultValue: {},
    field: 'methodology_config'
  },
  baselineStartDate: {
    type: DataTypes.DATEONLY,
    allowNull: true,
    field: 'baseline_start_date'
  },
  baselineEndDate: {
    type: DataTypes.DATEONLY,
    allowNull: true,
    field: 'baseline_end_date'
  },
  objectives: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  scope: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  budgetPlanned: {
    type: DataTypes.DECIMAL(14, 2),
    allowNull: true,
    defaultValue: 0,
    field: 'budget_planned'
  },
  budgetCurrency: {
    type: DataTypes.STRING(10),
    allowNull: false,
    defaultValue: 'AOA',
    field: 'budget_currency'
  },
  hourlyRate: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: true,
    defaultValue: 0,
    field: 'hourly_rate'
  }
}, {
  tableName: 'projects',
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['organization_id'] },
    { fields: ['client_id'] },
    { fields: ['status'] },
    { fields: ['methodology'] },
    { fields: ['created_by'] },
    { fields: ['start_date'] },
    { fields: ['end_date'] },
    { fields: ['code'] },
    { 
      fields: ['organization_id', 'code'],
      unique: true,
      name: 'unique_project_code_per_org'
    }
  ],
  hooks: {
    beforeValidate: async (project) => {
      // Generate unique project code: PRJ-XXX (must be done before validation)
      // Only generate code for new projects (not updates)
      if (!project.code && project.isNewRecord) {
        const existingProjects = await Project.findAll({
          where: { organizationId: project.organizationId },
          attributes: ['code']
        });
        project.code = computeNextProjectCode(existingProjects.map(p => p.code));
      }
      
      // Validate that endDate is not before startDate
      if (project.startDate && project.endDate) {
        const start = new Date(project.startDate);
        const end = new Date(project.endDate);
        if (end < start) {
          throw new Error('End date cannot be before start date');
        }
      }
    }
  }
});

// Static method to generate project code (numerical max, collision-free past PRJ-999)
Project.generateCode = async function(organizationId) {
  const existingProjects = await Project.findAll({
    where: { organizationId },
    attributes: ['code']
  });
  return computeNextProjectCode(existingProjects.map(p => p.code));
};

// Instance method to check if project is archived
Project.prototype.isArchived = function() {
  return this.archivedAt !== null;
};

// Instance method to archive project
Project.prototype.archive = async function() {
  this.archivedAt = new Date();
  this.status = 'cancelled';
  return this.save();
};

// Instance method to calculate progress based on weighted tasks across the project
Project.prototype.recalculateProgress = async function() {
  const ProjectTask = sequelize.models.ProjectTask;
  if (!ProjectTask) return this.progress;

  const tasks = await ProjectTask.findAll({
    where: { projectId: this.id },
    attributes: ['status', 'progress']
  });

  if (tasks.length === 0) {
    this.progress = 0;
  } else {
    const sum = tasks.reduce((acc, t) => {
      if (t.status === 'done') return acc + 100;
      const pct = Number(t.progress);
      return acc + (Number.isFinite(pct) ? Math.min(Math.max(pct, 0), 100) : 0);
    }, 0);
    this.progress = Math.round(sum / tasks.length);
  }

  await this.save({ hooks: false });
  return this.progress;
};

export default Project;
