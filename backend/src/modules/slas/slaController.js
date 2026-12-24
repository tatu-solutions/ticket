import SLA from './slaModel.js';
import { Op } from 'sequelize';

// GET /api/slas - Listar todos os SLAs
export const getSLAs = async (req, res, next) => {
  try {
    const organizationId = req.user.organizationId;

    const slas = await SLA.findAll({
      where: { organizationId },
      order: [
        ['priority', 'ASC'],
        ['name', 'ASC'],
      ],
    });

    res.json({
      success: true,
      slas,
      total: slas.length,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/slas/:id - Obter SLA por ID
export const getSLAById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const organizationId = req.user.organizationId;

    const sla = await SLA.findOne({
      where: { id, organizationId },
    });

    if (!sla) {
      return res.status(404).json({
        success: false,
        error: 'SLA não encontrado',
      });
    }

    res.json({
      success: true,
      sla,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/slas/priority/:priority - Obter SLA por prioridade
export const getSLAByPriority = async (req, res, next) => {
  try {
    const { priority } = req.params;
    const organizationId = req.user.organizationId;

    const sla = await SLA.findOne({
      where: { priority, organizationId },
    });

    if (!sla) {
      return res.status(404).json({
        success: false,
        error: 'SLA não encontrado para esta prioridade',
      });
    }

    res.json({
      success: true,
      sla,
    });
  } catch (error) {
    next(error);
  }
};

const SLA_MANAGER_ROLES = ['org-admin', 'admin', 'super-admin', 'provider-admin', 'org-manager'];

// POST /api/slas - Criar novo SLA
export const createSLA = async (req, res, next) => {
  try {
    const { name, priority, responseTimeMinutes, resolutionTimeMinutes, description, isActive } = req.body;
    const organizationId = req.user.organizationId;

    // Permitir roles administrativas/gestão (além do middleware requirePermission)
    if (!SLA_MANAGER_ROLES.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: 'Apenas administradores ou gestores com permissão podem criar SLAs',
      });
    }

    const respMin = Number(responseTimeMinutes);
    const resolMin = Number(resolutionTimeMinutes);
    if (!name || !String(name).trim() || !priority) {
      return res.status(400).json({
        success: false,
        error: 'Nome e prioridade são obrigatórios',
      });
    }
    if (!Number.isFinite(respMin) || respMin <= 0 || !Number.isFinite(resolMin) || resolMin <= 0) {
      return res.status(400).json({
        success: false,
        error: 'Tempos de resposta e resolução devem ser maiores que zero',
      });
    }
    if (resolMin < respMin) {
      return res.status(400).json({
        success: false,
        error: 'O tempo de resolução deve ser maior ou igual ao tempo de primeira resposta',
      });
    }

    // Evitar apenas nomes duplicados na organização (permitindo múltiplos SLAs por prioridade para serviços/contratos VIP)
    const existingByName = await SLA.findOne({
      where: { name: String(name).trim(), organizationId },
    });

    if (existingByName) {
      return res.status(400).json({
        success: false,
        error: 'Já existe um SLA com este nome nesta organização',
      });
    }

    const sla = await SLA.create({
      name: String(name).trim(),
      priority,
      responseTimeMinutes: respMin,
      resolutionTimeMinutes: resolMin,
      ...(description !== undefined ? { description } : {}),
      ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
      organizationId,
    });


    res.status(201).json({
      success: true,
      message: 'SLA criado com sucesso',
      sla,
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/slas/:id - Atualizar SLA
export const updateSLA = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, priority, responseTimeMinutes, resolutionTimeMinutes, description, isActive } = req.body;
    const organizationId = req.user.organizationId;

    if (!SLA_MANAGER_ROLES.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: 'Apenas administradores ou gestores com permissão podem atualizar SLAs',
      });
    }

    const sla = await SLA.findOne({
      where: { id, organizationId },
    });

    if (!sla) {
      return res.status(404).json({
        success: false,
        error: 'SLA não encontrado',
      });
    }

    const nextResp = responseTimeMinutes !== undefined ? Number(responseTimeMinutes) : sla.responseTimeMinutes;
    const nextResol = resolutionTimeMinutes !== undefined ? Number(resolutionTimeMinutes) : sla.resolutionTimeMinutes;
    if (!Number.isFinite(nextResp) || nextResp <= 0 || !Number.isFinite(nextResol) || nextResol <= 0) {
      return res.status(400).json({
        success: false,
        error: 'Tempos de resposta e resolução devem ser maiores que zero',
      });
    }
    if (nextResol < nextResp) {
      return res.status(400).json({
        success: false,
        error: 'O tempo de resolução deve ser maior ou igual ao tempo de primeira resposta',
      });
    }

    if (name && String(name).trim() !== sla.name) {
      const existingByName = await SLA.findOne({
        where: { name: String(name).trim(), organizationId, id: { [Op.ne]: id } },
      });
      if (existingByName) {
        return res.status(400).json({
          success: false,
          error: 'Já existe um SLA com este nome nesta organização',
        });
      }
    }

    const oldData = { ...sla.toJSON() };

    await sla.update({
      name,
      priority,
      responseTimeMinutes,
      resolutionTimeMinutes,
    });


    res.json({
      success: true,
      message: 'SLA atualizado com sucesso',
      sla,
    });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/slas/:id - Eliminar SLA
export const deleteSLA = async (req, res, next) => {
  try {
    const { id } = req.params;
    const organizationId = req.user.organizationId;

    if (!SLA_MANAGER_ROLES.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: 'Apenas administradores ou gestores com permissão podem eliminar SLAs',
      });
    }

    const sla = await SLA.findOne({
      where: { id, organizationId },
    });

    if (!sla) {
      return res.status(404).json({
        success: false,
        error: 'SLA não encontrado',
      });
    }

    const slaData = { ...sla.toJSON() };
    await sla.destroy();


    res.json({
      success: true,
      message: 'SLA eliminado com sucesso',
    });
  } catch (error) {
    next(error);
  }
};
