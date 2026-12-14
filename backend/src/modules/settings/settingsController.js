import { Organization, Direction, Department, Section } from '../models/index.js';
import AuditLog from '../../models/AuditLog.js';
import fs from 'fs';
import path from 'path';
import {
  sanitizeEmailConfigForClient,
  buildStoredEmailConfig,
  invalidateEmailConfigCache,
  sendTenantEmail,
} from '../../services/tenantEmailService.js';
import { listEmailLogs, retryFailedEmailLog, purgeFailedEmailRetryQueue } from '../../services/emailLogService.js';
import { checkEmailDnsHealth } from '../../services/emailDnsService.js';
import {
  mergeTenantTemplates,
  buildStoredEmailTemplates,
} from '../../services/emailTemplateService.js';
import tenantImapPollerService, {
  resolveImapConfigForOrg,
  testImapConnection,
} from '../../services/tenantImapPollerService.js';
import { sanitizeTriageRules } from '../../services/emailTriageService.js';

// Configurações padrão do provider
const defaultSettings = {
  companyName: 'T-Desk',
  companyEmail: 'contato@t-desk.com',
  companyPhone: '',
  companyAddress: '',
  supportEmail: 'suporte@t-desk.com',
  supportPhone: '',
  timezone: 'Europe/Lisbon',
  language: 'pt-PT',
  dateFormat: 'DD/MM/YYYY',
  currency: 'EUR',
  // Security settings
  security: {
    maxLoginAttempts: 5,
    lockoutDuration: 30,
    sessionTimeout: 60,
    allowedIPs: '',
    twoFactorEnabled: false,
    passwordMinLength: 8,
    passwordRequireSpecial: true
  },
  // Integration settings
  integrations: {
    slackEnabled: false,
    slackWebhookUrl: '',
    teamsEnabled: false,
    teamsWebhookUrl: '',
    apiEnabled: true
  }
};

// GET /api/provider/settings - Obter configurações do provider
export const getSettings = async (req, res, next) => {
  try {
    // Buscar organização provider
    const provider = await Organization.findOne({
      where: { type: 'provider' }
    });

    if (!provider) {
      return res.json({
        success: true,
        settings: defaultSettings
      });
    }

    // Mesclar configurações salvas com padrões
    const settings = {
      ...defaultSettings,
      ...(provider.settings || {}),
      companyName: provider.name || defaultSettings.companyName,
      companyEmail: provider.email || defaultSettings.companyEmail,
      companyPhone: provider.phone || defaultSettings.companyPhone,
      companyAddress: provider.address || defaultSettings.companyAddress,
      logo: provider.logo || null
    };

    res.json({
      success: true,
      settings
    });

  } catch (error) {
    console.error('Erro ao obter configurações:', error);
    next(error);
  }
};

// PUT /api/provider/settings - Atualizar configurações do provider
export const updateSettings = async (req, res, next) => {
  try {
    const updates = req.body;

    // Buscar organização provider
    let provider = await Organization.findOne({
      where: { type: 'provider' }
    });

    if (!provider) {
      return res.status(404).json({
        success: false,
        error: 'Organização provider não encontrada'
      });
    }

    // Atualizar campos da organização
    const orgUpdates = {};
    if (updates.companyName) orgUpdates.name = updates.companyName;
    if (updates.companyEmail) orgUpdates.email = updates.companyEmail;
    if (updates.companyPhone) orgUpdates.phone = updates.companyPhone;
    if (updates.companyAddress) orgUpdates.address = updates.companyAddress;

    // Atualizar settings JSON
    const newSettings = {
      ...(provider.settings || {}),
      supportEmail: updates.supportEmail,
      supportPhone: updates.supportPhone,
      timezone: updates.timezone,
      language: updates.language,
      dateFormat: updates.dateFormat,
      currency: updates.currency
    };

    await provider.update({
      ...orgUpdates,
      settings: newSettings
    });

    res.json({
      success: true,
      message: 'Configurações atualizadas com sucesso',
      settings: {
        ...defaultSettings,
        ...newSettings,
        companyName: provider.name,
        companyEmail: provider.email,
        companyPhone: provider.phone,
        companyAddress: provider.address
      }
    });

  } catch (error) {
    console.error('Erro ao atualizar configurações:', error);
    next(error);
  }
};

