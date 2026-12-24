/**
 * Catalog Controller V2 - Com Sistema de Hierarquia e Tipos
 * 
 * Endpoints:
 * - Gestão de categorias com hierarquia
 * - Gestão de itens por tipo
 * - Portal do cliente
 * - Service requests com regras de negócio
 */

import { CatalogCategory, CatalogItem } from './catalogModel.js';
import { ServiceRequest } from './catalogModelSimple.js';
import catalogService from '../../services/catalogService.js';
import catalogAccessService from '../../services/catalogAccessService.js';
import logger from '../../config/logger.js';
import { Op } from 'sequelize';
import { User, ClientUser, OrganizationUser, Direction, Department, Section } from '../models/index.js';
import * as notificationService from '../notifications/notificationService.js';
import { sequelize } from '../../config/database.js';
import Ticket from '../tickets/ticketModel.js';
import { logTicketChange } from '../tickets/ticketHistoryHelper.js';
import { canUserApproveTicket, buildApprovalDecisionMetadata, isClientActor } from '../../utils/ticketApprovalHelper.js';
import { applySlaPauseTransition } from '../../utils/slaPauseHelper.js';
import { debug, info, warn, error } from '../../utils/debugLogger.js';

const ALLOWED_CATEGORY_UPDATE_FIELDS = [
  'name', 'description', 'icon', 'color', 'imageUrl', 'parentCategoryId',
  'defaultDirectionId', 'defaultDepartmentId', 'defaultSectionId', 'order', 'isActive'
];

const ALLOWED_ITEM_UPDATE_FIELDS = [
  'categoryId', 'name', 'shortDescription', 'fullDescription', 'icon', 'imageUrl',
  'itemType', 'priorityId', 'typeId', 'slaId', 'defaultTicketCategoryId', 'defaultPriority',
  'autoAssignPriority', 'skipApprovalForIncidents', 'requiresApproval', 'defaultApproverId',
  'defaultDirectionId', 'defaultDepartmentId', 'defaultSectionId', 'assignedDepartmentId',
  'incidentWorkflowId', 'estimatedCost', 'costCurrency', 'estimatedDeliveryTime',
  'keywords', 'customFields', 'isPublic', 'isActive', 'order'
];

// ==================== CATEGORIAS DO CATÁLOGO ====================

/**
 * Listar categorias com hierarquia
 * GET /api/catalog/categories?hierarchy=true
 * 
 * For client users, this endpoint filters categories based on their
 * effective catalog access permissions (Requirements: 4.1)
 */
