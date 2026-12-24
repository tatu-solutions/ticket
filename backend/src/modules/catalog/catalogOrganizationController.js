/**
 * Catalog Organization Controller
 * 
 * Controller específico para usuários da organização acessarem o catálogo
 * com controle de acesso (ACL) aplicado.
 * 
 * Diferente do catalogController.js (admin), este controller:
 * - Filtra categorias e itens por ACL
 * - Cria tickets diretamente a partir de itens do catálogo
 * - Aplica configurações do item (direção, departamento, aprovação, etc.)
 */

import { CatalogCategory, CatalogItem } from './catalogModel.js';
import { Ticket, Attachment, OrganizationUser, ClientUser, User } from '../models/index.js';
import notificationService from '../notifications/notificationService.js';
import { notifyTicketWatchers } from '../../services/watcherNotificationService.js';
import logger from '../../config/logger.js';
import { Op } from 'sequelize';
import { 
  hasAccess, 
  filterAccessibleCategories, 
  filterAccessibleItems,
  getEffectiveAccess 
} from '../catalogAccess/catalogAccessController.js';

/**
 * Gerar número de ticket único
 */
async function generateTicketNumber() {
  const lastTicket = await Ticket.findOne({
    order: [['createdAt', 'DESC']],
    attributes: ['ticketNumber']
  });

  if (!lastTicket || !lastTicket.ticketNumber) {
    return 'TKT-000001';
  }

  // Extrair número do último ticket (formato: TKT-XXXXXX)
  const lastNumber = parseInt(lastTicket.ticketNumber.split('-')[1] || '0');
  const nextNumber = (lastNumber + 1).toString().padStart(6, '0');

  return `TKT-${nextNumber}`;
}

/**
 * Obter categorias acessíveis pelo usuário (com hierarquia)
 * 
 * @route GET /api/catalog/organization/categories
 * @access Private (Organization Users)
 */
export const getOrganizationCategories = async (req, res, next) => {
  try {
    const user = req.user;
    const { includeInactive } = req.query;
    
    const where = { 
      organizationId: user.organizationId,
      parentCategoryId: null // Apenas categorias raiz
    };
    
    if (!includeInactive) {
      where.isActive = true;
    }
    
    // Buscar categorias raiz
    const rootCategories = await CatalogCategory.findAll({
      where,
      order: [['order', 'ASC'], ['name', 'ASC']]
    });
    
    // Função recursiva para carregar subcategorias
    const loadSubcategories = async (category) => {
      const subcategories = await CatalogCategory.findAll({
        where: {
          organizationId: user.organizationId,
          parentCategoryId: category.id,
          ...(includeInactive ? {} : { isActive: true })
        },
        order: [['order', 'ASC'], ['name', 'ASC']]
      });
      
      // Carregar subcategorias recursivamente
      for (const subcat of subcategories) {
        subcat.dataValues.subcategories = await loadSubcategories(subcat);
      }
      
      return subcategories;
    };
    
    // Carregar hierarquia completa
    const categoriesWithHierarchy = [];
    for (const category of rootCategories) {
      const categoryData = category.toJSON();
      categoryData.subcategories = await loadSubcategories(category);
      categoriesWithHierarchy.push(categoryData);
    }
    
    // Filtrar por ACL
    const accessibleCategories = await filterAccessibleCategories(user, categoriesWithHierarchy);
    
    res.json({
      success: true,
      categories: accessibleCategories
    });
  } catch (error) {
    logger.error('Erro ao obter categorias da organização:', error);
    next(error);
  }
};

/**
 * Obter itens acessíveis de uma categoria
 * 
 * @route GET /api/catalog/organization/items
 * @access Private (Organization Users)
 */
export const getOrganizationItems = async (req, res, next) => {
  try {
    const user = req.user;
    const { categoryId, search, includeInactive } = req.query;
    
    const where = { 
      organizationId: user.organizationId
    };
    
    if (categoryId) {
      where.categoryId = categoryId;
    }
    
    if (!includeInactive) {
      where.isActive = true;
    }
    
    if (search) {
      where[Op.or] = [
        { name: { [Op.iLike]: `%${search}%` } },
        { shortDescription: { [Op.iLike]: `%${search}%` } }
      ];
    }
    
    const items = await CatalogItem.findAll({
      where,
      include: [
        {
          model: CatalogCategory,
          as: 'category',
          attributes: ['id', 'name', 'icon', 'color']
        }
      ],
      order: [['order', 'ASC'], ['requestCount', 'DESC'], ['name', 'ASC']]
    });
    
    // Filtrar por ACL
    const accessibleItems = await filterAccessibleItems(user, items);
    
    res.json({
      success: true,
      items: accessibleItems
    });
  } catch (error) {
    logger.error('Erro ao obter itens da organização:', error);
    next(error);
  }
};