// POST /api/provider/settings/logo - Upload de logo
export const uploadLogo = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'Nenhum arquivo enviado'
      });
    }

    const provider = await Organization.findOne({
      where: { type: 'provider' }
    });

    if (!provider) {
      // Remover arquivo se provider não existe
      if (req.file.path) fs.unlinkSync(req.file.path);
      return res.status(404).json({
        success: false,
        error: 'Organização provider não encontrada'
      });
    }

    // Remover logo anterior se existir
    if (provider.logo) {
      const oldLogoPath = path.join(process.cwd(), 'uploads', 'logos', path.basename(provider.logo));
      if (fs.existsSync(oldLogoPath)) {
        fs.unlinkSync(oldLogoPath);
      }
    }

    // Gerar URL do logo
    const logoUrl = `/uploads/logos/${req.file.filename}`;

    // Atualizar organização com novo logo
    await provider.update({ logo: logoUrl });

    res.json({
      success: true,
      message: 'Logo atualizado com sucesso',
      logo: logoUrl
    });

  } catch (error) {
    console.error('Erro ao fazer upload do logo:', error);
    // Remover arquivo em caso de erro
    if (req.file?.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    next(error);
  }
};

// GET /api/provider/settings/security - Obter configurações de segurança
export const getSecuritySettings = async (req, res, next) => {
  try {
    const provider = await Organization.findOne({
      where: { type: 'provider' }
    });

    const security = provider?.settings?.security || defaultSettings.security;

    res.json({
      success: true,
      security
    });

  } catch (error) {
    console.error('Erro ao obter configurações de segurança:', error);
    next(error);
  }
};

// PUT /api/provider/settings/security - Atualizar configurações de segurança
export const updateSecuritySettings = async (req, res, next) => {
  try {
    const securityUpdates = req.body;

    const provider = await Organization.findOne({
      where: { type: 'provider' }
    });

    if (!provider) {
      return res.status(404).json({
        success: false,
        error: 'Organização provider não encontrada'
      });
    }

    const newSettings = {
      ...(provider.settings || {}),
      security: {
        ...(provider.settings?.security || defaultSettings.security),
        ...securityUpdates
      }
    };

    await provider.update({ settings: newSettings });

    res.json({
      success: true,
      message: 'Configurações de segurança atualizadas',
      security: newSettings.security
    });

  } catch (error) {
    console.error('Erro ao atualizar configurações de segurança:', error);
    next(error);
  }
};

// GET /api/provider/settings/integrations - Obter configurações de integrações
export const getIntegrationSettings = async (req, res, next) => {
  try {
    const provider = await Organization.findOne({
      where: { type: 'provider' }
    });

    const integrations = provider?.settings?.integrations || defaultSettings.integrations;

    res.json({
      success: true,
      integrations
    });

  } catch (error) {
    console.error('Erro ao obter configurações de integrações:', error);
    next(error);
  }
};

// PUT /api/provider/settings/integrations - Atualizar configurações de integrações
export const updateIntegrationSettings = async (req, res, next) => {
  try {
    const integrationUpdates = req.body;

    const provider = await Organization.findOne({
      where: { type: 'provider' }
    });

    if (!provider) {
      return res.status(404).json({
        success: false,
        error: 'Organização provider não encontrada'
      });
    }

    const newSettings = {
      ...(provider.settings || {}),
      integrations: {
        ...(provider.settings?.integrations || defaultSettings.integrations),
        ...integrationUpdates
      }
    };

    await provider.update({ settings: newSettings });

    res.json({
      success: true,
      message: 'Configurações de integrações atualizadas',
      integrations: newSettings.integrations
    });

  } catch (error) {
    console.error('Erro ao atualizar configurações de integrações:', error);
    next(error);
  }
};

// GET /api/provider/audit-logs - Obter logs de auditoria
export const getAuditLogs = async (req, res, next) => {
  try {
    const { action, resource, period = '7days', page = 1, limit = 50 } = req.query;

    // Calcular datas baseado no período
    const { Op } = await import('sequelize');
    const where = {};
    
    if (action && action !== 'all') {
      where.action = action;
    }
    
    if (resource && resource !== 'all') {
      where.entityType = resource;
    }

    // Filtrar por período
    if (period) {
      const now = new Date();
      let startDate;
      
      switch(period) {
        case '24hours':
          startDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
          break;
        case '7days':
          startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
          break;
        case '30days':
          startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
          break;
        case '90days':
          startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
          break;
        default:
          startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      }
      
      where.createdAt = { [Op.gte]: startDate };
    }

    const { count, rows: logs } = await AuditLog.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      limit: parseInt(limit),
      offset: (parseInt(page) - 1) * parseInt(limit)
    });

    res.json({
      success: true,
      logs,
      pagination: {
        total: count,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(count / parseInt(limit))
      }
    });

  } catch (error) {
    console.error('Erro ao obter logs de auditoria:', error);
    
    // Se for erro de tabela não existir, retornar array vazio
    if (error.message && (error.message.includes('does not exist') || error.message.includes('relation'))) {
      return res.json({
        success: true,
        logs: [],
        pagination: {
          total: 0,
          page: 1,
          limit: 50,
          pages: 0
        }
      });
    }
    
    next(error);
  }
};

