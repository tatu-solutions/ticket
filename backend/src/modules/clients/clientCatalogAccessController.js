/**
 * Client Catalog Access Controller
 * 
 * Manages catalog access permissions for B2B clients.
 * Allows organization admins to control which catalog categories and items
 * each client can view and request.
 */

import Client from './clientModel.js';
import catalogAccessService from '../../services/catalogAccessService.js';
import catalogAccessAuditService from '../../services/catalogAccessAuditService.js';
import logger from '../../config/logger.js';

/**
 * Get catalog access permissions for a client
 * 
 * @route GET /api/clients/:id/catalog-access
 * @access Private (org-admin, tenant-admin)
 */
export const getClientCatalogAccess = async (req, res, next) => {
  try {
    const { id: clientId } = req.params;
    const organizationId = req.user.organizationId;

    const client = await Client.findOne({ where: { id: clientId, organizationId }, attributes: ['id'] });
    if (!client) {
      return res.status(404).json({
        success: false,
        error: 'Cliente não encontrado'
      });
    }

    const access = await catalogAccessService.getClientAccess(clientId);

    res.json({
      success: true,
      data: {
        accessMode: access.accessMode || 'all',
        allowedCategories: access.allowedCategories || [],
        allowedItems: access.allowedItems || [],
        deniedCategories: access.deniedCategories || [],
        deniedItems: access.deniedItems || [],
        isDefault: Boolean(access.isDefault)
      }
    });
  } catch (error) {
    logger.error('Error getting client catalog access:', error);
    next(error);
  }
};

/**
 * Update catalog access permissions for a client
 * 
 * @route PUT /api/clients/:id/catalog-access
 * @access Private (org-admin, tenant-admin)
 */
export const updateClientCatalogAccess = async (req, res, next) => {
  try {
    const { id: clientId } = req.params;
    const { accessMode = 'all', allowedCategories = [], allowedItems = [], deniedCategories = [], deniedItems = [] } = req.body;
    const organizationId = req.user.organizationId;

    const validModes = ['all', 'selected', 'none'];
    if (!validModes.includes(accessMode)) {
      return res.status(400).json({
        success: false,
        error: `Modo de acesso inválido. Valores permitidos: ${validModes.join(', ')}`
      });
    }

    const client = await Client.findOne({ where: { id: clientId, organizationId }, attributes: ['id'] });
    if (!client) {
      return res.status(404).json({
        success: false,
        error: 'Cliente não encontrado'
      });
    }

    const updated = await catalogAccessService.setClientAccess(
      clientId,
      {
        accessMode,
        allowedCategories: accessMode === 'selected' ? allowedCategories : [],
        allowedItems: accessMode === 'selected' ? allowedItems : [],
        deniedCategories: accessMode === 'none' ? [] : deniedCategories,
        deniedItems: accessMode === 'none' ? [] : deniedItems
      },
      req.user.id,
      {
        changedByName: req.user.name || req.user.email,
        ipAddress: req.ip
      }
    );

    logger.info(`Client catalog access updated via unified service: client=${clientId}, mode=${updated.accessMode}`);

    res.json({
      success: true,
      message: 'Permissões de catálogo atualizadas com sucesso',
      data: updated
    });
  } catch (error) {
    logger.error('Error updating client catalog access:', error);
    next(error);
  }
};

/**
 * Get audit history for client catalog access changes
 * 
 * @route GET /api/clients/:id/catalog-access/audit
 * @access Private (org-admin, tenant-admin)
 */
export const getClientCatalogAccessAudit = async (req, res, next) => {
  try {
    const { id: clientId } = req.params;
    const { page = 1, limit = 20 } = req.query;
    const organizationId = req.user.organizationId;

    const client = await Client.findOne({ where: { id: clientId, organizationId }, attributes: ['id'] });
    if (!client) {
      return res.status(404).json({
        success: false,
        error: 'Cliente não encontrado'
      });
    }

    const parsedLimit = Math.max(1, parseInt(limit, 10) || 20);
    const parsedPage = Math.max(1, parseInt(page, 10) || 1);
    const offset = (parsedPage - 1) * parsedLimit;

    const result = await catalogAccessAuditService.getAuditHistory('client', clientId, {
      limit: parsedLimit,
      offset
    });
    const auditLogs = result?.logs || result?.auditLogs || [];
    const total = result?.total ?? auditLogs.length;

    res.json({
      success: true,
      auditLogs,
      pagination: {
        total,
        page: parsedPage,
        limit: parsedLimit,
        pages: Math.ceil(total / parsedLimit)
      }
    });
  } catch (error) {
    logger.error('Error getting client catalog access audit:', error);
    next(error);
  }
};

export default {
  getClientCatalogAccess,
  updateClientCatalogAccess,
  getClientCatalogAccessAudit
};