/**
 * Obter item específico (com verificação de acesso)
 * 
 * @route GET /api/catalog/organization/items/:id
 * @access Private (Organization Users)
 */
export const getOrganizationItemById = async (req, res, next) => {
  try {
    const user = req.user;
    const { id } = req.params;
    
    const item = await CatalogItem.findOne({
      where: {
        id,
        organizationId: user.organizationId
      },
      include: [
        {
          model: CatalogCategory,
          as: 'category',
          attributes: ['id', 'name', 'icon', 'color']
        }
      ]
    });
    
    if (!item) {
      return res.status(404).json({
        success: false,
        error: 'Item não encontrado'
      });
    }
    
    // Verificar acesso
    const hasAccessToItem = await hasAccess(user, 'item', item.id);
    if (!hasAccessToItem) {
      return res.status(403).json({
        success: false,
        error: 'Não tem permissão para aceder a este item'
      });
    }
    
    res.json({
      success: true,
      item
    });
  } catch (error) {
    logger.error('Erro ao obter item da organização:', error);
    next(error);
  }
};

/**
 * Criar ticket a partir de item do catálogo
 * 
 * @route POST /api/catalog/organization/items/:id/ticket
 * @access Private (Organization Users)
 */
export const createTicketFromCatalogItem = async (req, res, next) => {
  try {
    const user = req.user;
    const { id } = req.params;
    
    // Processar formData do multipart/form-data
    let formData = {};
    if (req.body.formData) {
      try {
        formData = typeof req.body.formData === 'string' 
          ? JSON.parse(req.body.formData) 
          : req.body.formData;
      } catch (error) {
        logger.error('Erro ao parsear formData:', error);
        return res.status(400).json({
          success: false,
          error: 'Dados do formulário inválidos'
        });
      }
    }
    
    // Garantir que formData existe
    const transformedData = formData || {};
    
    // Buscar item do catálogo
    const item = await CatalogItem.findOne({
      where: {
        id,
        organizationId: user.organizationId,
        isActive: true
      }
    });
    
    if (!item) {
      return res.status(404).json({
        success: false,
        error: 'Item do catálogo não encontrado'
      });
    }
    
    // Verificar acesso
    const hasAccessToItem = await hasAccess(user, 'item', item.id);
    if (!hasAccessToItem) {
      return res.status(403).json({
        success: false,
        error: 'Não tem permissão para solicitar este serviço'
      });
    }
    
    // Validar campos obrigatórios do formulário (aceitando 0 e false como valores válidos)
    if (Array.isArray(item.customFields) && item.customFields.length > 0) {
      for (const field of item.customFields) {
        if (!field?.required || !field?.name) continue;
        const val = transformedData[field.name];
        const isEmpty =
          val === undefined ||
          val === null ||
          (typeof val === 'string' && val.trim() === '') ||
          (Array.isArray(val) && val.length === 0);
        if (isEmpty) {
          return res.status(400).json({
            success: false,
            error: `Campo obrigatório não preenchido: ${field.label || field.name}`
          });
        }
      }
    }

    const { initSlaStateForStatus, normalizePriorityKey } = await import('../../utils/slaPauseHelper.js');

    // Extrair campos especiais enviados pelo formulário sem poluir customFields nem a descrição
    const additionalDetails = typeof transformedData.additionalDetails === 'string'
      ? transformedData.additionalDetails.trim()
      : '';
    const rawUserPriority = transformedData.userPriority || req.body.userPriority || null;
    const expectedResolutionTime = transformedData.expectedResolutionTime || req.body.expectedResolutionTime || null;
    const rawWatchers = transformedData.watchers || req.body.watchers || [];
    const orgWatchers = Array.isArray(rawWatchers)
      ? rawWatchers.map((w) => String(w || '').trim()).filter(Boolean)
      : [];

    const SPECIAL_KEYS = new Set(['additionalDetails', 'userPriority', 'expectedResolutionTime', 'watchers', 'attachments']);
    const customFields = {};
    for (const [key, value] of Object.entries(transformedData || {})) {
      if (SPECIAL_KEYS.has(key)) continue;
      if (value === undefined || value === null || value === '') continue;
      const field = item.customFields?.find((f) => f.name === key);
      customFields[key] = {
        label: field ? field.label : key,
        value,
        type: field?.type || 'text'
      };
    }

    // Descrição limpa em HTML (compatível com TicketDetail sem Markdown cru)
    const description = additionalDetails
      || (item.fullDescription ? `<p>${item.fullDescription}</p>` : '<p>Solicitação de serviço do catálogo</p>');

    // Gerar número do ticket
    const ticketNumber = await generateTicketNumber();

    const ticketStatus = item.requiresApproval ? 'aguardando_aprovacao' : 'novo';
    const resolvedPriority = normalizePriorityKey(rawUserPriority || item.defaultPriority) || 'media';
    const estimatedDeliveryDays = item.estimatedDeliveryTime
      ? Math.max(1, Math.ceil(Number(item.estimatedDeliveryTime) / 24))
      : null;

    // Criar ticket com configurações do item
    const ticketData = {
      ticketNumber,
      organizationId: user.organizationId,
      subject: `[Catálogo] ${item.name}`,
      description,
      catalogCategoryId: item.categoryId,
      catalogItemId: item.id,
      priority: resolvedPriority,
      priorityId: item.priorityId,
      typeId: item.typeId,
      slaId: item.slaId,
      directionId: item.defaultDirectionId,
      departmentId: item.defaultDepartmentId,
      sectionId: item.defaultSectionId,
      requiresApproval: item.requiresApproval,
      approvalStatus: item.requiresApproval ? 'pending' : null,
      customFields,
      formData: transformedData,
      metadata: {
        catalogItem: {
          id: item.id,
          name: item.name,
          type: item.itemType || 'service',
          estimatedDeliveryTime: item.estimatedDeliveryTime || null,
          estimatedCost: item.estimatedCost || null,
          costCurrency: item.costCurrency || 'EUR'
        },
        clientRequest: {
          userPriority: rawUserPriority || null,
          expectedResolutionTime: expectedResolutionTime || null
        },
        slaState: initSlaStateForStatus(ticketStatus)
      },
      dueDate: expectedResolutionTime ? new Date(expectedResolutionTime) : null,
      orgWatchers,
      estimatedCost: item.estimatedCost,
      estimatedDeliveryDays,
      status: ticketStatus,
      // Requester polimórfico + legado (organization user)
      requesterType: 'organization',
      requesterOrgUserId: user.id,
      requesterId: user.id
    };

    const ticket = await Ticket.create(ticketData);

    // Salvar anexos enviados via multipart/form-data (upload.array('attachments', 10))
    if (Array.isArray(req.files) && req.files.length > 0) {
      await Promise.all(
        req.files.map((file) =>
          Attachment.create({
            ticketId: ticket.id,
            filename: file.filename,
            originalName: file.originalname,
            mimetype: file.mimetype,
            size: file.size,
            path: file.path,
            uploadedById: user.id,
            uploadedByType: 'organization',
            uploadedByOrgUserId: user.id
          })
        )
      );
    }

    // Incrementar contador de popularidade
    await item.increment('requestCount');

    // Disparar notificações (async, não bloqueante)
    Ticket.findByPk(ticket.id, {
      include: [
        { model: User, as: 'requesterUser', attributes: ['id', 'name', 'email'], required: false },
        { model: OrganizationUser, as: 'requesterOrgUser', attributes: ['id', 'name', 'email'], required: false },
        { model: ClientUser, as: 'requesterClientUser', attributes: ['id', 'name', 'email'], required: false },
        { model: OrganizationUser, as: 'assignee', attributes: ['id', 'name', 'email'], required: false }
      ]
    })
      .then(async (fullTicket) => {
        if (!fullTicket) return;
        await notificationService.notifyTicketCreated(fullTicket, user.id, 'organization');
        await notifyTicketWatchers(fullTicket, 'created');
      })
      .catch((err) => logger.warn('Falha não-crítica ao notificar ticket de catálogo org:', err.message));
    
    logger.info(`Ticket criado via catálogo: ${ticket.ticketNumber} - Item: ${item.name} - Usuário: ${user.name}`);
    
    res.json({
      success: true,
      ticket,
      requiresApproval: item.requiresApproval,
      message: item.requiresApproval 
        ? 'Solicitação enviada para aprovação' 
        : 'Ticket criado com sucesso'
    });
  } catch (error) {
    logger.error('Erro ao criar ticket via catálogo:', error);
    next(error);
  }
};

export default {
  getOrganizationCategories,
  getOrganizationItems,
  getOrganizationItemById,
  createTicketFromCatalogItem,
  getEffectiveAccess // Re-exportar do catalogAccessController
};