// Helper para listar endereços de roteamento da estrutura organizacional
const getOrganizationalEmailAddresses = async (organizationId) => {
  if (!organizationId) return [];
  try {
    const [directions, departments, sections] = await Promise.all([
      Direction.findAll({ where: { organizationId }, attributes: ['id', 'name', 'email', 'isActive'], order: [['name', 'ASC']] }),
      Department.findAll({ where: { organizationId }, attributes: ['id', 'name', 'email', 'directionId', 'isActive'], order: [['name', 'ASC']] }),
      Section.findAll({ where: { organizationId }, attributes: ['id', 'name', 'email', 'departmentId', 'isActive'], order: [['name', 'ASC']] }),
    ]);

    return [
      ...directions.filter((d) => d.email).map((d) => ({ type: 'direction', typeLabel: 'Direção', id: d.id, name: d.name, email: d.email, isActive: d.isActive !== false })),
      ...departments.filter((d) => d.email).map((d) => ({ type: 'department', typeLabel: 'Departamento', id: d.id, name: d.name, email: d.email, isActive: d.isActive !== false })),
      ...sections.filter((s) => s.email).map((s) => ({ type: 'section', typeLabel: 'Secção', id: s.id, name: s.name, email: s.email, isActive: s.isActive !== false })),
    ];
  } catch (err) {
    console.error('Erro ao buscar emails da estrutura organizacional:', err.message);
    return [];
  }
};

// Helper interno para atualizar/testar email de qualquer organização (provider ou tenant)
const handleTestEmailForOrg = async ({ org, testRecipient, isProvider = false }) => {
  const storedConfig = org?.settings?.email || {};
  const result = await sendTenantEmail({
    to: testRecipient,
    subject: `🧪 Teste de Email - ${storedConfig.fromName || org?.name || 'T-Desk'}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: #2563eb; color: white; padding: 24px; border-radius: 8px 8px 0 0;">
          <h2 style="margin: 0;">✅ Configuração de Email Validada</h2>
        </div>
        <div style="background: #f9fafb; padding: 24px; border: 1px solid #e5e7eb; border-top: none; border-radius: 0 0 8px 8px;">
          <p>Este é um email de teste enviado a partir de <strong>${org?.name || 'T-Desk'}</strong>.</p>
          <p style="color: #4b5563; font-size: 13px;">
            Origem: ${isProvider ? 'Portal Backoffice (Provider)' : 'Organização Tenant'}<br/>
            Data/Hora: ${new Date().toISOString()}
          </p>
        </div>
      </div>
    `,
    text: `Email de teste enviado com sucesso por ${org?.name || 'T-Desk'}.`,
    organizationId: isProvider ? null : org?.id,
  });

  if (org) {
    const updatedEmail = {
      ...(org.settings?.email || {}),
      lastVerifiedAt: result.success ? new Date().toISOString() : (org.settings?.email?.lastVerifiedAt || null),
      lastError: result.success ? null : (result.error || result.message || 'Erro desconhecido no envio'),
    };
    await org.update({
      settings: {
        ...(org.settings || {}),
        email: updatedEmail,
      },
    });
    invalidateEmailConfigCache(isProvider ? null : org.id);
  }

  return result;
};

// GET /api/provider/settings/email - Obter configurações de email do Provider (Backoffice)
export const getEmailSettings = async (req, res, next) => {
  try {
    const provider = await Organization.findOne({
      where: { type: 'provider' }
    });

    const sanitized = sanitizeEmailConfigForClient(provider?.settings?.email || {}, {
      isProvider: true,
      organizationSlug: provider?.slug || 'provider',
    });

    res.json({
      success: true,
      ...sanitized,
      emailConfig: sanitized,
    });
  } catch (error) {
    console.error('Erro ao obter configurações de email:', error);
    next(error);
  }
};

// PUT /api/provider/settings/email - Atualizar configurações de email do Provider (Backoffice)
export const updateEmailSettings = async (req, res, next) => {
  try {
    const provider = await Organization.findOne({
      where: { type: 'provider' }
    });

    if (!provider) {
      return res.status(404).json({
        success: false,
        error: 'Organização provider não encontrada'
      });
    }

    const storedEmail = buildStoredEmailConfig(provider.settings?.email || {}, req.body || {}, {
      isProvider: true,
    });

    await provider.update({
      settings: {
        ...(provider.settings || {}),
        email: storedEmail,
      },
    });

    invalidateEmailConfigCache();
    tenantImapPollerService.resetBackoff(provider.id);

    const sanitized = sanitizeEmailConfigForClient(storedEmail, {
      isProvider: true,
      organizationSlug: provider.slug || 'provider',
    });

    res.json({
      success: true,
      message: 'Configurações de email atualizadas com sucesso',
      ...sanitized,
      emailConfig: sanitized,
    });
  } catch (error) {
    console.error('Erro ao atualizar configurações de email:', error);
    next(error);
  }
};