export const getCatalogCategories = async (req, res, next) => {
  try {
    const { hierarchy, includeInactive } = req.query;

    // Check if user is a client user
    const isClientUser = req.user.userType === 'client' || String(req.user.role || '').startsWith('client-');
    
    logger.info(`[getCatalogCategories] User: ${req.user.id}, Role: ${req.user.role}, isClientUser: ${isClientUser}`);

    // For client users, use the catalog access service to filter categories
    // Requirements: 4.1
    if (isClientUser && req.user.id) {
      try {
        const accessibleCategories = await catalogAccessService.getAccessibleCategories(req.user.id);
        return res.json({
          success: true,
          categories: accessibleCategories,
          viewType: 'hierarchy'
        });
      } catch (accessError) {
        logger.error(`[getCatalogCategories] ACL check failed for client user ${req.user.id}:`, accessError);
        return res.status(503).json({
          success: false,
          error: 'Não foi possível validar permissões de acesso ao catálogo. Tente novamente.'
        });
      }
    }

    // Se hierarchy=true, retornar estrutura de árvore
    if (hierarchy === 'true') {
      const tree = await catalogService.getCategoryHierarchy(
        req.user.organizationId,
        { includeInactive: includeInactive === 'true' }
      );

      return res.json({
        success: true,
        categories: tree,
        viewType: 'hierarchy'
      });
    }

    // Listar plano
    const where = { organizationId: req.user.organizationId };

    if (includeInactive !== 'true') {
      where.isActive = true;
    }

    const categories = await CatalogCategory.findAll({
      where,
      order: [['level', 'ASC'], ['order', 'ASC'], ['name', 'ASC']]
    });

    // Enriquecer com contagem real de itens e objetos de roteamento (Direção, Departamento, Secção)
    const [itemCounts, dirs, depts, secs] = await Promise.all([
      CatalogItem.findAll({
        where: {
          organizationId: req.user.organizationId,
          ...(includeInactive !== 'true' ? { isActive: true } : {})
        },
        attributes: [
          'categoryId',
          [sequelize.fn('COUNT', sequelize.col('id')), 'count']
        ],
        group: ['categoryId'],
        raw: true
      }).catch(() => []),
      Direction.findAll({ where: { organizationId: req.user.organizationId }, attributes: ['id', 'name'], raw: true }).catch(() => []),
      Department.findAll({ where: { organizationId: req.user.organizationId }, attributes: ['id', 'name'], raw: true }).catch(() => []),
      Section.findAll({ where: { organizationId: req.user.organizationId }, attributes: ['id', 'name'], raw: true }).catch(() => [])
    ]);

    const countByCat = new Map(itemCounts.map((row) => [row.categoryId, parseInt(row.count, 10) || 0]));
    const dirMap = new Map(dirs.map((d) => [d.id, d]));
    const deptMap = new Map(depts.map((d) => [d.id, d]));
    const secMap = new Map(secs.map((s) => [s.id, s]));

    const enrichedCategories = categories.map((cat) => {
      const plain = cat.get({ plain: true });
      return {
        ...plain,
        itemCount: countByCat.get(plain.id) || 0,
        defaultDirection: plain.defaultDirectionId ? (dirMap.get(plain.defaultDirectionId) || null) : null,
        defaultDepartment: plain.defaultDepartmentId ? (deptMap.get(plain.defaultDepartmentId) || null) : null,
        defaultSection: plain.defaultSectionId ? (secMap.get(plain.defaultSectionId) || null) : null
      };
    });

    res.json({
      success: true,
      categories: enrichedCategories,
      viewType: 'flat'
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Obter categoria específica com path completo
 * GET /api/catalog/categories/:id
 */
export const getCategoryById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const category = await CatalogCategory.findOne({
      where: {
        id,
        organizationId: req.user.organizationId
      }
    });

    if (!category) {
      return res.status(404).json({ error: 'Categoria não encontrada' });
    }

    // Validar ACL para utilizadores cliente
    if (isClientActor(req.user) && req.user.id) {
      const hasAccess = await catalogAccessService.hasAccessToCategory(req.user.id, id);
      if (!hasAccess) {
        return res.status(403).json({
          success: false,
          error: 'CATALOG_ACCESS_DENIED',
          message: 'Não tem permissão para aceder a esta categoria do catálogo'
        });
      }
    }

    // Obter path completo
    const path = await catalogService.getCategoryPath(id);

    // Contar itens
    const itemCount = await CatalogItem.count({
      where: { categoryId: id, isActive: true }
    });

    res.json({
      success: true,
      category: {
        ...category.get({ plain: true }),
        path,
        itemCount
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Criar categoria (com suporte a subcategorias)
 * POST /api/catalog/categories
 */
export const createCatalogCategory = async (req, res, next) => {
  try {
    const {
      name,
      description,
      icon,
      color,
      imageUrl,
      parentCategoryId,
      defaultDirectionId,
      defaultDepartmentId,
      defaultSectionId,
      order
    } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'Nome é obrigatório' });
    }

    // Validar hierarquia (evitar loops)
    if (parentCategoryId) {
      await catalogService.validateCategoryHierarchy(null, parentCategoryId);
    }

    // Converter strings vazias em null para campos UUID
    const cleanUUID = (value) => value === '' || value === undefined ? null : value;

    const cleanParentCategoryId = cleanUUID(parentCategoryId);
    const cleanDefaultDirectionId = cleanUUID(defaultDirectionId);
    const cleanDefaultDepartmentId = cleanUUID(defaultDepartmentId);
    const cleanDefaultSectionId = cleanUUID(defaultSectionId);

    // Determinar level
    let level = 1;
    if (cleanParentCategoryId) {
      const parent = await CatalogCategory.findByPk(cleanParentCategoryId);
      if (parent) {
        level = parent.level + 1;
      }
    }

    const category = await CatalogCategory.create({
      organizationId: req.user.organizationId,
      name,
      description,
      icon: icon || 'FolderOpen',
      color: color || '#6B7280',
      imageUrl: imageUrl || null,
      parentCategoryId: cleanParentCategoryId,
      level,
      defaultDirectionId: cleanDefaultDirectionId,
      defaultDepartmentId: cleanDefaultDepartmentId,
      defaultSectionId: cleanDefaultSectionId,
      order: order || 0
    });

    logger.info(`Categoria criada: ${name} (Level ${level})`);

    res.json({
      success: true,
      category
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Atualizar categoria
 * PUT /api/catalog/categories/:id
 */
export const updateCatalogCategory = async (req, res, next) => {
  try {
    const { id } = req.params;
    const rawUpdates = req.body || {};
    const updates = {};
    for (const key of ALLOWED_CATEGORY_UPDATE_FIELDS) {
      if (key in rawUpdates) {
        updates[key] = rawUpdates[key];
      }
    }

    const category = await CatalogCategory.findOne({
      where: {
        id,
        organizationId: req.user.organizationId
      }
    });

    if (!category) {
      return res.status(404).json({ error: 'Categoria não encontrada' });
    }

    // Validar ACL para utilizadores cliente
    if (isClientActor(req.user) && req.user.id) {
      const hasAccess = await catalogAccessService.hasAccessToCategory(req.user.id, id);
      if (!hasAccess) {
        return res.status(403).json({
          success: false,
          error: 'CATALOG_ACCESS_DENIED',
          message: 'Não tem permissão para aceder a esta categoria do catálogo'
        });
      }
    }

    // Converter strings vazias em null para campos UUID
    const cleanUUID = (value) => value === '' || value === undefined ? null : value;

    if ('parentCategoryId' in updates) {
      updates.parentCategoryId = cleanUUID(updates.parentCategoryId);
    }
    if ('defaultDirectionId' in updates) {
      updates.defaultDirectionId = cleanUUID(updates.defaultDirectionId);
    }
    if ('defaultDepartmentId' in updates) {
      updates.defaultDepartmentId = cleanUUID(updates.defaultDepartmentId);
    }
    if ('defaultSectionId' in updates) {
      updates.defaultSectionId = cleanUUID(updates.defaultSectionId);
    }
    if ('imageUrl' in updates) {
      updates.imageUrl = cleanUUID(updates.imageUrl);
    }

    // Se mudou parentCategoryId, validar hierarquia dentro da mesma organização
    if (updates.parentCategoryId !== undefined) {
      if (updates.parentCategoryId) {
        const parent = await CatalogCategory.findOne({
          where: { id: updates.parentCategoryId, organizationId: req.user.organizationId }
        });
        if (!parent) {
          return res.status(400).json({ error: 'Categoria pai não encontrada nesta organização' });
        }
        await catalogService.validateCategoryHierarchy(id, updates.parentCategoryId);
        updates.level = parent.level + 1;
      } else {
        updates.level = 1;
      }
    }

    await category.update(updates);

    res.json({
      success: true,
      category
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Deletar categoria
 * DELETE /api/catalog/categories/:id
 */
export const deleteCatalogCategory = async (req, res, next) => {
  try {
    const { id } = req.params;

    const category = await CatalogCategory.findOne({
      where: {
        id,
        organizationId: req.user.organizationId
      }
    });

    if (!category) {
      return res.status(404).json({ error: 'Categoria não encontrada' });
    }

    // Validar ACL para utilizadores cliente
    if (isClientActor(req.user) && req.user.id) {
      const hasAccess = await catalogAccessService.hasAccessToCategory(req.user.id, id);
      if (!hasAccess) {
        return res.status(403).json({
          success: false,
          error: 'CATALOG_ACCESS_DENIED',
          message: 'Não tem permissão para aceder a esta categoria do catálogo'
        });
      }
    }

    // Verificar subcategorias
    const subcategoryCount = await CatalogCategory.count({
      where: { parentCategoryId: id }
    });

    if (subcategoryCount > 0) {
      return res.status(400).json({
        error: `Não é possível deletar. Existem ${subcategoryCount} subcategoria(s) associada(s)`
      });
    }

    // Verificar itens associados
    const itemsCount = await CatalogItem.count({
      where: { categoryId: id }
    });

    if (itemsCount > 0) {
      return res.status(400).json({
        error: `Não é possível deletar. Existem ${itemsCount} item(ns) associado(s)`
      });
    }

    await category.destroy();

    logger.info(`Categoria deletada: ${category.name}`);

    res.json({
      success: true,
      message: 'Categoria deletada com sucesso'
    });
  } catch (error) {
    next(error);
  }
};

// ==================== ITENS DO CATÁLOGO ====================

/**
 * Buscar itens com filtros avançados
 * GET /api/catalog/items?itemType=incident&categoryId=xxx&search=vpn
 * 
 * For client users, this endpoint filters items based on their effective
 * catalog access permissions (Requirements: 4.1, 4.2)
 */
export const getCatalogItems = async (req, res, next) => {
  try {
    const {
      categoryId,
      itemType,
      search,
      keywords,
      requiresApproval,
      includeInactive
    } = req.query;

    // Check if user is a client user
    const isClientUser = req.user.userType === 'client' || String(req.user.role || '').startsWith('client-');

    // For client users, use the catalog access service to filter items
    // Requirements: 4.1, 4.2
    if (isClientUser && req.user.id) {
      try {
        const filteredItems = await catalogAccessService.filterCatalog(req.user.id, {
          categoryId,
          itemType,
          search
        });

        return res.json({
          success: true,
          items: filteredItems,
          count: filteredItems.length
        });
      } catch (accessError) {
        logger.error(`[getCatalogItems] ACL check failed for client user ${req.user.id}:`, accessError);
        return res.status(503).json({
          success: false,
          error: 'Não foi possível validar permissões de acesso ao catálogo. Tente novamente.'
        });
      }
    }

    // Standard filtering for organization users or fallback
    const filters = {
      categoryId,
      itemType,
      search,
      keywords: keywords ? keywords.split(',') : null,
      requiresApproval: requiresApproval === 'true' ? true : requiresApproval === 'false' ? false : null,
      includeInactive: includeInactive === 'true',
      publicOnly: isClientUser
    };

    const items = await catalogService.searchCatalogItems(
      req.user.organizationId,
      filters
    );

    res.json({
      success: true,
      items,
      count: items.length
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Obter item específico com detalhes completos
 * GET /api/catalog/items/:id
 * 
 * For client users, this endpoint verifies access permissions before
 * returning the item (Requirements: 4.3)
 */
export const getCatalogItemById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const item = await CatalogItem.findOne({
      where: {
        id,
        organizationId: req.user.organizationId
      },
      include: [
        {
          model: CatalogCategory,
          as: 'category',
          attributes: ['id', 'name', 'icon', 'color', 'imageUrl']
        }
      ]
    });

    if (!item) {
      return res.status(404).json({ error: 'Item não encontrado' });
    }

    // Check if user is a client user
    const isClientUser = req.user.userType === 'client' || String(req.user.role || '').startsWith('client-');
    
    if (isClientUser) {
      // Client users can only see public items
      if (!item.isPublic) {
        return res.status(403).json({ 
          success: false,
          error: 'CATALOG_ACCESS_DENIED',
          message: 'Não tem permissão para aceder a este item do catálogo'
        });
      }

      // Check catalog access permissions (Requirements: 4.3)
      try {
        const hasAccess = await catalogAccessService.hasAccessToItem(req.user.id, id);
        if (!hasAccess) {
          return res.status(403).json({ 
            success: false,
            error: 'CATALOG_ACCESS_DENIED',
            message: 'Não tem permissão para aceder a este item do catálogo'
          });
        }
      } catch (accessError) {
        logger.error(`[getCatalogItemById] ACL check failed for client user ${req.user.id}, item ${id}:`, accessError);
        return res.status(503).json({
          success: false,
          error: 'Não foi possível validar permissões de acesso a este item do catálogo.'
        });
      }
    }

    // Obter category path
    const categoryPath = await catalogService.getCategoryPath(item.categoryId);

    res.json({
      success: true,
      item: {
        ...item.get({ plain: true }),
        categoryPath
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Criar item do catálogo
 * POST /api/catalog/items
 */
export const createCatalogItem = async (req, res, next) => {
  try {
    const {
      categoryId,
      name,
      shortDescription,
      fullDescription,
      icon,
      imageUrl,
      itemType,
      priorityId,
      typeId,
      slaId,
      defaultTicketCategoryId,
      defaultPriority,
      autoAssignPriority,
      skipApprovalForIncidents,
      requiresApproval,
      defaultApproverId,
      defaultDirectionId,
      defaultDepartmentId,
      defaultSectionId,
      defaultWorkflowId,
      incidentWorkflowId,
      assignmentType,
      defaultAgentId,
      estimatedCost,
      costCurrency,
      estimatedDeliveryTime,
      keywords,
      customFields,
      isPublic,
      order
    } = req.body;

    if (!categoryId || !name) {
      return res.status(400).json({ error: 'Categoria e nome são obrigatórios' });
    }

    // Validar customFields
    if (customFields && !Array.isArray(customFields)) {
      return res.status(400).json({ error: 'customFields deve ser um array' });
    }

    // Converter strings vazias em null para campos UUID
    const cleanUUID = (value) => value === '' || value === undefined ? null : value;

    // Converter strings vazias em null para campos numéricos
    const cleanNumeric = (value) => {
      if (value === '' || value === undefined || value === null) return null;
      const parsed = parseFloat(value);
      return isNaN(parsed) ? null : parsed;
    };

    // Herdar defaultDirectionId da categoria se não tiver sido informado explicitamente
    let resolvedDirectionId = cleanUUID(defaultDirectionId);
    if (!resolvedDirectionId) {
      const parentCat = await CatalogCategory.findOne({
        where: { id: categoryId, organizationId: req.user.organizationId },
        attributes: ['id', 'defaultDirectionId']
      });
      if (parentCat?.defaultDirectionId) {
        resolvedDirectionId = parentCat.defaultDirectionId;
      }
    }
    if (!resolvedDirectionId) {
      return res.status(400).json({
        success: false,
        error: 'Direção padrão é obrigatória para criar um item de catálogo'
      });
    }

    const item = await CatalogItem.create({
      organizationId: req.user.organizationId,
      categoryId,
      name,
      shortDescription,
      fullDescription,
      icon: icon || 'Box',
      imageUrl: cleanUUID(imageUrl),
      itemType: itemType || 'service',
      priorityId: cleanUUID(priorityId),
      typeId: cleanUUID(typeId),
      slaId: cleanUUID(slaId),
      defaultTicketCategoryId: cleanUUID(defaultTicketCategoryId),
      defaultPriority: defaultPriority || 'media',
      autoAssignPriority: autoAssignPriority || false,
      skipApprovalForIncidents: skipApprovalForIncidents !== undefined ? skipApprovalForIncidents : true,
      requiresApproval: requiresApproval || false,
      defaultApproverId: cleanUUID(defaultApproverId),
      defaultDirectionId: resolvedDirectionId,
      defaultDepartmentId: cleanUUID(defaultDepartmentId),
      defaultSectionId: cleanUUID(defaultSectionId),
      defaultWorkflowId: cleanUUID(defaultWorkflowId),
      incidentWorkflowId: cleanUUID(incidentWorkflowId),
      assignmentType: assignmentType || 'department',
      defaultAgentId: cleanUUID(defaultAgentId),
      estimatedCost: cleanNumeric(estimatedCost),
      costCurrency: costCurrency || 'EUR',
      estimatedDeliveryTime: cleanNumeric(estimatedDeliveryTime),
      keywords: keywords || [],
      customFields: customFields || [],
      isPublic: isPublic !== undefined ? isPublic : true,
      order: order || 0
    });

    logger.info(`Item de catálogo criado: ${name} (Tipo: ${itemType || 'service'})`);

    res.json({
      success: true,
      item
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Atualizar item
 * PUT /api/catalog/items/:id
 */
export const updateCatalogItem = async (req, res, next) => {
  try {
    const { id } = req.params;
    const rawUpdates = req.body || {};
    const updates = {};
    for (const key of ALLOWED_ITEM_UPDATE_FIELDS) {
      if (key in rawUpdates) {
        updates[key] = rawUpdates[key];
      }
    }

    const item = await CatalogItem.findOne({
      where: {
        id,
        organizationId: req.user.organizationId
      }
    });

    if (!item) {
      return res.status(404).json({ error: 'Item não encontrado' });
    }

    // Validar customFields se fornecido
    if (updates.customFields && !Array.isArray(updates.customFields)) {
      return res.status(400).json({ error: 'customFields deve ser um array' });
    }

    // Converter strings vazias em null para campos UUID
    const cleanUUID = (value) => value === '' || value === undefined ? null : value;

    // Converter strings vazias em null para campos numéricos
    const cleanNumeric = (value) => {
      if (value === '' || value === undefined || value === null) return null;
      const parsed = parseFloat(value);
      return isNaN(parsed) ? null : parsed;
    };

    const uuidFields = [
      'priorityId', 'typeId', 'slaId', 'defaultTicketCategoryId', 'defaultApproverId',
      'defaultDirectionId', 'defaultDepartmentId', 'defaultSectionId',
      'defaultWorkflowId', 'incidentWorkflowId', 'defaultAgentId',
      'imageUrl', 'assignedDepartmentId'
    ];

    uuidFields.forEach(field => {
      if (field in updates) {
        updates[field] = cleanUUID(updates[field]);
      }
    });

    // Sanitizar campos numéricos
    const numericFields = ['estimatedCost', 'estimatedDeliveryTime'];
    numericFields.forEach(field => {
      if (field in updates) {
        updates[field] = cleanNumeric(updates[field]);
      }
    });

    await item.update(updates);

    res.json({
      success: true,
      item
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Deletar item
 * DELETE /api/catalog/items/:id
 */
export const deleteCatalogItem = async (req, res, next) => {
  try {
    const { id } = req.params;

    const item = await CatalogItem.findOne({
      where: {
        id,
        organizationId: req.user.organizationId
      }
    });

    if (!item) {
      return res.status(404).json({ error: 'Item não encontrado' });
    }

    // Verificar se tem tickets associados (solicitações do catálogo)
    const { Ticket } = await import('../models/index.js');
    const ticketsCount = await Ticket.count({
      where: { catalogItemId: id }
    });

    if (ticketsCount > 0) {
      // Apenas desativar, não deletar
      await item.update({ isActive: false });
      return res.json({
        success: true,
        message: 'Item desativado (existem solicitações associadas)'
      });
    }

    await item.destroy();

    logger.info(`Item de catálogo deletado: ${item.name}`);

    res.json({
      success: true,
      message: 'Item deletado com sucesso'
    });
  } catch (error) {
    next(error);
  }
};

// ==================== SERVICE REQUESTS ====================

/**
 * Criar solicitação de serviço (com regras de negócio)
 * POST /api/catalog/requests
 */
export const createServiceRequest = async (req, res, next) => {
  try {
    const {
      catalogItemId,
      formData,
      userProvidedPriority,
      additionalDetails,
      userPriority,
      expectedResolutionTime,
      attachments,
      clientWatchers // Novos watchers do cliente
    } = req.body;

    debug('📥 Request body recebido:', req.body);
    debug('📋 catalogItemId:', catalogItemId);
    debug('📝 formData:', formData);
    debug('📝 typeof formData:', typeof formData);
    debug('📋 additionalDetails:', additionalDetails);
    debug('⚠️  userPriority:', userPriority);
    debug('📅 expectedResolutionTime:', expectedResolutionTime);
    debug('📎 attachments:', attachments?.length || 0);
    debug('👥 clientWatchers:', clientWatchers);

    if (!catalogItemId) {
      debug('❌ Validação falhou - catalogItemId ausente');
      return res.status(400).json({
        error: 'catalogItemId é obrigatório'
      });
    }

    // formData pode ser um objeto vazio {} se não houver custom fields
    if (formData === undefined || formData === null) {
      debug('❌ Validação falhou - formData ausente');
      return res.status(400).json({
        error: 'formData é obrigatório'
      });
    }

    const isClientUser = isClientActor(req.user);
    if (req.user.role === 'client-viewer') {
      return res.status(403).json({
        success: false,
        error: 'Utilizadores com perfil só de visualização não podem criar solicitações.'
      });
    }

    // Usar o service para aplicar regras de negócio
    const result = await catalogService.createServiceRequest(
      catalogItemId,
      req.user.id,
      formData,
      req.user.organizationId,
      {
        userProvidedPriority,
        additionalDetails,
        userPriority,
        expectedResolutionTime,
        attachments,
        clientWatchers, // Incluir watchers
        isClientUser // Flag para indicar se é usuário cliente
      }
    );

    const autoCreated = !result.requiresApproval;

    res.json({
      success: true,
      serviceRequest: result.ticket,
      ticket: result.ticket,
      requiresApproval: Boolean(result.requiresApproval),
      autoCreated,
      message: autoCreated
        ? 'Ticket criado automaticamente'
        : 'Solicitação criada e aguardando aprovação'
    });
  } catch (error) {
    next(error);
  }
};

export const deriveServiceRequestStatus = (ticket) => {
  if (!ticket) return 'approved';
  if (ticket.metadata?.cancelledByClient || ticket.approvalStatus === 'cancelled') {
    return 'cancelled';
  }
  if (ticket.approvalStatus === 'rejected') {
    return 'rejected';
  }
  if (ticket.status === 'aguardando_aprovacao' || ticket.approvalStatus === 'pending') {
    return 'pending_approval';
  }
  if (ticket.status === 'resolvido' || ticket.status === 'fechado') {
    return 'completed';
  }
  if (ticket.status === 'em_progresso' || ticket.status === 'aguardando_cliente') {
    return 'in_progress';
  }
  return 'approved';
};

/**
 * Listar service requests (agora busca de tickets com catalogItemId)
 * GET /api/catalog/requests
 */
export const getServiceRequests = async (req, res, next) => {
  try {
    const { status, catalogItemId, requestType } = req.query;

    // Buscar tickets que são solicitações de serviço (têm catalogItemId)
    const where = { 
      organizationId: req.user.organizationId,
      catalogItemId: { [Op.ne]: null } // Apenas tickets de solicitações
    };

    const include = [
      {
        model: CatalogItem,
        as: 'catalogItem',
        attributes: ['id', 'name', 'icon', 'itemType', 'estimatedCost', 'estimatedDeliveryTime']
      },
      {
        model: ClientUser,
        as: 'requesterClientUser',
        attributes: ['id', 'name', 'email', 'avatar'],
        required: false
      },
      {
        model: OrganizationUser,
        as: 'requesterOrgUser',
        attributes: ['id', 'name', 'email', 'avatar'],
        required: false
      }
    ];

    logger.info(`[getServiceRequests] User: ${req.user.id}, Role: ${req.user.role}, ClientId: ${req.user.clientId}`);

    // Clientes só veem solicitações da sua própria empresa cliente
    const isClientUser = req.user.userType === 'client' || String(req.user.role || '').startsWith('client-');
    if (isClientUser) {
      let clientId = req.user.clientId;
      if (!clientId) {
        const userWithClient = await ClientUser.findByPk(req.user.id, { attributes: ['clientId'] });
        clientId = userWithClient?.clientId;
        logger.warn(`[getServiceRequests] ClientId não estava no token, buscado do banco: ${clientId}`);
      }

      if (!clientId) {
        logger.error(`[getServiceRequests] Usuário cliente sem clientId! userId: ${req.user.id}`);
        return res.status(400).json({
          success: false,
          error: 'Usuário sem empresa cliente associada'
        });
      }

      // CLIENT-ADMIN vê todas as solicitações da empresa cliente
      if (req.user.role === 'client-admin') {
        const clientUsers = await ClientUser.findAll({
          where: { clientId: clientId, isActive: true },
          attributes: ['id']
        });
        
        const clientUserIds = clientUsers.map(u => u.id);
        where.requesterClientUserId = { [Op.in]: clientUserIds };
        
        logger.info(`[getServiceRequests] Client-admin vendo solicitações de ${clientUserIds.length} usuários do cliente ${clientId}`);
      } else {
        where.requesterClientUserId = req.user.id;
        logger.info(`[getServiceRequests] Client-user vendo apenas suas próprias solicitações`);
      }
    }

    // Filtros (usando colunas reais approvalStatus / status do modelo Ticket)
    if (status) {
      if (status === 'pending_approval' || status === 'aguardando_aprovacao') {
        where[Op.or] = [
          { approvalStatus: 'pending' },
          { status: 'aguardando_aprovacao' }
        ];
      } else if (status === 'approved') {
        where.approvalStatus = 'approved';
      } else if (status === 'rejected') {
        where.approvalStatus = 'rejected';
      } else if (status === 'cancelled') {
        where[Op.or] = [
          { approvalStatus: 'cancelled' },
          sequelize.literal(`("Ticket"."metadata"->>'cancelledByClient') = 'true'`)
        ];
      } else {
        where.status = status; // Status do ticket
      }
    }

    if (catalogItemId) {
      where.catalogItemId = catalogItemId;
    }

    if (requestType) {
      // requestType agora está em metadata ou pode ser inferido do catalogItem
    }

    // Buscar tickets (que são as solicitações)
    const tickets = await Ticket.findAll({
      where,
      include,
      order: [['createdAt', 'DESC']]
    });

    logger.info(`[getServiceRequests] Total de solicitações encontradas: ${tickets.length}`);

    // Transformar tickets em formato de solicitações usando colunas reais (approvalStatus / formData / metadata)
    const requests = tickets.map(ticket => {
      const requester = ticket.requesterClientUser || ticket.requesterOrgUser;
      const derivedStatus = deriveServiceRequestStatus(ticket);

      return {
        id: ticket.id,
        organizationId: ticket.organizationId,
        catalogItemId: ticket.catalogItemId,
        catalogItem: ticket.catalogItem,
        userId: ticket.requesterClientUserId || ticket.requesterOrgUserId,
        clientUserId: ticket.requesterClientUserId,
        requester: requester,
        ticketId: ticket.id, // O próprio ticket
        ticket: {
          id: ticket.id,
          ticketNumber: ticket.ticketNumber,
          subject: ticket.subject,
          status: ticket.status,
          priority: ticket.priority,
          createdAt: ticket.createdAt,
          updatedAt: ticket.updatedAt
        },
        formData: ticket.formData || {},
        metadata: ticket.metadata || {},
        requestType: ticket.catalogItem?.itemType,
        status: derivedStatus,
        requiresApproval: Boolean(ticket.requiresApproval),
        approvalStatus: ticket.approvalStatus || null,
        approvalComments: ticket.approvalComments || null,
        rejectionReason: ticket.rejectionReason || null,
        approvedAt: ticket.approvedAt || null,
        rejectedAt: ticket.rejectedAt || null,
        createdAt: ticket.createdAt,
        updatedAt: ticket.updatedAt
      };
    });

    logger.info(`[getServiceRequests] Solicitações transformadas: ${requests.length}`);

    res.json({
      success: true,
      data: requests
    });
  } catch (error) {
    logger.error('[getServiceRequests] Erro:', error);
    next(error);
  }
};

/**
 * Obter detalhes de uma solicitação específica
 * GET /api/catalog/requests/:id
 */
export const getServiceRequestById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const where = {
      id,
      organizationId: req.user.organizationId
    };

    const include = [
      {
        model: CatalogItem,
        as: 'catalogItem',
        attributes: ['id', 'name', 'icon', 'itemType', 'shortDescription', 'fullDescription', 'estimatedCost', 'estimatedDeliveryTime', 'requiresApproval']
      },
      {
        model: User,
        as: 'user',
        attributes: ['id', 'name', 'email'],
        required: false
      },
      {
        model: User,
        as: 'approvedBy',
        attributes: ['id', 'name', 'email'],
        required: false
      },
      {
        model: User,
        as: 'rejectedBy',
        attributes: ['id', 'name', 'email'],
        required: false
      }
    ];

    // Clientes só veem solicitações permitidas (próprias ou da empresa se client-admin)
    const isClientUser = req.user.userType === 'client' || String(req.user.role || '').startsWith('client-');

    // 1. Procurar primeiro na tabela unificada Ticket (novas solicitações de catálogo)
    const ticketWhere = {
      id: req.params.id,
      organizationId: req.user.organizationId
    };
    if (isClientUser) {
      if (req.user.role === 'client-admin' && req.user.clientId) {
        ticketWhere.clientId = req.user.clientId;
      } else {
        ticketWhere.requesterClientUserId = req.user.id;
      }
    }

    const ticketRecord = await Ticket.findOne({
      where: ticketWhere,
      include: [
        { model: CatalogItem, as: 'catalogItem', required: false },
        { model: ClientUser, as: 'requesterClientUser', attributes: ['id', 'name', 'email', 'avatar'], required: false },
        { model: OrganizationUser, as: 'requesterOrgUser', attributes: ['id', 'name', 'email', 'avatar'], required: false },
        { model: OrganizationUser, as: 'approvedByUser', attributes: ['id', 'name', 'email'], required: false },
        { model: OrganizationUser, as: 'rejectedByUser', attributes: ['id', 'name', 'email'], required: false }
      ]
    });

    if (ticketRecord) {
      const derivedStatus = deriveServiceRequestStatus(ticketRecord);

      return res.json({
        success: true,
        data: {
          id: ticketRecord.id,
          organizationId: ticketRecord.organizationId,
          catalogItemId: ticketRecord.catalogItemId,
          catalogItem: ticketRecord.catalogItem,
          requester: ticketRecord.requesterClientUser || ticketRecord.requesterOrgUser,
          ticketId: ticketRecord.id,
          ticket: {
            id: ticketRecord.id,
            ticketNumber: ticketRecord.ticketNumber,
            subject: ticketRecord.subject,
            description: ticketRecord.description,
            status: ticketRecord.status,
            priority: ticketRecord.priority,
            createdAt: ticketRecord.createdAt,
            updatedAt: ticketRecord.updatedAt
          },
          formData: ticketRecord.formData || {},
          metadata: ticketRecord.metadata || {},
          status: derivedStatus,
          requiresApproval: Boolean(ticketRecord.requiresApproval),
          approvalStatus: ticketRecord.approvalStatus,
          approvalComments: ticketRecord.approvalComments,
          rejectionReason: ticketRecord.rejectionReason,
          approvedBy: ticketRecord.approvedByUser,
          rejectedBy: ticketRecord.rejectedByUser,
          approvedAt: ticketRecord.approvedAt,
          rejectedAt: ticketRecord.rejectedAt,
          createdAt: ticketRecord.createdAt,
          updatedAt: ticketRecord.updatedAt
        }
      });
    }

    // 2. Fallback para tabela legada ServiceRequest
    if (isClientUser) {
      where.clientUserId = req.user.id;
      logger.info(`[getServiceRequestById] Filtrando por clientUserId: ${req.user.id}`);
    }

    const request = await ServiceRequest.findOne({
      where,
      include
    });

    if (!request) {
      return res.status(404).json({
        success: false,
        error: 'Solicitação não encontrada'
      });
    }

    // Serializar corretamente os dados e mapear 'user' para 'requester'
    const plain = request.get({ plain: true });

    // Parsear formData se for string JSON
    let formData = plain.formData;
    if (typeof formData === 'string') {
      try {
        formData = JSON.parse(formData);
      } catch (e) {
        // Se não for JSON válido, manter como string
      }
    }

    const serializedRequest = {
      ...plain,
      requester: plain.user, // Mapear user para requester
      formData, // Usar formData parseado
      createdAt: plain.createdAt || plain.created_at,
      updatedAt: plain.updatedAt || plain.updated_at
    };

    res.json({
      success: true,
      data: serializedRequest
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Aprovar/Rejeitar service request
 * POST /api/catalog/requests/:id/approve
 */
export const approveServiceRequest = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { approved, comments, approvedCost } = req.body;

    const serviceRequest = await ServiceRequest.findOne({
      where: {
        id,
        organizationId: req.user.organizationId
      },
      include: [
        {
          model: CatalogItem,
          as: 'catalogItem'
        }
      ]
    });

    // Fallback unificado: solicitações criadas na V2 são registos em Ticket
    if (!serviceRequest) {
      const ticket = await Ticket.findOne({
        where: { id, organizationId: req.user.organizationId },
        include: [{ model: CatalogItem, as: 'catalogItem', attributes: ['id', 'name', 'defaultApproverId'], required: false }]
      });
      if (!ticket) {
        return res.status(404).json({ error: 'Solicitação não encontrada' });
      }
      if (!ticket.requiresApproval) {
        return res.status(400).json({ error: 'Esta solicitação não requer aprovação' });
      }
      if (ticket.approvalStatus === 'approved' || ticket.approvalStatus === 'rejected') {
        return res.status(400).json({ error: 'Solicitação já foi processada' });
      }
      if (ticket.approvalStatus === 'cancelled' || ticket.metadata?.cancelledByClient) {
        return res.status(400).json({ error: 'Solicitação foi cancelada e não pode ser processada' });
      }

      const approvalCheck = canUserApproveTicket(req.user, ticket, { catalogItem: ticket.catalogItem });
      if (!approvalCheck.allowed) {
        return res.status(403).json({
          success: false,
          error: 'Sem permissão para aprovar ou rejeitar esta solicitação'
        });
      }

      const now = new Date();
      if (approved) {
        const nextMetadata = buildApprovalDecisionMetadata(
          applySlaPauseTransition(ticket.metadata, ticket.status, 'novo', now),
          req.user,
          approvalCheck.actorType,
          'approved',
          comments || null,
          now
        );
        await ticket.update({
          approvalStatus: 'approved',
          approvalComments: comments || null,
          approvedBy: approvalCheck.actorType === 'organization' ? req.user.id : null,
          approvedAt: now,
          status: 'novo',
          metadata: nextMetadata
        });
        await logTicketChange(ticket.id, req.user.id, {
          action: 'approval',
          field: 'approvalStatus',
          oldValue: 'pending',
          newValue: 'approved',
          description: `Solicitação aprovada por ${req.user.name || req.user.email}${comments ? ': ' + comments : ''}`
        });
        notificationService.notifyTicketApproved(ticket, req.user.id, req.user.name)
          .catch(err => logger.error('Erro ao notificar aprovação:', err));
      } else {
        const reason = comments || 'Sem motivo informado';
        const nextMetadata = buildApprovalDecisionMetadata(
          applySlaPauseTransition(ticket.metadata, ticket.status, 'fechado', now),
          req.user,
          approvalCheck.actorType,
          'rejected',
          reason,
          now
        );
        await ticket.update({
          approvalStatus: 'rejected',
          rejectionReason: reason,
          rejectedBy: approvalCheck.actorType === 'organization' ? req.user.id : null,
          rejectedAt: now,
          closedAt: now,
          status: 'fechado',
          metadata: nextMetadata
        });
        await logTicketChange(ticket.id, req.user.id, {
          action: 'rejection',
          field: 'approvalStatus',
          oldValue: 'pending',
          newValue: 'rejected',
          description: `Solicitação rejeitada por ${req.user.name || req.user.email}: ${reason}`
        });
        notificationService.notifyTicketRejected(ticket, req.user.id, req.user.name, reason)
          .catch(err => logger.error('Erro ao notificar rejeição:', err));
      }

      return res.json({
        success: true,
        serviceRequest: ticket,
        ticket
      });
    }

    // Aceitar tanto 'pending' quanto 'pending_approval'
    if (!['pending', 'pending_approval'].includes(serviceRequest.status)) {
      return res.status(400).json({ error: 'Solicitação já foi processada' });
    }

    const updateData = {
      approvedById: req.user.id,
      approvedAt: new Date()
    };

    if (approved) {
      updateData.status = 'approved';
      updateData.approvalComments = comments;

      // Atualizar status do ticket existente de 'aguardando_aprovacao' para 'novo'
      if (serviceRequest.ticketId) {
        const { Ticket } = await import('../models/index.js');
        await Ticket.update(
          { status: 'novo' },
          { where: { id: serviceRequest.ticketId } }
        );
        logger.info(`Service request aprovado: ${id} - Ticket ${serviceRequest.ticketId} mudou para novo`);
      } else {
        logger.warn(`Service request aprovado mas não tem ticketId: ${id}`);
      }
    } else {
      updateData.status = 'rejected';
      updateData.rejectionReason = comments;
      updateData.rejectedById = req.user.id;
      updateData.rejectedAt = new Date();

      // Cancelar/fechar o ticket associado
      if (serviceRequest.ticketId) {
        const { Ticket } = await import('../models/index.js');
        await Ticket.update(
          {
            status: 'fechado',
            resolution: `Solicitação rejeitada: ${comments || 'Sem motivo informado'}`
          },
          { where: { id: serviceRequest.ticketId } }
        );
        logger.info(`Service request rejeitado: ${id} - Ticket ${serviceRequest.ticketId} fechado`);
      }
    }

    await serviceRequest.update(updateData);

    // Enviar notificações (async - não bloqueia resposta)
    if (serviceRequest.ticketId) {
      const { Ticket } = await import('../models/index.js');
      const ticket = await Ticket.findByPk(serviceRequest.ticketId);

      if (ticket) {
        if (approved) {
          notificationService.notifyTicketApproved(ticket, req.user.id, req.user.name)
            .catch(err => logger.error('Erro ao notificar aprovação:', err));
        } else {
          // Notificar rejeição (usando tipo ticket_rejected)
          notificationService.createNotification({
            recipientId: ticket.requesterId,
            recipientType: ticket.requesterType === 'client' ? 'client' : 'organization',
            organizationId: ticket.organizationId,
            type: 'ticket_rejected',
            title: 'Solicitação Rejeitada',
            message: `Solicitação #${ticket.ticketNumber} foi rejeitada`,
            ticketId: ticket.id,
            link: `/tickets/${ticket.id}`,
            priority: 'high',
            data: {
              ticketNumber: ticket.ticketNumber,
              rejectionReason: comments || 'Sem motivo informado'
            },
            actorId: req.user.id,
            actorType: 'organization',
            actorName: req.user.name
          }).catch(err => logger.error('Erro ao notificar rejeição:', err));
        }
      }
    }

    res.json({
      success: true,
      serviceRequest
    });
  } catch (error) {
    next(error);
  }
};

// ==================== PORTAL DO CLIENTE ====================

/**
 * Portal do cliente - Hierarquia de categorias
 * GET /api/catalog/portal/categories
 * 
 * For client users, this endpoint filters categories based on their
 * effective catalog access permissions (Requirements: 4.1)
 */
export const getPortalCategories = async (req, res, next) => {
  try {
    // Check if user is a client user
    const isClientUser = req.user.userType === 'client' || String(req.user.role || '').startsWith('client-');

    // For client users, use the catalog access service to filter categories
    if (isClientUser && req.user.id) {
      try {
        const accessibleCategories = await catalogAccessService.getAccessibleCategories(req.user.id);
        
        return res.json({
          success: true,
          categories: accessibleCategories
        });
      } catch (accessError) {
        logger.error(`[getCatalogItems] ACL check failed for client user ${req.user.id}:`, accessError);
        return res.status(503).json({
          success: false,
          error: 'Não foi possível validar permissões de acesso ao catálogo. Tente novamente.'
        });
      }
    }

    // Standard filtering for organization users or fallback
    const tree = await catalogService.getCategoryHierarchy(
      req.user.organizationId,
      { includeInactive: false }
    );

    res.json({
      success: true,
      categories: tree
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Portal do cliente - Itens de uma categoria
 * GET /api/catalog/portal/categories/:categoryId/items
 * 
 * For client users, this endpoint filters items based on their
 * effective catalog access permissions (Requirements: 4.1, 4.2)
 */
export const getPortalCategoryItems = async (req, res, next) => {
  try {
    const { categoryId } = req.params;

    // Check if user is a client user
    const isClientUser = req.user.userType === 'client' || String(req.user.role || '').startsWith('client-');

    // For client users, use the catalog access service to filter items
    if (isClientUser && req.user.id) {
      try {
        const filteredItems = await catalogAccessService.filterCatalog(req.user.id, {
          categoryId
        });

        return res.json({
          success: true,
          items: filteredItems
        });
      } catch (accessError) {
        logger.error(`[getCatalogItems] ACL check failed for client user ${req.user.id}:`, accessError);
        return res.status(503).json({
          success: false,
          error: 'Não foi possível validar permissões de acesso ao catálogo. Tente novamente.'
        });
      }
    }

    // Standard filtering for organization users or fallback
    const items = await catalogService.searchCatalogItems(
      req.user.organizationId,
      {
        categoryId,
        includeInactive: false,
        recursive: false
      }
    );

    res.json({
      success: true,
      items
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Portal do cliente - Itens mais populares
 * GET /api/catalog/portal/popular?limit=10&itemType=incident
 * 
 * For client users, this endpoint filters items based on their
 * effective catalog access permissions (Requirements: 4.1, 4.2)
 */
export const getPortalPopularItems = async (req, res, next) => {
  try {
    const { limit = 10, itemType } = req.query;

    // Check if user is a client user
    const isClientUser = req.user.userType === 'client' || String(req.user.role || '').startsWith('client-');

    // For client users, filter popular items by access permissions
    if (isClientUser && req.user.id) {
      try {
        // Get all accessible items first
        const filteredItems = await catalogAccessService.filterCatalog(req.user.id, {
          itemType: itemType || null
        });

        // Sort by requestCount (popularity) and limit
        const popularItems = filteredItems
          .sort((a, b) => (b.requestCount || 0) - (a.requestCount || 0))
          .slice(0, parseInt(limit));

        return res.json({
          success: true,
          items: popularItems
        });
      } catch (accessError) {
        logger.error(`[getCatalogItems] ACL check failed for client user ${req.user.id}:`, accessError);
        return res.status(503).json({
          success: false,
          error: 'Não foi possível validar permissões de acesso ao catálogo. Tente novamente.'
        });
      }
    }

    // Standard filtering for organization users or fallback
    const items = await catalogService.getMostPopularItems(
      req.user.organizationId,
      parseInt(limit),
      itemType || null
    );

    res.json({
      success: true,
      items
    });
  } catch (error) {
    next(error);
  }
};

// ==================== ESTATÍSTICAS ====================

/**
 * Estatísticas do catálogo
 * GET /api/catalog/statistics
 */
export const getCatalogStatistics = async (req, res, next) => {
  try {
    // Estatísticas básicas com fallback
    const totalCategories = await CatalogCategory.count({
      where: {
        organizationId: req.user.organizationId,
        isActive: true
      }
    }).catch(() => 0);

    const totalItems = await CatalogItem.count({
      where: {
        organizationId: req.user.organizationId,
        isActive: true
      }
    }).catch(() => 0);

    const totalRequests = await Ticket.count({
      where: {
        organizationId: req.user.organizationId,
        catalogItemId: { [Op.ne]: null }
      }
    }).catch(() => 0);

    const pendingApprovals = await Ticket.count({
      where: {
        organizationId: req.user.organizationId,
        catalogItemId: { [Op.ne]: null },
        [Op.or]: [
          { approvalStatus: 'pending' },
          { status: 'aguardando_aprovacao' }
        ]
      }
    }).catch(() => 0);

    // Estatísticas avançadas (opcional)
    let statsByType = {};
    let mostPopular = [];

    try {
      statsByType = await catalogService.getStatisticsByType(
        req.user.organizationId
      );
    } catch (error) {
      logger.error('Erro ao obter estatísticas por tipo:', error);
      statsByType = {};
    }

    try {
      mostPopular = await catalogService.getMostPopularItems(
        req.user.organizationId,
        5
      );
    } catch (error) {
      logger.error('Erro ao obter itens populares:', error);
      mostPopular = [];
    }

    res.json({
      success: true,
      statistics: {
        totalCategories,
        totalItems,
        totalRequests,
        pendingApprovals,
        byType: statsByType,
        mostPopular
      }
    });
  } catch (error) {
    logger.error('Erro ao obter estatísticas do catálogo:', error);
    next(error);
  }
};

/**
 * Analytics do catálogo
 * GET /api/catalog/analytics
 */
export const getAnalytics = async (req, res, next) => {
  try {
    const { period = 30 } = req.query;
    const periodDays = parseInt(period) || 30;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - periodDays);

    const { Ticket } = await import('../models/index.js');

    // Total de solicitações no período (tickets que vieram do catálogo)
    const totalRequests = await Ticket.count({
      where: {
        organizationId: req.user.organizationId,
        catalogItemId: { [Op.ne]: null },
        createdAt: { [Op.gte]: startDate }
      }
    });

    // Solicitações por status de aprovação
    const requestsByStatus = await Ticket.findAll({
      where: {
        organizationId: req.user.organizationId,
        catalogItemId: { [Op.ne]: null },
        requiresApproval: true,
        createdAt: { [Op.gte]: startDate }
      },
      attributes: [
        'approvalStatus',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      group: ['approvalStatus'],
      raw: true
    });

    // Itens mais solicitados
    const topItems = await Ticket.findAll({
      where: {
        organizationId: req.user.organizationId,
        catalogItemId: { [Op.ne]: null },
        createdAt: { [Op.gte]: startDate }
      },
      attributes: [
        'catalogItemId',
        [sequelize.fn('COUNT', sequelize.col('Ticket.id')), 'count']
      ],
      include: [
        {
          model: CatalogItem,
          as: 'catalogItem',
          attributes: ['id', 'name', 'icon']
        }
      ],
      group: ['catalogItemId', 'catalogItem.id', 'catalogItem.name', 'catalogItem.icon'],
      order: [[sequelize.fn('COUNT', sequelize.col('Ticket.id')), 'DESC']],
      limit: 10,
      raw: false
    });

    // Tempo médio de aprovação (em horas)
    const approvedRequests = await Ticket.findAll({
      where: {
        organizationId: req.user.organizationId,
        catalogItemId: { [Op.ne]: null },
        requiresApproval: true,
        approvalStatus: 'approved',
        approvedAt: { [Op.gte]: startDate }
      },
      attributes: ['createdAt', 'approvedAt'],
      raw: true
    });

    let avgApprovalTime = 0;
    if (approvedRequests.length > 0) {
      const totalTime = approvedRequests.reduce((sum, req) => {
        const created = new Date(req.createdAt);
        const approved = new Date(req.approvedAt);
        return sum + (approved - created);
      }, 0);
      avgApprovalTime = Math.round(totalTime / approvedRequests.length / (1000 * 60 * 60)); // horas
    }

    // Solicitações por dia (últimos 7 dias)
    const last7Days = [];
    for (let i = 6; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      date.setHours(0, 0, 0, 0);

      const nextDate = new Date(date);
      nextDate.setDate(nextDate.getDate() + 1);

      const count = await Ticket.count({
        where: {
          organizationId: req.user.organizationId,
          catalogItemId: { [Op.ne]: null },
          createdAt: {
            [Op.gte]: date,
            [Op.lt]: nextDate
          }
        }
      });

      last7Days.push({
        date: date.toISOString().split('T')[0],
        count
      });
    }

    // Taxa de aprovação
    const totalProcessed = requestsByStatus
      .filter(r => r.approvalStatus === 'approved' || r.approvalStatus === 'rejected')
      .reduce((sum, r) => sum + parseInt(r.count), 0);

    const totalApproved = requestsByStatus
      .find(r => r.approvalStatus === 'approved')?.count || 0;

    const approvalRate = totalProcessed > 0
      ? Math.round((totalApproved / totalProcessed) * 100)
      : 0;

    // Tempo médio de resolução (tickets do catálogo que foram resolvidos ou fechados)
    let avgResolutionTime = 0;
    const resolvedTickets = await Ticket.findAll({
      where: {
        organizationId: req.user.organizationId,
        catalogItemId: { [Op.ne]: null },
        status: { [Op.in]: ['resolvido', 'fechado'] },
        createdAt: { [Op.gte]: startDate }
      },
      attributes: ['createdAt', 'resolvedAt', 'closedAt'],
      raw: true
    });

    const validResolved = resolvedTickets.filter((t) => t.resolvedAt || t.closedAt);
    if (validResolved.length > 0) {
      const totalTime = validResolved.reduce((sum, ticket) => {
        const created = new Date(ticket.createdAt);
        const resolved = new Date(ticket.resolvedAt || ticket.closedAt);
        return sum + Math.max(0, resolved - created);
      }, 0);
      avgResolutionTime = Math.round(totalTime / validResolved.length / (1000 * 60 * 60)); // horas
    }

    // Taxa de conclusão (tickets do catálogo resolvidos ou fechados)
    let completionRate = 0;
    if (totalRequests > 0) {
      completionRate = Math.round((resolvedTickets.length / totalRequests) * 100);
    }

    // Categorias mais populares no período
    const allPeriodTickets = await Ticket.findAll({
      where: {
        organizationId: req.user.organizationId,
        catalogItemId: { [Op.ne]: null },
        createdAt: { [Op.gte]: startDate }
      },
      attributes: [
        'id',
        'catalogCategoryId',
        'requesterType',
        'requesterClientUserId',
        'requesterOrgUserId',
        'requesterUserId',
        'approvalStatus',
        'rejectionReason'
      ],
      include: [
        { model: CatalogCategory, as: 'catalogCategory', attributes: ['id', 'name', 'color'], required: false },
        { model: ClientUser, as: 'requesterClientUser', attributes: ['id', 'name', 'email'], required: false },
        { model: OrganizationUser, as: 'requesterOrgUser', attributes: ['id', 'name', 'email'], required: false },
        { model: User, as: 'requesterUser', attributes: ['id', 'name', 'email'], required: false }
      ]
    });

    const categoryAgg = new Map();
    const requesterAgg = new Map();
    const rejectionReasonAgg = new Map();

    allPeriodTickets.forEach((t) => {
      if (t.catalogCategory) {
        const catId = t.catalogCategory.id;
        const entry = categoryAgg.get(catId) || {
          id: catId,
          name: t.catalogCategory.name,
          color: t.catalogCategory.color || '#3B82F6',
          requestCount: 0
        };
        entry.requestCount += 1;
        categoryAgg.set(catId, entry);
      }

      const actor = t.requesterClientUser || t.requesterOrgUser || t.requesterUser;
      if (actor?.id) {
        const key = `${t.requesterType || 'user'}:${actor.id}`;
        const entry = requesterAgg.get(key) || {
          id: actor.id,
          name: actor.name || actor.email || 'Utilizador',
          email: actor.email || '',
          requestCount: 0
        };
        entry.requestCount += 1;
        requesterAgg.set(key, entry);
      }

      if (t.approvalStatus === 'rejected' && t.rejectionReason && String(t.rejectionReason).trim()) {
        const reason = String(t.rejectionReason).trim();
        rejectionReasonAgg.set(reason, (rejectionReasonAgg.get(reason) || 0) + 1);
      }
    });

    const topCategories = Array.from(categoryAgg.values())
      .sort((a, b) => b.requestCount - a.requestCount)
      .slice(0, 8);

    const topRequesters = Array.from(requesterAgg.values())
      .sort((a, b) => b.requestCount - a.requestCount)
      .slice(0, 8);

    const topRejectionReasonEntry = Array.from(rejectionReasonAgg.entries())
      .sort((a, b) => b[1] - a[1])[0];
    const topRejectionReason = topRejectionReasonEntry ? topRejectionReasonEntry[0] : null;

    res.json({
      success: true,
      data: {
        period: periodDays,
        summary: {
          totalRequests,
          avgApprovalTime,
          avgResolutionTime,
          approvalRate,
          completionRate
        },
        requestsByStatus: requestsByStatus.reduce((acc, item) => {
          acc[item.approvalStatus || 'none'] = parseInt(item.count, 10);
          return acc;
        }, {}),
        topItems: topItems.map(item => ({
          id: item.catalogItemId,
          name: item.catalogItem?.name,
          icon: item.catalogItem?.icon,
          count: parseInt(item.get('count'), 10)
        })),
        topCategories,
        topRequesters,
        topRejectionReason,
        timeline: last7Days
      }
    });
  } catch (error) {
    logger.error('Erro ao obter analytics:', error);
    next(error);
  }
};

export default {
  // Categorias
  getCatalogCategories,
  getCategoryById,
  createCatalogCategory,
  updateCatalogCategory,
  deleteCatalogCategory,
  // Itens
  getCatalogItems,
  getCatalogItemById,
  createCatalogItem,
  updateCatalogItem,
  deleteCatalogItem,
  // Service Requests
  createServiceRequest,
  getServiceRequests,
  getServiceRequestById,
  approveServiceRequest,
  // Portal do Cliente
  getPortalCategories,
  getPortalCategoryItems,
  getPortalPopularItems,
  // Estatísticas
  getCatalogStatistics,
  getAnalytics
};
