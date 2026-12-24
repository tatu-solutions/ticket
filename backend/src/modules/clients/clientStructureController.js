import { Direction, Department, Section, Client, ClientUser, User, OrganizationUser } from '../models/index.js';
import { Op } from 'sequelize';
import crypto from 'crypto';
import logger from '../../config/logger.js';

export const normalizeOptionalUuid = (value) => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  }
  return value;
};

export const normalizeOptionalText = (value) => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  }
  return value;
};

const generateTempPassword = () => crypto.randomBytes(6).toString('base64url').slice(0, 10);

// ==================== DIRECTIONS ====================

// GET /api/client/directions - Listar direções do cliente
export const getDirections = async (req, res, next) => {
  try {
    const organizationId = req.user.organizationId;
    const clientId = req.user.clientId;

    const directions = await Direction.findAll({
      where: {
        organizationId,
        clientId
      },
      include: [
        {
          model: User,
          as: 'manager',
          attributes: ['id', 'name', 'email']
        }
      ],
      order: [['name', 'ASC']]
    });

    res.json({
      success: true,
      directions
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/client/directions - Criar direção
export const createDirection = async (req, res, next) => {
  try {
    const { name, description, code, managerId } = req.body;
    const organizationId = req.user.organizationId;
    const clientId = req.user.clientId || req.user.id;

    if (req.user.role !== 'client-admin') {
      return res.status(403).json({
        success: false,
        error: 'Apenas administradores do cliente podem criar direções'
      });
    }

    const direction = await Direction.create({
      name: name?.trim(),
      description: normalizeOptionalText(description),
      code: normalizeOptionalText(code),
      managerId: normalizeOptionalUuid(managerId) ?? null,
      organizationId,
      clientId
    });

    logger.info(`Direção criada por cliente: ${direction.name} (${clientId})`);

    res.status(201).json({
      success: true,
      message: 'Direção criada com sucesso',
      direction
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/client/directions/:id - Atualizar direção
export const updateDirection = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, description, code, managerId, isActive } = req.body;
    const organizationId = req.user.organizationId;
    const clientId = req.user.clientId || req.user.id;

    if (req.user.role !== 'client-admin') {
      return res.status(403).json({
        success: false,
        error: 'Apenas administradores do cliente podem atualizar direções'
      });
    }

    const direction = await Direction.findOne({
      where: { id, organizationId, clientId }
    });

    if (!direction) {
      return res.status(404).json({
        success: false,
        error: 'Direção não encontrada'
      });
    }

    await direction.update({
      ...(name !== undefined ? { name: name?.trim() } : {}),
      ...(description !== undefined ? { description: normalizeOptionalText(description) } : {}),
      ...(code !== undefined ? { code: normalizeOptionalText(code) } : {}),
      ...(managerId !== undefined ? { managerId: normalizeOptionalUuid(managerId) } : {}),
      ...(isActive !== undefined ? { isActive } : {})
    });

    res.json({
      success: true,
      message: 'Direção atualizada com sucesso',
      direction
    });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/client/directions/:id - Desativar direção
export const deleteDirection = async (req, res, next) => {
  try {
    const { id } = req.params;
    const organizationId = req.user.organizationId;
    const clientId = req.user.clientId || req.user.id;

    if (req.user.role !== 'client-admin') {
      return res.status(403).json({
        success: false,
        error: 'Apenas administradores do cliente podem desativar direções'
      });
    }

    const direction = await Direction.findOne({
      where: { id, organizationId, clientId }
    });

    if (!direction) {
      return res.status(404).json({
        success: false,
        error: 'Direção não encontrada'
      });
    }

    await direction.update({ isActive: false });

    res.json({
      success: true,
      message: 'Direção desativada com sucesso'
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/client/directions/:id/activate - Reativar direção
export const reactivateDirection = async (req, res, next) => {
  try {
    const { id } = req.params;
    const organizationId = req.user.organizationId;
    const clientId = req.user.clientId || req.user.id;

    if (req.user.role !== 'client-admin') {
      return res.status(403).json({
        success: false,
        error: 'Apenas administradores do cliente podem reativar direções'
      });
    }

    const direction = await Direction.findOne({
      where: { id, organizationId, clientId }
    });

    if (!direction) {
      return res.status(404).json({
        success: false,
        error: 'Direção não encontrada'
      });
    }

    await direction.update({ isActive: true });

    res.json({
      success: true,
      message: 'Direção reativada com sucesso',
      direction
    });
  } catch (error) {
    next(error);
  }
};

// ==================== DEPARTMENTS ====================

// GET /api/client/departments - Listar departamentos do cliente
export const getDepartments = async (req, res, next) => {
  try {
    const organizationId = req.user.organizationId;
    const clientId = req.user.clientId || req.user.id;

    const departments = await Department.findAll({
      where: {
        organizationId,
        clientId
      },
      attributes: ['id', 'name', 'code', 'description', 'email', 'directionId', 'isActive'],
      include: [
        {
          model: Direction,
          as: 'direction',
          attributes: ['id', 'name']
        },
        {
          model: User,
          as: 'manager',
          attributes: ['id', 'name', 'email']
        }
      ],
      order: [['name', 'ASC']]
    });

    res.json({
      success: true,
      departments
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/client/departments - Criar departamento
export const createDepartment = async (req, res, next) => {
  try {
    const { name, description, code, directionId, managerId, email } = req.body;
    const organizationId = req.user.organizationId;
    const clientId = req.user.clientId || req.user.id;

    if (req.user.role !== 'client-admin') {
      return res.status(403).json({
        success: false,
        error: 'Apenas administradores do cliente podem criar departamentos'
      });
    }

    const department = await Department.create({
      name: name?.trim(),
      description: normalizeOptionalText(description),
      code: normalizeOptionalText(code),
      directionId: normalizeOptionalUuid(directionId) ?? null,
      managerId: normalizeOptionalUuid(managerId) ?? null,
      email: normalizeOptionalText(email),
      organizationId,
      clientId
    });

    logger.info(`Departamento criado por cliente: ${department.name} (${clientId})`);

    res.status(201).json({
      success: true,
      message: 'Departamento criado com sucesso',
      department
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/client/departments/:id - Atualizar departamento
export const updateDepartment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, description, code, directionId, managerId, email, isActive } = req.body;
    const organizationId = req.user.organizationId;
    const clientId = req.user.clientId || req.user.id;

    if (req.user.role !== 'client-admin') {
      return res.status(403).json({
        success: false,
        error: 'Apenas administradores do cliente podem atualizar departamentos'
      });
    }

    const department = await Department.findOne({
      where: { id, organizationId, clientId }
    });

    if (!department) {
      return res.status(404).json({
        success: false,
        error: 'Departamento não encontrado'
      });
    }

    await department.update({
      ...(name !== undefined ? { name: name?.trim() } : {}),
      ...(description !== undefined ? { description: normalizeOptionalText(description) } : {}),
      ...(code !== undefined ? { code: normalizeOptionalText(code) } : {}),
      ...(directionId !== undefined ? { directionId: normalizeOptionalUuid(directionId) } : {}),
      ...(managerId !== undefined ? { managerId: normalizeOptionalUuid(managerId) } : {}),
      ...(email !== undefined ? { email: normalizeOptionalText(email) } : {}),
      ...(isActive !== undefined ? { isActive } : {})
    });

    res.json({
      success: true,
      message: 'Departamento atualizado com sucesso',
      department
    });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/client/departments/:id - Desativar departamento
export const deleteDepartment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const organizationId = req.user.organizationId;
    const clientId = req.user.clientId || req.user.id;

    if (req.user.role !== 'client-admin') {
      return res.status(403).json({
        success: false,
        error: 'Apenas administradores do cliente podem desativar departamentos'
      });
    }

    const department = await Department.findOne({
      where: { id, organizationId, clientId }
    });

    if (!department) {
      return res.status(404).json({
        success: false,
        error: 'Departamento não encontrado'
      });
    }

    await department.update({ isActive: false });

    res.json({
      success: true,
      message: 'Departamento desativado com sucesso'
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/client/departments/:id/activate - Reativar departamento
export const reactivateDepartment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const organizationId = req.user.organizationId;
    const clientId = req.user.clientId || req.user.id;

    if (req.user.role !== 'client-admin') {
      return res.status(403).json({
        success: false,
        error: 'Apenas administradores do cliente podem reativar departamentos'
      });
    }

    const department = await Department.findOne({
      where: { id, organizationId, clientId }
    });

    if (!department) {
      return res.status(404).json({
        success: false,
        error: 'Departamento não encontrado'
      });
    }

    await department.update({ isActive: true });

    res.json({
      success: true,
      message: 'Departamento reativado com sucesso',
      department
    });
  } catch (error) {
    next(error);
  }
};

// ==================== SECTIONS ====================

// GET /api/client/sections - Listar secções do cliente
export const getSections = async (req, res, next) => {
  try {
    const organizationId = req.user.organizationId;
    const clientId = req.user.clientId || req.user.id;

    const sections = await Section.findAll({
      where: {
        organizationId,
        clientId
      },
      attributes: ['id', 'name', 'code', 'description', 'departmentId', 'isActive'],
      include: [
        {
          model: Department,
          as: 'department',
          attributes: ['id', 'name'],
          include: [
            {
              model: Direction,
              as: 'direction',
              attributes: ['id', 'name']
            }
          ]
        },
        {
          model: User,
          as: 'manager',
          attributes: ['id', 'name', 'email']
        }
      ],
      order: [['name', 'ASC']]
    });

    res.json({
      success: true,
      sections
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/client/sections - Criar secção
export const createSection = async (req, res, next) => {
  try {
    const { name, description, code, departmentId, managerId } = req.body;
    const organizationId = req.user.organizationId;
    const clientId = req.user.clientId || req.user.id;

    if (req.user.role !== 'client-admin') {
      return res.status(403).json({
        success: false,
        error: 'Apenas administradores do cliente podem criar secções'
      });
    }

    const section = await Section.create({
      name: name?.trim(),
      description: normalizeOptionalText(description),
      code: normalizeOptionalText(code),
      departmentId: normalizeOptionalUuid(departmentId) ?? null,
      managerId: normalizeOptionalUuid(managerId) ?? null,
      organizationId,
      clientId
    });

    logger.info(`Secção criada por cliente: ${section.name} (${clientId})`);

    res.status(201).json({
      success: true,
      message: 'Secção criada com sucesso',
      section
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/client/sections/:id - Atualizar secção
export const updateSection = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, description, code, departmentId, managerId, isActive } = req.body;
    const organizationId = req.user.organizationId;
    const clientId = req.user.clientId || req.user.id;

    if (req.user.role !== 'client-admin') {
      return res.status(403).json({
        success: false,
        error: 'Apenas administradores do cliente podem atualizar secções'
      });
    }

    const section = await Section.findOne({
      where: { id, organizationId, clientId }
    });

    if (!section) {
      return res.status(404).json({
        success: false,
        error: 'Secção não encontrada'
      });
    }

    await section.update({
      ...(name !== undefined ? { name: name?.trim() } : {}),
      ...(description !== undefined ? { description: normalizeOptionalText(description) } : {}),
      ...(code !== undefined ? { code: normalizeOptionalText(code) } : {}),
      ...(departmentId !== undefined ? { departmentId: normalizeOptionalUuid(departmentId) } : {}),
      ...(managerId !== undefined ? { managerId: normalizeOptionalUuid(managerId) } : {}),
      ...(isActive !== undefined ? { isActive } : {})
    });

    res.json({
      success: true,
      message: 'Secção atualizada com sucesso',
      section
    });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/client/sections/:id - Desativar secção
export const deleteSection = async (req, res, next) => {
  try {
    const { id } = req.params;
    const organizationId = req.user.organizationId;
    const clientId = req.user.clientId || req.user.id;

    if (req.user.role !== 'client-admin') {
      return res.status(403).json({
        success: false,
        error: 'Apenas administradores do cliente podem desativar secções'
      });
    }

    const section = await Section.findOne({
      where: { id, organizationId, clientId }
    });

    if (!section) {
      return res.status(404).json({
        success: false,
        error: 'Secção não encontrada'
      });
    }

    await section.update({ isActive: false });

    res.json({
      success: true,
      message: 'Secção desativada com sucesso'
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/client/sections/:id/activate - Reativar secção
export const reactivateSection = async (req, res, next) => {
  try {
    const { id } = req.params;
    const organizationId = req.user.organizationId;
    const clientId = req.user.clientId || req.user.id;

    if (req.user.role !== 'client-admin') {
      return res.status(403).json({
        success: false,
        error: 'Apenas administradores do cliente podem reativar secções'
      });
    }

    const section = await Section.findOne({
      where: { id, organizationId, clientId }
    });

    if (!section) {
      return res.status(404).json({
        success: false,
        error: 'Secção não encontrada'
      });
    }

    await section.update({ isActive: true });

    res.json({
      success: true,
      message: 'Secção reativada com sucesso',
      section
    });
  } catch (error) {
    next(error);
  }
};

// ==================== USERS ====================

// GET /api/client/users - Listar usuários do cliente (ativos e inativos)
export const getClientUsers = async (req, res, next) => {
  try {
    const organizationId = req.user.organizationId;
    const clientId = req.user.clientId;
    const { isActive } = req.query;

    logger.info(`🔍 [getClientUsers] Buscando usuários:`, {
      organizationId,
      clientId,
      userRole: req.user.role,
      userId: req.user.id
    });

    const where = {
      organizationId,
      clientId
    };

    if (isActive === 'true') {
      where.isActive = true;
    } else if (isActive === 'false') {
      where.isActive = false;
    }

    const users = await ClientUser.findAll({
      where,
      include: [
        {
          model: Client,
          as: 'client',
          attributes: ['id', 'name', 'tradeName']
        },
        {
          model: Direction,
          as: 'direction',
          attributes: ['id', 'name'],
          required: false
        },
        {
          model: Department,
          as: 'department',
          attributes: ['id', 'name'],
          required: false
        },
        {
          model: Section,
          as: 'section',
          attributes: ['id', 'name'],
          required: false
        }
      ],
      attributes: { exclude: ['password'] },
      order: [['isActive', 'DESC'], ['name', 'ASC']]
    });

    logger.info(`👥 [getClientUsers] Encontrados ${users.length} usuários`);

    res.json({
      success: true,
      users
    });
  } catch (error) {
    logger.error('❌ [getClientUsers] Erro:', error);
    next(error);
  }
};

// POST /api/client/users - Criar usuário cliente
export const createClientUser = async (req, res, next) => {
  try {
    const { name, email, phone, password, role, directionId, departmentId, sectionId, canApprove } = req.body;
    const organizationId = req.user.organizationId;
    const clientId = req.user.clientId;
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (!name?.trim() || !normalizedEmail) {
      return res.status(400).json({
        success: false,
        error: 'Nome e email são obrigatórios'
      });
    }

    // Verificar se email já existe na organização
    const existingUser = await ClientUser.findOne({ where: { email: normalizedEmail, organizationId } });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        error: 'Email já está em uso'
      });
    }

    const customPassword = typeof password === 'string' ? password.trim() : '';
    if (customPassword && customPassword.length < 6) {
      return res.status(400).json({
        success: false,
        error: 'A senha deve ter no mínimo 6 caracteres'
      });
    }

    const generatedPassword = customPassword ? null : generateTempPassword();
    const initialPassword = customPassword || generatedPassword;

    const user = await ClientUser.create({
      name: name.trim(),
      email: normalizedEmail,
      phone: normalizeOptionalText(phone),
      password: initialPassword,
      role: role || 'client-user',
      organizationId,
      clientId,
      position: normalizeOptionalText(req.body.position),
      departmentName: normalizeOptionalText(req.body.departmentName),
      directionId: normalizeOptionalUuid(directionId) ?? null,
      departmentId: normalizeOptionalUuid(departmentId) ?? null,
      sectionId: normalizeOptionalUuid(sectionId) ?? null,
      isActive: true,
      permissions: {
        ...(ClientUser.rawAttributes?.permissions?.defaultValue || {}),
        canApproveRequests: Boolean(canApprove)
      },
      settings: {
        ...ClientUser.rawAttributes.settings.defaultValue,
        mustChangePassword: !customPassword,
        canApprove: Boolean(canApprove)
      }
    });

    logger.info(`Usuário cliente criado: ${user.email} por ${req.user.email}`);

    res.status(201).json({
      success: true,
      message: 'Usuário criado com sucesso',
      user: {
        ...user.toJSON(),
        ...(generatedPassword ? { tempPassword: generatedPassword } : {})
      }
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/client/users/:id - Atualizar usuário cliente
export const updateClientUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, phone, role, position, departmentName, directionId, departmentId, sectionId, isActive, canApprove } = req.body;
    const organizationId = req.user.organizationId;
    const clientId = req.user.clientId;

    const user = await ClientUser.findOne({
      where: {
        id,
        organizationId,
        clientId
      }
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'Usuário não encontrado'
      });
    }

    // Não permitir que usuário mude seu próprio role
    if (user.id === req.user.id && role && role !== user.role) {
      return res.status(403).json({
        success: false,
        error: 'Não pode alterar seu próprio perfil de acesso'
      });
    }

    await user.update({
      name: name?.trim() || user.name,
      phone: phone !== undefined ? normalizeOptionalText(phone) : user.phone,
      role: role || user.role,
      position: position !== undefined ? normalizeOptionalText(position) : user.position,
      departmentName: departmentName !== undefined ? normalizeOptionalText(departmentName) : user.departmentName,
      directionId: directionId !== undefined ? normalizeOptionalUuid(directionId) : user.directionId,
      departmentId: departmentId !== undefined ? normalizeOptionalUuid(departmentId) : user.departmentId,
      sectionId: sectionId !== undefined ? normalizeOptionalUuid(sectionId) : user.sectionId,
      isActive: isActive !== undefined ? isActive : user.isActive,
      ...(canApprove !== undefined ? {
        permissions: {
          ...(user.permissions || {}),
          canApproveRequests: Boolean(canApprove)
        },
        settings: {
          ...(user.settings || {}),
          canApprove: Boolean(canApprove)
        }
      } : {})
    });

    res.json({
      success: true,
      message: 'Usuário atualizado com sucesso',
      user: user.toJSON()
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/client/users/:id/activate - Reativar usuário cliente
export const activateClientUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const organizationId = req.user.organizationId;
    const clientId = req.user.clientId;

    const user = await ClientUser.findOne({
      where: { id, organizationId, clientId }
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'Usuário não encontrado'
      });
    }

    await user.update({ isActive: true });

    logger.info(`Usuário cliente reativado: ${user.email} por ${req.user.email}`);

    res.json({
      success: true,
      message: 'Usuário reativado com sucesso',
      user: user.toJSON()
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/client/users/:id/reset-password - Redefinir senha de usuário cliente
export const resetClientUserPassword = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { newPassword } = req.body || {};
    const organizationId = req.user.organizationId;
    const clientId = req.user.clientId;

    const user = await ClientUser.scope('withPassword').findOne({
      where: { id, organizationId, clientId }
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'Usuário não encontrado'
      });
    }

    const trimmedPassword = typeof newPassword === 'string' ? newPassword.trim() : '';
    if (trimmedPassword && trimmedPassword.length < 6) {
      return res.status(400).json({
        success: false,
        error: 'A nova senha deve ter no mínimo 6 caracteres'
      });
    }

    const generatedPassword = trimmedPassword ? null : generateTempPassword();
    const targetPassword = trimmedPassword || generatedPassword;

    await user.update({
      password: targetPassword,
      settings: {
        ...(user.settings || {}),
        mustChangePassword: !trimmedPassword
      }
    });

    // Sincronizar senha dentro da mesma organização (isolamento multi-tenant)
    try {
      const { syncPasswordAcrossContexts } = await import('../../utils/passwordSync.js');
      await user.reload();
      await syncPasswordAcrossContexts(user.email, user.password, { organizationId });
    } catch (syncError) {
      logger.warn(`Aviso ao sincronizar senha redefinida para ${user.email}: ${syncError.message}`);
    }

    logger.info(`Senha redefinida para usuário cliente ${user.email} por ${req.user.email}`);

    res.json({
      success: true,
      message: 'Senha redefinida com sucesso',
      ...(generatedPassword ? { tempPassword: generatedPassword } : {})
    });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/client/users/:id - Desativar usuário cliente
export const deleteClientUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const organizationId = req.user.organizationId;
    const clientId = req.user.clientId;

    if (id === req.user.id) {
      return res.status(403).json({
        success: false,
        error: 'Não pode desativar sua própria conta'
      });
    }

    const user = await ClientUser.findOne({
      where: {
        id,
        organizationId,
        clientId
      }
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'Usuário não encontrado'
      });
    }

    await user.update({ isActive: false });

    logger.info(`Usuário cliente desativado: ${user.email} por ${req.user.email}`);

    res.json({
      success: true,
      message: 'Usuário desativado com sucesso'
    });
  } catch (error) {
    next(error);
  }
};