// POST /api/provider/settings/email/test - Testar envio real do Backoffice (Provider)
export const testEmail = async (req, res, next) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        error: 'Email de teste é obrigatório'
      });
    }

    const provider = await Organization.findOne({ where: { type: 'provider' } });
    const result = await handleTestEmailForOrg({ org: provider, testRecipient: email, isProvider: true });

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: result.error || result.message || 'Falha ao enviar email de teste',
        details: result,
      });
    }

    res.json({
      success: true,
      message: `Email de teste enviado com sucesso para ${email} via ${result.provider} (${result.source})`,
      details: result,
    });
  } catch (error) {
    console.error('Erro ao enviar email de teste:', error);
    next(error);
  }
};

// ==================== TENANT EMAIL SETTINGS (Gerido pelo Backoffice) ====================

// GET /api/provider/tenants/:id/email-settings | /api/organizations/:id/email-settings
export const getTenantEmailSettings = async (req, res, next) => {
  try {
    const { id } = req.params;
    const org = await Organization.findByPk(id);

    if (!org) {
      return res.status(404).json({ success: false, error: 'Organização não encontrada' });
    }

    const sanitized = sanitizeEmailConfigForClient(org.settings?.email || {}, {
      isProvider: org.type === 'provider',
      organizationSlug: org.slug || org.id,
    });
    const organizationalAddresses = await getOrganizationalEmailAddresses(org.id);

    res.json({
      success: true,
      organization: { id: org.id, name: org.name, slug: org.slug, email: org.email },
      ...sanitized,
      emailConfig: sanitized,
      organizationalAddresses,
    });
  } catch (error) {
    console.error('Erro ao obter configurações de email da organização:', error);
    next(error);
  }
};

// PUT /api/provider/tenants/:id/email-settings | /api/organizations/:id/email-settings
export const updateTenantEmailSettings = async (req, res, next) => {
  try {
    const { id } = req.params;
    const org = await Organization.findByPk(id);

    if (!org) {
      return res.status(404).json({ success: false, error: 'Organização não encontrada' });
    }

    const storedEmail = buildStoredEmailConfig(org.settings?.email || {}, req.body || {}, {
      isProvider: org.type === 'provider',
    });

    await org.update({
      settings: {
        ...(org.settings || {}),
        email: storedEmail,
      },
    });

    invalidateEmailConfigCache(org.id);
    tenantImapPollerService.resetBackoff(org.id);

    const sanitized = sanitizeEmailConfigForClient(storedEmail, {
      isProvider: org.type === 'provider',
      organizationSlug: org.slug || org.id,
    });

    res.json({
      success: true,
      message: 'Configurações de email da organização atualizadas com sucesso',
      ...sanitized,
      emailConfig: sanitized,
    });
  } catch (error) {
    console.error('Erro ao atualizar configurações de email da organização:', error);
    next(error);
  }
};

// POST /api/provider/tenants/:id/email-settings/test | /api/organizations/:id/email-settings/test
export const testTenantEmail = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ success: false, error: 'Email de teste é obrigatório' });
    }

    const org = await Organization.findByPk(id);
    if (!org) {
      return res.status(404).json({ success: false, error: 'Organização não encontrada' });
    }

    const result = await handleTestEmailForOrg({
      org,
      testRecipient: email,
      isProvider: org.type === 'provider',
    });

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: result.error || result.message || 'Falha ao enviar email de teste',
        details: result,
      });
    }

    res.json({
      success: true,
      message: `Email de teste enviado com sucesso para ${email} via ${result.provider} (${result.source})`,
      details: result,
    });
  } catch (error) {
    console.error('Erro ao testar email da organização:', error);
    next(error);
  }
};

// ==================== ORGANIZATION PORTAL EMAIL SETTINGS (Própria Organização) ====================

// GET /api/settings/email
export const getOrganizationEmailSettings = async (req, res, next) => {
  req.params.id = req.context?.organizationId || req.user?.organizationId;
  return getTenantEmailSettings(req, res, next);
};

// PUT /api/settings/email
export const updateOrganizationEmailSettings = async (req, res, next) => {
  req.params.id = req.context?.organizationId || req.user?.organizationId;
  return updateTenantEmailSettings(req, res, next);
};

// POST /api/settings/email/test
export const testOrganizationEmail = async (req, res, next) => {
  req.params.id = req.context?.organizationId || req.user?.organizationId;
  return testTenantEmail(req, res, next);
};

// Helper interno para testar conexão IMAP (aceita credenciais gravadas na BD ou override do formulário)
const handleTestImapForOrg = async ({ org, body = {} }) => {
  const imapConfig = resolveImapConfigForOrg(org, body, { requireEnabled: false });
  if (!imapConfig) {
    return {
      success: false,
      statusCode: 400,
      error: 'Preencha Host IMAP, Utilizador IMAP e Senha IMAP (ou guarde-os antes de testar).',
    };
  }

  const result = await testImapConnection(imapConfig);

  if (org && result.success) {
    tenantImapPollerService.resetBackoff(org.id);
  }

  return {
    ...result,
    statusCode: result.success ? 200 : 400,
    message: result.success
      ? `Conexão IMAP validada com sucesso em ${result.host}:${result.port} (${result.totalMessages} emails na INBOX, ${result.latencyMs}ms)`
      : undefined,
  };
};

