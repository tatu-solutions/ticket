import { DataTypes } from 'sequelize';
import { sequelize } from '../../config/database.js';
import { CatalogCategory, CatalogItem } from './catalogModel.js';

// Re-exportar modelos V2 oficiais sem sobrescrever sequelize.models
export { CatalogCategory, CatalogItem };

// Service Request (modelo legado mantido apenas para leitura de registos antigos;
// todos os pedidos novos são criados diretamente na tabela tickets)
export const ServiceRequest = sequelize.define('ServiceRequest', {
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
  catalogItemId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'catalog_item_id'
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'user_id'
  },
  ticketId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'ticket_id'
  },
  status: {
    type: DataTypes.STRING(50),
    defaultValue: 'pending'
  },
  formData: {
    type: DataTypes.JSON,
    defaultValue: {},
    field: 'form_data'
  },
  requestedForUserId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'requested_for_user_id'
  },
  approvedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'approved_at'
  },
  approvedById: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'approved_by_id'
  },
  rejectedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'rejected_at'
  },
  rejectedById: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'rejected_by_id'
  },
  rejectionReason: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'rejection_reason'
  },
  completedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'completed_at'
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true
  }
}, {
  tableName: 'service_requests',
  timestamps: true,
  underscored: true
});

if (!ServiceRequest.associations?.catalogItem) {
  ServiceRequest.belongsTo(CatalogItem, {
    foreignKey: 'catalogItemId',
    as: 'catalogItem'
  });
}

export default { CatalogCategory, CatalogItem, ServiceRequest };