// POST /api/provider/settings/email/test-imap
export const testProviderImap = async (req, res, next) => {
  try {
    const provider = await Organization.findOne({ where: { type: 'provider' } });
    const result = await handleTestImapForOrg({ org: provider, body: req.body || {} });
    return res.status(result.statusCode).json(result);
  } catch (error) {
    console.error('Erro ao testar IMAP do provider:', error);
    next(error);
  }
};

// POST /api/provider/tenants/:id/email-settings/test-imap | /api/organizations/:id/email-settings/test-imap
export const testTenantImap = async (req, res, next) => {
  try {
    const org = await Organization.findByPk(req.params.id);
    if (!org) {
      return res.status(404).json({ success: false, error: 'Organização não encontrada' });
    }
    const result = await handleTestImapForOrg({ org, body: req.body || {} });
    return res.status(result.statusCode).json(result);
  } catch (error) {
    console.error('Erro ao testar IMAP da organização:', error);
    next(error);
  }
};

// POST /api/settings/email/test-imap (Portal Organização)
export const testOrganizationImap = async (req, res, next) => {
  req.params.id = req.context?.organizationId || req.user?.organizationId;
  return testTenantImap(req, res, next);
};

// ==================== FASE 4: LOGS, REENVIO, DNS HEALTH, TEMPLATES & CAIXAS POR UNIDADE ====================

// GET /api/provider/settings/email/logs
export const getProviderEmailLogs = async (req, res, next) => {
  try {
    const { organizationId, direction, status, search, page = 1, limit = 25 } = req.query;
    const data = await listEmailLogs({
      organizationId: organizationId || null,
      direction,
      status,
      search,
      page,
      limit,
    });
    res.json({ success: true, ...data });
  } catch (error) {
    console.error('Erro ao listar logs de email (provider):', error);
    next(error);
  }
};

// POST /api/provider/settings/email/logs/:logId/retry
export const retryProviderEmailLog = async (req, res, next) => {
  try {
    const result = await retryFailedEmailLog({
      logId: req.params.logId,
      isProvider: true,
    });
    return res.status(result.statusCode || 200).json(result);
  } catch (error) {
    console.error('Erro ao reenviar email (provider):', error);
    next(error);
  }
};

// POST /api/provider/settings/email/logs/purge-queue
export const purgeProviderEmailQueue = async (req, res, next) => {
  try {
    const organizationId = req.body?.organizationId || req.query?.organizationId || null;
    const result = await purgeFailedEmailRetryQueue({
      organizationId,
      isProvider: true,
    });
    return res.status(result.statusCode || 200).json(result);
  } catch (error) {
    console.error('Erro ao limpar fila de emails (provider):', error);
    next(error);
  }
};

// GET /api/provider/settings/email/dns-check
export const checkProviderDnsHealth = async (req, res, next) => {
  try {
    const provider = await Organization.findOne({ where: { type: 'provider' } });
    const target =
      req.query.domain ||
      provider?.settings?.email?.fromEmail ||
      provider?.email ||
      process.env.SMTP_FROM ||
      process.env.SMTP_USER;

    if (!target) {
      return res.status(400).json({
        success: false,
        error: 'Informe um domínio ou configure primeiro o Email Remetente (From).',
      });
    }

    const diagnostics = await checkEmailDnsHealth(target, {
      dkimSelector: req.query.dkimSelector || '',
    });
    res.json({ success: true, diagnostics });
  } catch (error) {
    return res.status(400).json({
      success: false,
      error: error.message || 'Erro ao verificar DNS do domínio',
    });
  }
};

// GET /api/provider/tenants/:id/email-logs | /api/organizations/:id/email-logs
export const getTenantEmailLogs = async (req, res, next) => {
  try {
    const { direction, status, search, page = 1, limit = 25 } = req.query;
    const data = await listEmailLogs({
      organizationId: req.params.id,
      direction,
      status,
      search,
      page,
      limit,
    });
    res.json({ success: true, ...data });
  } catch (error) {
    console.error('Erro ao listar logs de email da organização:', error);
    next(error);
  }
};

// POST /api/provider/tenants/:id/email-logs/:logId/retry
export const retryTenantEmailLog = async (req, res, next) => {
  try {
    const result = await retryFailedEmailLog({
      logId: req.params.logId,
      organizationId: req.params.id,
      isProvider: false,
    });
    return res.status(result.statusCode || 200).json(result);
  } catch (error) {
    console.error('Erro ao reenviar email da organização:', error);
    next(error);
  }
};

// POST /api/provider/tenants/:id/email-logs/purge-queue
export const purgeTenantEmailQueue = async (req, res, next) => {
  try {
    const result = await purgeFailedEmailRetryQueue({
      organizationId: req.params.id,
      isProvider: false,
    });
    return res.status(result.statusCode || 200).json(result);
  } catch (error) {
    console.error('Erro ao limpar fila de emails da organização:', error);
    next(error);
  }
};

// GET /api/provider/tenants/:id/email-dns-check
export const checkTenantDnsHealth = async (req, res, next) => {
  try {
    const org = await Organization.findByPk(req.params.id, { attributes: ['id', 'email', 'settings'] });
    if (!org) {
      return res.status(404).json({ success: false, error: 'Organização não encontrada' });
    }

    const target = req.query.domain || org.settings?.email?.fromEmail || org.email;
    if (!target) {
      return res.status(400).json({
        success: false,
        error: 'Informe um domínio ou configure primeiro o Email Remetente (From).',
      });
    }

    const diagnostics = await checkEmailDnsHealth(target, {
      dkimSelector: req.query.dkimSelector || '',
    });
    res.json({ success: true, diagnostics });
  } catch (error) {
    return res.status(400).json({
      success: false,
      error: error.message || 'Erro ao verificar DNS da organização',
    });
  }
};

// GET /api/settings/email/logs (Portal Organização)
export const getOrganizationEmailLogs = async (req, res, next) => {
  req.params.id = req.context?.organizationId || req.user?.organizationId;
  return getTenantEmailLogs(req, res, next);
};

// POST /api/settings/email/logs/:logId/retry (Portal Organização)
export const retryOrganizationEmailLog = async (req, res, next) => {
  req.params.id = req.context?.organizationId || req.user?.organizationId;
  return retryTenantEmailLog(req, res, next);
};

// POST /api/settings/email/logs/purge-queue (Portal Organização)
export const purgeOrganizationEmailQueue = async (req, res, next) => {
  req.params.id = req.context?.organizationId || req.user?.organizationId;
  return purgeTenantEmailQueue(req, res, next);
};

// GET /api/settings/email/dns-check (Portal Organização)
export const checkOrganizationDnsHealth = async (req, res, next) => {
  req.params.id = req.context?.organizationId || req.user?.organizationId;
  return checkTenantDnsHealth(req, res, next);
};

// GET /api/provider/settings/email/templates
export const getProviderEmailTemplates = async (req, res, next) => {
  try {
    const provider = await Organization.findOne({
      where: { type: 'provider' },
      attributes: ['id', 'name', 'settings'],
    });
    const templates = mergeTenantTemplates(provider?.settings?.emailTemplates || {});
    res.json({ success: true, templates });
  } catch (error) {
    console.error('Erro ao obter templates de email do provider:', error);
    next(error);
  }
};

// PUT /api/provider/settings/email/templates
export const updateProviderEmailTemplates = async (req, res, next) => {
  try {
    const provider = await Organization.findOne({ where: { type: 'provider' } });
    if (!provider) {
      return res.status(404).json({ success: false, error: 'Organização provider não encontrada' });
    }

    const updatedTemplates = buildStoredEmailTemplates(
      provider.settings?.emailTemplates || {},
      req.body?.templates || req.body || {}
    );

    await provider.update({
      settings: {
        ...(provider.settings || {}),
        emailTemplates: updatedTemplates,
      },
    });

    res.json({
      success: true,
      message: 'Templates de email da plataforma atualizados com sucesso',
      templates: mergeTenantTemplates(updatedTemplates),
    });
  } catch (error) {
    console.error('Erro ao atualizar templates de email do provider:', error);
    next(error);
  }
};

// GET /api/provider/tenants/:id/email-templates | /api/organizations/:id/email-templates
export const getTenantEmailTemplates = async (req, res, next) => {
  try {
    const org = await Organization.findByPk(req.params.id, { attributes: ['id', 'name', 'settings'] });
    if (!org) {
      return res.status(404).json({ success: false, error: 'Organização não encontrada' });
    }
    res.json({
      success: true,
      templates: mergeTenantTemplates(org.settings?.emailTemplates || {}),
    });
  } catch (error) {
    console.error('Erro ao obter templates da organização:', error);
    next(error);
  }
};

// PUT /api/provider/tenants/:id/email-templates | /api/organizations/:id/email-templates
export const updateTenantEmailTemplates = async (req, res, next) => {
  try {
    const org = await Organization.findByPk(req.params.id);
    if (!org) {
      return res.status(404).json({ success: false, error: 'Organização não encontrada' });
    }

    const updatedTemplates = buildStoredEmailTemplates(
      org.settings?.emailTemplates || {},
      req.body?.templates || req.body || {}
    );

    await org.update({
      settings: {
        ...(org.settings || {}),
        emailTemplates: updatedTemplates,
      },
    });

    res.json({
      success: true,
      message: 'Templates de email da organização atualizados com sucesso',
      templates: mergeTenantTemplates(updatedTemplates),
    });
  } catch (error) {
    console.error('Erro ao atualizar templates da organização:', error);
    next(error);
  }
};

// GET /api/settings/email/templates (Portal Organização)
export const getOrganizationEmailTemplates = async (req, res, next) => {
  try {
    const orgId = req.context?.organizationId || req.user?.organizationId;
    const org = await Organization.findByPk(orgId, { attributes: ['id', 'name', 'settings'] });
    if (!org) {
      return res.status(404).json({ success: false, error: 'Organização não encontrada' });
    }

    const templates = mergeTenantTemplates(org.settings?.emailTemplates || {});
    res.json({ success: true, templates });
  } catch (error) {
    console.error('Erro ao obter templates de email:', error);
    next(error);
  }
};

// PUT /api/settings/email/templates (Portal Organização)
export const updateOrganizationEmailTemplates = async (req, res, next) => {
  try {
    const orgId = req.context?.organizationId || req.user?.organizationId;
    const org = await Organization.findByPk(orgId);
    if (!org) {
      return res.status(404).json({ success: false, error: 'Organização não encontrada' });
    }

    const updatedTemplates = buildStoredEmailTemplates(
      org.settings?.emailTemplates || {},
      req.body?.templates || req.body || {}
    );

    await org.update({
      settings: {
        ...(org.settings || {}),
        emailTemplates: updatedTemplates,
      },
    });

    res.json({
      success: true,
      message: 'Templates de email atualizados com sucesso',
      templates: mergeTenantTemplates(updatedTemplates),
    });
  } catch (error) {
    console.error('Erro ao atualizar templates de email:', error);
    next(error);
  }
};

// GET /api/settings/email/units (Lista TODAS Direções, Departamentos e Secções com ou sem email)
export const getOrganizationEmailUnits = async (req, res, next) => {
  try {
    const organizationId = req.context?.organizationId || req.user?.organizationId;
    const [directions, departments, sections] = await Promise.all([
      Direction.findAll({
        where: { organizationId },
        attributes: ['id', 'name', 'email', 'isActive'],
        order: [['name', 'ASC']],
      }),
      Department.findAll({
        where: { organizationId },
        attributes: ['id', 'name', 'email', 'directionId', 'isActive'],
        order: [['name', 'ASC']],
      }),
      Section.findAll({
        where: { organizationId },
        attributes: ['id', 'name', 'email', 'departmentId', 'isActive'],
        order: [['name', 'ASC']],
      }),
    ]);

    const dirMap = new Map(directions.map((d) => [d.id, d.name]));
    const deptMap = new Map(departments.map((d) => [d.id, d.name]));

    const units = [
      ...sections.map((s) => ({
        type: 'section',
        typeLabel: 'Secção',
        priority: 1,
        id: s.id,
        name: s.name,
        parentName: deptMap.get(s.departmentId) || null,
        email: s.email || '',
        isActive: s.isActive !== false,
      })),
      ...departments.map((d) => ({
        type: 'department',
        typeLabel: 'Departamento',
        priority: 2,
        id: d.id,
        name: d.name,
        parentName: dirMap.get(d.directionId) || null,
        email: d.email || '',
        isActive: d.isActive !== false,
      })),
      ...directions.map((d) => ({
        type: 'direction',
        typeLabel: 'Direção',
        priority: 3,
        id: d.id,
        name: d.name,
        parentName: null,
        email: d.email || '',
        isActive: d.isActive !== false,
      })),
    ];

    res.json({ success: true, units });
  } catch (error) {
    console.error('Erro ao listar unidades organizacionais para email:', error);
    next(error);
  }
};

// PATCH /api/settings/email/units/:type/:unitId (Edição rápida de email de uma unidade organizacional)
export const updateOrganizationUnitEmail = async (req, res, next) => {
  try {
    const organizationId = req.context?.organizationId || req.user?.organizationId;
    const { type, unitId } = req.params;
    const rawEmail = req.body?.email;
    const normalizedEmail = rawEmail && String(rawEmail).trim() ? String(rawEmail).trim().toLowerCase() : null;

    if (normalizedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({ success: false, error: 'Formato de email inválido' });
    }

    const modelMap = {
      direction: Direction,
      department: Department,
      section: Section,
    };
    const TargetModel = modelMap[type];
    if (!TargetModel) {
      return res.status(400).json({ success: false, error: 'Tipo de unidade inválido' });
    }

    const unit = await TargetModel.findOne({ where: { id: unitId, organizationId } });
    if (!unit) {
      return res.status(404).json({ success: false, error: 'Unidade organizacional não encontrada' });
    }

    // Evitar colisão de email entre unidades da mesma organização
    if (normalizedEmail) {
      const [dupDir, dupDept, dupSec] = await Promise.all([
        Direction.findOne({ where: { organizationId, email: normalizedEmail } }),
        Department.findOne({ where: { organizationId, email: normalizedEmail } }),
        Section.findOne({ where: { organizationId, email: normalizedEmail } }),
      ]);
      const conflict = [
        dupDir && !(type === 'direction' && dupDir.id === unitId) ? `Direção "${dupDir.name}"` : null,
        dupDept && !(type === 'department' && dupDept.id === unitId) ? `Departamento "${dupDept.name}"` : null,
        dupSec && !(type === 'section' && dupSec.id === unitId) ? `Secção "${dupSec.name}"` : null,
      ].find(Boolean);

      if (conflict) {
        return res.status(409).json({
          success: false,
          error: `Este endereço já está atribuído a ${conflict}`,
        });
      }
    }

    await unit.update({ email: normalizedEmail });

    res.json({
      success: true,
      message: 'Email da unidade atualizado com sucesso',
      unit: { id: unit.id, type, name: unit.name, email: unit.email || '' },
    });
  } catch (error) {
    console.error('Erro ao atualizar email da unidade:', error);
    next(error);
  }
};

// GET /api/settings/email/triage-rules (Portal Organização)
export const getOrganizationTriageRules = async (req, res, next) => {
  try {
    const organizationId = req.context?.organizationId || req.user?.organizationId;
    const org = await Organization.findByPk(organizationId, { attributes: ['id', 'settings'] });
    if (!org) {
      return res.status(404).json({ success: false, error: 'Organização não encontrada' });
    }
    res.json({
      success: true,
      rules: Array.isArray(org.settings?.emailTriageRules) ? org.settings.emailTriageRules : [],
    });
  } catch (error) {
    console.error('Erro ao listar regras de triagem:', error);
    next(error);
  }
};

// PUT /api/settings/email/triage-rules (Portal Organização)
export const updateOrganizationTriageRules = async (req, res, next) => {
  try {
    const organizationId = req.context?.organizationId || req.user?.organizationId;
    const org = await Organization.findByPk(organizationId);
    if (!org) {
      return res.status(404).json({ success: false, error: 'Organização não encontrada' });
    }

    const sanitized = sanitizeTriageRules(req.body?.rules || []);
    await org.update({
      settings: {
        ...(org.settings || {}),
        emailTriageRules: sanitized,
      },
    });

    res.json({
      success: true,
      message: 'Regras de triagem atualizadas com sucesso',
      rules: sanitized,
    });
  } catch (error) {
    console.error('Erro ao atualizar regras de triagem:', error);
    next(error);
  }
};


// GET /api/provider/audit-logs/changes - Histórico de alterações
export const getChangeHistory = async (req, res, next) => {
  try {
    const { resource, page = 1, limit = 50 } = req.query;

    const where = {
      action: ['update', 'create', 'delete']
    };
    
    if (resource && resource !== 'all') {
      where.entityType = resource;
    }

    const { Op } = await import('sequelize');
    
    const { count, rows: logs } = await AuditLog.findAndCountAll({
      where: {
        action: { [Op.in]: ['update', 'create', 'delete'] },
        ...(resource && resource !== 'all' ? { entityType: resource } : {})
      },
      order: [['createdAt', 'DESC']],
      limit: parseInt(limit),
      offset: (parseInt(page) - 1) * parseInt(limit)
    });

    // Transformar logs em formato de changes
    const changes = logs.map(log => ({
      id: log.id,
      timestamp: log.createdAt,
      user: {
        name: log.metadata?.userName || 'Sistema',
        email: log.metadata?.userEmail || ''
      },
      resourceType: log.entityType,
      resourceName: log.metadata?.resourceName || `ID: ${log.entityId}`,
      field: log.changes?.field || 'N/A',
      oldValue: log.changes?.oldValue || '-',
      newValue: log.changes?.newValue || '-',
      reason: log.metadata?.reason || ''
    }));

    res.json({
      success: true,
      changes,
      pagination: {
        total: count,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(count / parseInt(limit))
      }
    });

  } catch (error) {
    console.error('Erro ao obter histórico de alterações:', error);
    next(error);
  }
};


// POST /api/provider/settings/integrations/generate-key - Gerar nova chave API
export const generateApiKey = async (req, res, next) => {
  try {
    const crypto = await import('crypto');
    const apiKey = `tt_${crypto.randomBytes(32).toString('hex')}`;

    const provider = await Organization.findOne({
      where: { type: 'provider' }
    });

    if (!provider) {
      return res.status(404).json({
        success: false,
        error: 'Organização provider não encontrada'
      });
    }

    const newSettings = {
      ...(provider.settings || {}),
      integrations: {
        ...(provider.settings?.integrations || {}),
        apiKey
      }
    };

    await provider.update({ settings: newSettings });

    res.json({
      success: true,
      apiKey
    });

  } catch (error) {
    console.error('Erro ao gerar chave API:', error);
    next(error);
  }
};
