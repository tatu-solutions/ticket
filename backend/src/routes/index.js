import express from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import { requirePermission, requireAnyPermission, requireLevel } from '../middleware/permission.js';
import { requireSmartPermission } from '../middleware/smartPermission.js';
import { validate, schemas } from '../middleware/validate.js';
import { auditLog } from '../middleware/audit.js';
import { upload } from '../middleware/upload.js';
import uploadConfig from '../config/multer.js';
import { validateAssignment, validateUserManagement } from '../middleware/validateHierarchy.js';
import { validateContext, injectContext } from '../middleware/contextMiddleware.js';

import * as authController from '../modules/auth/authController.js';
import * as userController from '../modules/users/userController.js';
import * as ticketController from '../modules/tickets/ticketController.js';
import * as departmentController from '../modules/departments/departmentController.js';
// categoryController removido - usar catalogController para categorias unificadas
import * as knowledgeController from '../modules/knowledge/knowledgeController.js';
import * as slaController from '../modules/slas/slaController.js';
import * as priorityController from '../modules/priorities/priorityController.js';
import * as typeController from '../modules/types/typeController.js';
import * as directionController from '../modules/directions/directionController.js';
import * as sectionController from '../modules/sections/sectionController.js';
// ❌ DEPRECATED - Usar nova arquitetura multi-tenant
// import * as clientController from '../modules/clients/clientController.js';
// import * as clientUsersController from '../modules/clients/clientUsersController.js';
// import * as clientUserController from '../modules/users/clientUserController.js';
import * as clientStructureController from '../modules/clients/clientStructureController.js';
import * as hoursController from '../modules/hours/hoursController.js';
import * as clientHoursController from '../modules/hours/clientHoursController.js';
import * as timeTrackingController from '../modules/timeTracking/timeTrackingController.js';
import * as tagController from '../modules/tags/tagController.js';
import * as templateController from '../modules/templates/templateController.js';
import * as ticketMergeController from '../modules/tickets/ticketMergeController.js';
import * as itsmEnterpriseController from '../modules/itsm/itsmEnterpriseController.js';
import * as changeController from '../modules/itsm/changeController.js';
import * as omnichannelController from '../modules/itsm/omnichannelController.js';
import * as catalogController from '../modules/catalog/catalogController.js';
import * as notificationController from '../modules/notifications/notificationController.js';
import * as inventoryController from '../modules/inventory/inventoryController.js';
import remoteAccessRoutes from '../modules/remoteAccess/remoteAccessRoutes.js';
import emailTestRoutes from './emailTest.js';
import debugRoutes from './debugRoutes.js';
import * as setupController from '../modules/setup/setupController.js';
import commentRoutes from './commentRoutes.js';
import saasRoutes from './saasRoutes.js';
import * as landingPageController from '../modules/landingPage/landingPageController.js';
import * as downloadController from '../modules/downloads/downloadController.js';
import debugUserRoutes from './debugUserRoutes.js';
import fixTicketsRoutes from './fixTicketsRoutes.js';
import planRoutes from '../modules/plans/planRoutes.js';

const router = express.Router();

// Health check
router.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    service: 'T-Desk Backend'
  });
});

// ==================== SETUP ====================
router.post('/setup/defaults', authenticate, setupController.setupDefaults);
router.get('/setup/status', authenticate, setupController.checkSetupStatus);

// ==================== AUTH ====================
router.post('/auth/register', validate(schemas.register), authController.register);
router.post('/auth/login', validate(schemas.login), authController.login);
router.post('/auth/select-context', authController.selectContext);
router.post('/auth/switch-context', authenticate, validateContext, injectContext, authController.switchContext);
router.get('/auth/contexts', authenticate, validateContext, injectContext, authController.listUserContexts);
router.get('/auth/contexts/history', authenticate, validateContext, injectContext, authController.getContextHistory);
router.get('/auth/contexts/audit', authenticate, validateContext, injectContext, authController.getContextAudit);
router.get('/auth/profile', authenticate, authController.getProfile);
router.put('/auth/profile', authenticate, validate(schemas.updateProfile), authController.updateProfile);
router.put('/auth/change-password', authenticate, validate(schemas.changePassword), authController.changePassword);
router.get('/auth/users', authenticate, authorize('org-admin', 'org-manager', 'org-technician', 'agent', 'gerente', 'supervisor', 'agente', 'technician', 'super-admin', 'provider-admin'), authController.getUsers);
router.post('/auth/password-reset/request', validate(schemas.requestPasswordReset), authController.requestPasswordReset);
router.post('/auth/password-reset/validate', validate(schemas.validatePasswordResetToken), authController.validatePasswordResetToken);
router.post('/auth/password-reset/reset', validate(schemas.resetPasswordWithToken), authController.resetPasswordWithToken);

// ==================== CLIENT PORTAL USERS (Legacy - DESATIVADO) ====================
// ❌ DEPRECATED - Usar /client-users-b2b para nova arquitetura
// router.get('/client/users', authenticate, clientUserController.getClientUsers);
// router.post('/client/users', authenticate, validate(schemas.createClientUser), auditLog('create', 'client_user'), clientUserController.createClientUser);
// router.put('/client/users/:id', authenticate, validate(schemas.updateClientUser), auditLog('update', 'client_user'), clientUserController.updateClientUser);
// router.put('/client/users/:id/activate', authenticate, auditLog('update', 'client_user'), clientUserController.activateClientUser);
// router.put('/client/users/:id/reset-password', authenticate, validate(schemas.resetPassword), auditLog('update', 'client_user'), clientUserController.resetClientUserPassword);
// router.delete('/client/users/:id', authenticate, auditLog('delete', 'client_user'), clientUserController.deleteClientUser);

// ==================== USERS ====================
// Profile routes (devem vir ANTES de /users/:id para não serem capturadas como ID)
router.get('/users/profile', authenticate, validateContext, injectContext, authController.getProfile);
router.put('/users/profile', authenticate, validateContext, injectContext, auditLog('update', 'user'), authController.updateProfile);
router.put('/users/password', authenticate, validateContext, injectContext, auditLog('update', 'user'), authController.changePassword);
router.put('/users/preferences', authenticate, validateContext, injectContext, auditLog('update', 'user'), authController.updateProfile);

router.get('/users', authenticate, validateContext, injectContext, requirePermission('users', 'read'), userController.getUsers);
router.get('/users/assignable', authenticate, validateContext, injectContext, requirePermission('users', 'read'), userController.getAssignableUsers);
router.get('/users/:id', authenticate, validateContext, injectContext, requirePermission('users', 'read'), userController.getUserById);
router.post('/users', authenticate, validateContext, injectContext, requirePermission('users', 'create'), validate(schemas.createUser), validateUserManagement, auditLog('create', 'user'), userController.createUser);
router.put('/users/:id', authenticate, validateContext, injectContext, requirePermission('users', 'update'), validate(schemas.updateUser), validateUserManagement, auditLog('update', 'user'), userController.updateUser);
router.put('/users/:id/activate', authenticate, validateContext, injectContext, requirePermission('users', 'update'), auditLog('update', 'user'), userController.activateUser);
router.put('/users/:id/reset-password', authenticate, validateContext, injectContext, requirePermission('users', 'reset_password'), validate(schemas.resetPassword), auditLog('update', 'user'), userController.resetPassword);
router.delete('/users/:id', authenticate, validateContext, injectContext, requirePermission('users', 'delete'), auditLog('delete', 'user'), userController.deleteUser);

// ==================== TICKETS ====================
router.get('/tickets', authenticate, validateContext, injectContext, requireSmartPermission('tickets', 'read'), ticketController.getTickets);
router.get('/tickets/statistics', authenticate, validateContext, injectContext, requireSmartPermission('tickets', 'read'), ticketController.getStatistics);
// 🆕 Endpoint unificado para listar meus tickets (substitui /catalog/requests)
router.get('/tickets/my-tickets', authenticate, validateContext, injectContext, ticketController.getMyTickets);
// Ações em massa em tickets (Onda 10 ITSM Enterprise)
router.post('/tickets/bulk', authenticate, validateContext, injectContext, authorize('org-admin', 'org-manager', 'org-technician', 'agent', 'gerente', 'supervisor', 'agente', 'technician', 'super-admin', 'provider-admin'), requireSmartPermission('tickets', 'update'), auditLog('update', 'ticket_bulk'), itsmEnterpriseController.bulkUpdateTickets);
router.get('/tickets/:id', authenticate, validateContext, injectContext, requireSmartPermission('tickets', 'read'), ticketController.getTicketById);
router.post('/tickets', authenticate, validateContext, injectContext, requirePermission('tickets', 'create'), validate(schemas.createTicket), auditLog('create', 'ticket'), ticketController.createTicket);
router.put('/tickets/:id', authenticate, validateContext, injectContext, requireSmartPermission('tickets', 'update'), validate(schemas.updateTicket), validateAssignment, auditLog('update', 'ticket'), ticketController.updateTicket);
router.patch('/tickets/:id', authenticate, validateContext, injectContext, requireSmartPermission('tickets', 'update'), validate(schemas.updateTicket), validateAssignment, auditLog('update', 'ticket'), ticketController.updateTicket);
router.patch('/tickets/:id/watchers', authenticate, validateContext, injectContext, requireSmartPermission('tickets', 'update'), auditLog('update', 'ticket_watchers'), ticketController.updateTicketWatchers);
// 🆕 Endpoints de aprovação/rejeição (aceita catalog.approve, catalog.manage ou tickets.update/update_all)
router.patch('/tickets/:id/approve', authenticate, validateContext, injectContext, requireAnyPermission(['catalog', 'approve'], ['catalog', 'manage'], ['tickets', 'update'], ['tickets', 'update_all']), auditLog('approve', 'ticket'), ticketController.approveTicket);
router.patch('/tickets/:id/reject', authenticate, validateContext, injectContext, requireAnyPermission(['catalog', 'approve'], ['catalog', 'manage'], ['tickets', 'update'], ['tickets', 'update_all']), auditLog('reject', 'ticket'), ticketController.rejectTicket);
// 🆕 Self-service do cliente: confirmar resolução, reabrir e cancelar solicitação
router.post('/tickets/:id/client-action', authenticate, validateContext, injectContext, auditLog('client_action', 'ticket'), ticketController.clientTicketAction);
router.post('/tickets/:id/cancel', authenticate, validateContext, injectContext, auditLog('cancel', 'ticket'), ticketController.cancelTicket);
router.post('/tickets/:id/comments', authenticate, validateContext, injectContext, requirePermission('comments', 'create'), validate(schemas.createComment), auditLog('create', 'ticket'), ticketController.addComment);

// Comment routes (endpoints separados)
router.use('/tickets', commentRoutes);

// Ticket Attachments
router.post('/tickets/:ticketId/upload', authenticate, validateContext, injectContext, uploadConfig.array('files', 5), auditLog('create', 'attachment'), ticketController.uploadAttachments);
router.get('/tickets/:ticketId/attachments', authenticate, validateContext, injectContext, ticketController.getAttachments);
router.get('/tickets/:ticketId/attachments/:attachmentId/download', authenticate, validateContext, injectContext, ticketController.downloadAttachment);
router.get('/tickets/:ticketId/attachments/:attachmentId/view', authenticate, validateContext, injectContext, ticketController.viewAttachment);
router.delete('/tickets/:ticketId/attachments/:attachmentId', authenticate, validateContext, injectContext, auditLog('delete', 'attachment'), ticketController.deleteAttachment);

// Client History
router.get('/users/:userId/tickets/history', authenticate, validateContext, injectContext, ticketController.getClientHistory);

// Ticket Relationships
router.post('/tickets/:ticketId/relationships', authenticate, validateContext, injectContext, authorize('org-admin', 'org-manager', 'org-technician', 'agent', 'gerente', 'supervisor', 'agente', 'technician', 'super-admin', 'provider-admin'), ticketController.addRelationship);
router.get('/tickets/:ticketId/relationships', authenticate, validateContext, injectContext, ticketController.getRelatedTickets);
router.delete('/relationships/:relationshipId', authenticate, validateContext, injectContext, authorize('org-admin', 'org-manager', 'org-technician', 'agent', 'gerente', 'supervisor', 'agente', 'technician', 'super-admin', 'provider-admin'), ticketController.removeRelationship);

// Ticket History & Management
router.get('/tickets/:ticketId/history', authenticate, validateContext, injectContext, ticketController.getHistory);
router.get('/tickets/:ticketId/permissions', authenticate, validateContext, injectContext, ticketController.getTicketPermissions);
router.get('/tickets/:ticketId/eligible-assignees', authenticate, validateContext, injectContext, authorize('org-admin', 'org-manager', 'org-technician', 'agent', 'gerente', 'supervisor', 'agente', 'technician', 'super-admin', 'provider-admin'), ticketController.getEligibleAssignees);
router.post('/tickets/:ticketId/transfer', authenticate, validateContext, injectContext, authorize('org-admin', 'org-manager', 'org-technician', 'agent', 'gerente', 'supervisor', 'agente', 'technician', 'super-admin', 'provider-admin'), auditLog('transfer', 'ticket'), ticketController.transferTicket);
router.patch('/tickets/:ticketId/internal-priority', authenticate, validateContext, injectContext, authorize('org-admin', 'org-manager', 'org-technician', 'agent', 'gerente', 'supervisor', 'agente', 'technician', 'super-admin', 'provider-admin'), auditLog('update_internal_priority', 'ticket'), ticketController.updateInternalPriority);
router.patch('/tickets/:ticketId/resolution-status', authenticate, validateContext, injectContext, authorize('org-admin', 'org-manager', 'org-technician', 'agent', 'gerente', 'supervisor', 'agente', 'technician', 'super-admin', 'provider-admin'), auditLog('update_resolution_status', 'ticket'), ticketController.updateResolutionStatus);

// ==================== DIRECTIONS ====================
router.get('/directions', authenticate, validateContext, injectContext, directionController.getDirections);
router.get('/directions/:id', authenticate, validateContext, injectContext, directionController.getDirectionById);
router.post('/directions', authenticate, validateContext, injectContext, authorize('org-admin'), validate(schemas.createDirection), auditLog('create', 'direction'), directionController.createDirection);
router.put('/directions/:id', authenticate, validateContext, injectContext, authorize('org-admin'), validate(schemas.updateDirection), auditLog('update', 'direction'), directionController.updateDirection);
router.delete('/directions/:id', authenticate, validateContext, injectContext, authorize('org-admin'), auditLog('delete', 'direction'), directionController.deleteDirection);

// ==================== DEPARTMENTS ====================
router.get('/departments', authenticate, validateContext, injectContext, departmentController.getDepartments);
router.get('/departments/:id', authenticate, validateContext, injectContext, departmentController.getDepartmentById);
router.post('/departments', authenticate, validateContext, injectContext, authorize('org-admin'), validate(schemas.createDepartment), auditLog('create', 'department'), departmentController.createDepartment);
router.put('/departments/:id', authenticate, validateContext, injectContext, authorize('org-admin'), validate(schemas.updateDepartment), auditLog('update', 'department'), departmentController.updateDepartment);
router.delete('/departments/:id', authenticate, validateContext, injectContext, authorize('org-admin'), auditLog('delete', 'department'), departmentController.deleteDepartment);

// ==================== SECTIONS ====================
router.get('/sections', authenticate, validateContext, injectContext, sectionController.getSections);
router.get('/sections/:id', authenticate, validateContext, injectContext, sectionController.getSectionById);
router.post('/sections', authenticate, validateContext, injectContext, authorize('org-admin'), validate(schemas.createSection), auditLog('create', 'section'), sectionController.createSection);
router.put('/sections/:id', authenticate, validateContext, injectContext, authorize('org-admin'), validate(schemas.updateSection), auditLog('update', 'section'), sectionController.updateSection);
router.delete('/sections/:id', authenticate, validateContext, injectContext, authorize('org-admin'), auditLog('delete', 'section'), sectionController.deleteSection);

// ==================== ORGANIZATIONAL STRUCTURE (Aliases) ====================
// Rotas alternativas para compatibilidade com frontend
router.get('/organizational-structure/directions', authenticate, directionController.getDirections);
router.get('/organizational-structure/directions/:id', authenticate, directionController.getDirectionById);
router.post('/organizational-structure/directions', authenticate, authorize('org-admin'), validate(schemas.createDirection), auditLog('create', 'direction'), directionController.createDirection);
router.put('/organizational-structure/directions/:id', authenticate, authorize('org-admin'), validate(schemas.updateDirection), auditLog('update', 'direction'), directionController.updateDirection);
router.delete('/organizational-structure/directions/:id', authenticate, authorize('org-admin'), auditLog('delete', 'direction'), directionController.deleteDirection);

router.get('/organizational-structure/departments', authenticate, departmentController.getDepartments);
router.get('/organizational-structure/departments/:id', authenticate, departmentController.getDepartmentById);
router.post('/organizational-structure/departments', authenticate, authorize('org-admin'), validate(schemas.createDepartment), auditLog('create', 'department'), departmentController.createDepartment);
router.put('/organizational-structure/departments/:id', authenticate, authorize('org-admin'), validate(schemas.updateDepartment), auditLog('update', 'department'), departmentController.updateDepartment);
router.delete('/organizational-structure/departments/:id', authenticate, authorize('org-admin'), auditLog('delete', 'department'), departmentController.deleteDepartment);

router.get('/organizational-structure/sections', authenticate, sectionController.getSections);
router.get('/organizational-structure/sections/:id', authenticate, sectionController.getSectionById);
router.post('/organizational-structure/sections', authenticate, authorize('org-admin'), validate(schemas.createSection), auditLog('create', 'section'), sectionController.createSection);
router.put('/organizational-structure/sections/:id', authenticate, authorize('org-admin'), validate(schemas.updateSection), auditLog('update', 'section'), sectionController.updateSection);
router.delete('/organizational-structure/sections/:id', authenticate, authorize('org-admin'), auditLog('delete', 'section'), sectionController.deleteSection);

// ==================== CATEGORIES (DEPRECATED - Redireciona para Catalog) ====================
// As rotas de /api/categories agora usam catalog_categories como fonte única
router.get('/categories', authenticate, catalogController.getCatalogCategories);
router.get('/categories/:id', authenticate, catalogController.getCategoryById);
router.post('/categories', authenticate, authorize('org-admin', 'agent'), auditLog('create', 'catalog_category'), catalogController.createCatalogCategory);
router.put('/categories/:id', authenticate, authorize('org-admin', 'agent'), auditLog('update', 'catalog_category'), catalogController.updateCatalogCategory);
router.delete('/categories/:id', authenticate, authorize('org-admin'), auditLog('delete', 'catalog_category'), catalogController.deleteCatalogCategory);

// ==================== KNOWLEDGE BASE ====================
router.get('/knowledge/suggest', authenticate, knowledgeController.suggestArticles);
router.get('/knowledge', authenticate, requirePermission('knowledge', 'read'), knowledgeController.getArticles);
router.get('/knowledge/:id', authenticate, requirePermission('knowledge', 'read'), knowledgeController.getArticleById);
router.post('/knowledge', authenticate, requirePermission('knowledge', 'create'), auditLog('create', 'knowledge'), knowledgeController.createArticle);
router.put('/knowledge/:id', authenticate, requirePermission('knowledge', 'update'), auditLog('update', 'knowledge'), knowledgeController.updateArticle);
router.delete('/knowledge/:id', authenticate, requirePermission('knowledge', 'delete'), auditLog('delete', 'knowledge'), knowledgeController.deleteArticle);

// ==================== SLAs ====================
router.get('/slas', authenticate, slaController.getSLAs);
router.get('/slas/priority/:priority', authenticate, slaController.getSLAByPriority);
router.get('/slas/:id', authenticate, slaController.getSLAById);
router.post('/slas', authenticate, requirePermission('settings', 'manage_sla'), auditLog('create', 'sla'), slaController.createSLA);
router.put('/slas/:id', authenticate, requirePermission('settings', 'manage_sla'), auditLog('update', 'sla'), slaController.updateSLA);
router.delete('/slas/:id', authenticate, requirePermission('settings', 'manage_sla'), auditLog('delete', 'sla'), slaController.deleteSLA);

// ==================== PRIORITIES ====================
router.get('/priorities', authenticate, priorityController.getPriorities);
router.get('/priorities/:id', authenticate, priorityController.getPriorityById);
router.post('/priorities', authenticate, authorize('org-admin'), validate(schemas.createPriority), auditLog('create', 'priority'), priorityController.createPriority);
router.put('/priorities/:id', authenticate, authorize('org-admin'), validate(schemas.updatePriority), auditLog('update', 'priority'), priorityController.updatePriority);
router.delete('/priorities/:id', authenticate, authorize('org-admin'), auditLog('delete', 'priority'), priorityController.deletePriority);

// ==================== TYPES ====================
router.get('/types', authenticate, typeController.getTypes);
router.get('/types/:id', authenticate, typeController.getTypeById);
router.post('/types', authenticate, authorize('org-admin'), validate(schemas.createType), auditLog('create', 'type'), typeController.createType);
router.put('/types/:id', authenticate, authorize('org-admin'), validate(schemas.updateType), auditLog('update', 'type'), typeController.updateType);
router.delete('/types/:id', authenticate, authorize('org-admin'), auditLog('delete', 'type'), typeController.deleteType);

// ==================== PROVIDER (Multi-Tenant Management) ====================
import providerRoutes from './providerRoutes.js';
router.use('/provider', providerRoutes);

// ==================== ORGANIZATIONS (Alias para Provider/Tenants - Compatibilidade Backoffice) ====================
import * as providerController from '../modules/organizations/providerController.js';
import * as settingsController from '../modules/settings/settingsController.js';
import * as providerReportsMonitoringController from '../modules/organizations/providerReportsMonitoringController.js';

// Provider Reports & Monitoring (Backoffice)
router.get('/provider/reports/financial', authenticate, authorize('super-admin', 'provider-admin'), providerReportsMonitoringController.getFinancialReports);
router.get('/provider/reports/usage', authenticate, authorize('super-admin', 'provider-admin'), providerReportsMonitoringController.getUsageReports);
router.get('/provider/reports/support', authenticate, authorize('super-admin', 'provider-admin'), providerReportsMonitoringController.getSupportReports);
router.get('/provider/monitoring/status', authenticate, authorize('super-admin', 'provider-admin'), providerReportsMonitoringController.getSystemStatus);
router.get('/provider/monitoring/performance', authenticate, authorize('super-admin', 'provider-admin'), providerReportsMonitoringController.getPerformanceMetrics);
router.get('/provider/monitoring/logs', authenticate, authorize('super-admin', 'provider-admin'), providerReportsMonitoringController.getSystemLogs);

// Rotas de organizações (alias para tenants)
router.get('/organizations', authenticate, authorize('super-admin', 'provider-admin'), providerController.getTenants);
router.get('/organizations/:id', authenticate, authorize('super-admin', 'provider-admin'), providerController.getTenantById);
router.post('/organizations', authenticate, authorize('super-admin', 'provider-admin'), auditLog('create', 'organization'), providerController.createTenant);
router.put('/organizations/:id', authenticate, authorize('super-admin', 'provider-admin'), auditLog('update', 'organization'), providerController.updateTenant);
router.post('/organizations/:id/suspend', authenticate, authorize('super-admin', 'provider-admin'), auditLog('update', 'organization'), providerController.suspendTenant);
router.post('/organizations/:id/activate', authenticate, authorize('super-admin', 'provider-admin'), auditLog('update', 'organization'), providerController.activateTenant);
router.get('/organizations/:id/users', authenticate, authorize('super-admin', 'provider-admin'), providerController.getOrganizationUsers);
router.get('/organizations/:id/clients', authenticate, authorize('super-admin', 'provider-admin'), providerController.getOrganizationClients);
router.get('/organizations/:id/email-settings', authenticate, authorize('super-admin', 'provider-admin'), settingsController.getTenantEmailSettings);
router.put('/organizations/:id/email-settings', authenticate, authorize('super-admin', 'provider-admin'), auditLog('update', 'organization_email'), settingsController.updateTenantEmailSettings);
router.post('/organizations/:id/email-settings/test', authenticate, authorize('super-admin', 'provider-admin'), settingsController.testTenantEmail);
router.post('/organizations/:id/email-settings/test-imap', authenticate, authorize('super-admin', 'provider-admin'), settingsController.testTenantImap);
router.get('/organizations/:id/email-logs', authenticate, authorize('super-admin', 'provider-admin'), settingsController.getTenantEmailLogs);
router.post('/organizations/:id/email-logs/:logId/retry', authenticate, authorize('super-admin', 'provider-admin'), settingsController.retryTenantEmailLog);
router.get('/organizations/:id/email-dns-check', authenticate, authorize('super-admin', 'provider-admin'), settingsController.checkTenantDnsHealth);
router.get('/organizations/:id/email-templates', authenticate, authorize('super-admin', 'provider-admin'), settingsController.getTenantEmailTemplates);
router.put('/organizations/:id/email-templates', authenticate, authorize('super-admin', 'provider-admin'), auditLog('update', 'organization_email_templates'), settingsController.updateTenantEmailTemplates);

// ==================== ORGANIZATION EMAIL SETTINGS (Própria Organização Tenant) ====================
router.get('/settings/email', authenticate, validateContext, injectContext, authorize('org-admin', 'super-admin', 'provider-admin'), settingsController.getOrganizationEmailSettings);
router.put('/settings/email', authenticate, validateContext, injectContext, authorize('org-admin', 'super-admin', 'provider-admin'), auditLog('update', 'organization_email'), settingsController.updateOrganizationEmailSettings);
router.post('/settings/email/test', authenticate, validateContext, injectContext, authorize('org-admin', 'super-admin', 'provider-admin'), settingsController.testOrganizationEmail);
router.post('/settings/email/test-imap', authenticate, validateContext, injectContext, authorize('org-admin', 'super-admin', 'provider-admin'), settingsController.testOrganizationImap);
router.get('/settings/email/logs', authenticate, validateContext, injectContext, authorize('org-admin', 'super-admin', 'provider-admin'), settingsController.getOrganizationEmailLogs);
router.post('/settings/email/logs/purge-queue', authenticate, validateContext, injectContext, authorize('org-admin', 'super-admin', 'provider-admin'), auditLog('update', 'email_queue_purge'), settingsController.purgeOrganizationEmailQueue);
router.post('/settings/email/logs/:logId/retry', authenticate, validateContext, injectContext, authorize('org-admin', 'super-admin', 'provider-admin'), settingsController.retryOrganizationEmailLog);
router.get('/settings/email/dns-check', authenticate, validateContext, injectContext, authorize('org-admin', 'super-admin', 'provider-admin'), settingsController.checkOrganizationDnsHealth);
router.get('/settings/email/templates', authenticate, validateContext, injectContext, authorize('org-admin', 'super-admin', 'provider-admin'), settingsController.getOrganizationEmailTemplates);
router.put('/settings/email/templates', authenticate, validateContext, injectContext, authorize('org-admin', 'super-admin', 'provider-admin'), auditLog('update', 'organization_email_templates'), settingsController.updateOrganizationEmailTemplates);
router.get('/settings/email/units', authenticate, validateContext, injectContext, authorize('org-admin', 'super-admin', 'provider-admin'), settingsController.getOrganizationEmailUnits);
router.patch('/settings/email/units/:type/:unitId', authenticate, validateContext, injectContext, authorize('org-admin', 'super-admin', 'provider-admin'), auditLog('update', 'organization_unit_email'), settingsController.updateOrganizationUnitEmail);
router.get('/settings/email/triage-rules', authenticate, validateContext, injectContext, authorize('org-admin', 'super-admin', 'provider-admin'), settingsController.getOrganizationTriageRules);
router.put('/settings/email/triage-rules', authenticate, validateContext, injectContext, authorize('org-admin', 'super-admin', 'provider-admin'), auditLog('update', 'organization_triage_rules'), settingsController.updateOrganizationTriageRules);

// ==================== CSAT (Avaliação 1-Clique por Email + Estatísticas) ====================
import * as csatController from '../modules/settings/csatController.js';
router.get('/public/csat/:ticketId', csatController.handlePublicCsatRating);
router.post('/public/csat/:ticketId', csatController.handlePublicCsatComment);
router.post('/tickets/:ticketId/csat', authenticate, validateContext, injectContext, csatController.submitAuthenticatedCsat);
router.get('/settings/email/csat-stats', authenticate, validateContext, injectContext, authorize('org-admin', 'super-admin', 'provider-admin'), csatController.getOrganizationCsatStats);

// ==================== SAAS (Onboarding & Plan Management) ====================
router.use('/saas', saasRoutes);

// ==================== PAYMENTS (Gestão de Pagamentos TPagamento) ====================
import paymentRoutes from '../modules/payments/paymentRoutes.js';
import { handleTPagamentoWebhook } from '../modules/payments/webhookController.js';

// Rotas de pagamento (requer autenticação)
router.use('/payments', paymentRoutes);

// Webhook TPagamento (público - sem autenticação)
router.post('/webhooks/tpagamento', handleTPagamentoWebhook);

// ==================== SUBSCRIPTIONS (Gestão de Subscrições) ====================
// ==================== SUBSCRIPTIONS (Gestão de Subscrições) ====================
import * as subscriptionController from '../modules/subscriptions/subscriptionController.js';

// Rota para organização obter sua própria subscrição (deve vir ANTES de /subscriptions/:id)
router.get('/subscription', authenticate, validateContext, injectContext, subscriptionController.getCurrentOrganizationSubscription);
router.post('/subscription/renew', authenticate, validateContext, injectContext, authorize('org-admin', 'super-admin', 'provider-admin'), auditLog('update', 'subscription'), subscriptionController.renewSubscription);

// Rotas admin (super-admin e provider-admin)
router.get('/subscriptions', authenticate, authorize('super-admin', 'provider-admin'), subscriptionController.getSubscriptions);
router.get('/subscriptions/pending', authenticate, authorize('super-admin', 'provider-admin'), subscriptionController.getPendingSubscriptions);
router.get('/subscriptions/stats', authenticate, authorize('super-admin', 'provider-admin'), subscriptionController.getSubscriptionStats);
router.get('/subscriptions/:id', authenticate, authorize('super-admin', 'provider-admin'), subscriptionController.getSubscriptionById);
router.put('/subscriptions/:id/plan', authenticate, authorize('super-admin', 'provider-admin'), auditLog('update', 'subscription'), subscriptionController.changePlan);
router.put('/subscriptions/:id/approve', authenticate, authorize('super-admin', 'provider-admin'), auditLog('update', 'subscription'), subscriptionController.approveSubscription);
router.put('/subscriptions/:id/reject', authenticate, authorize('super-admin', 'provider-admin'), auditLog('update', 'subscription'), subscriptionController.rejectSubscription);
router.put('/subscriptions/:id/cancel', authenticate, authorize('super-admin', 'provider-admin'), auditLog('update', 'subscription'), subscriptionController.cancelSubscription);
router.put('/subscriptions/:id/reactivate', authenticate, authorize('super-admin', 'provider-admin'), auditLog('update', 'subscription'), subscriptionController.reactivateSubscription);
router.put('/subscriptions/:id/extend-trial', authenticate, authorize('super-admin', 'provider-admin'), auditLog('update', 'subscription'), subscriptionController.extendTrial);

// ==================== LANDING PAGE (CMS) ====================
// Rota pública - não requer autenticação
router.get('/landing-page/config', landingPageController.getConfig);
// Rotas admin - requer autenticação e role super-admin/provider-admin
router.put('/landing-page/config', authenticate, authorize('super-admin', 'provider-admin'), landingPageController.updateConfig);
router.post('/landing-page/config/reset', authenticate, authorize('super-admin', 'provider-admin'), landingPageController.resetConfig);
router.get('/landing-page/config/history', authenticate, authorize('super-admin', 'provider-admin'), landingPageController.getConfigHistory);

// ==================== CLIENTS B2B (Nova Arquitetura) ====================
import clientRoutes from './clientRoutes.js';
import clientUserRoutes from './clientUserRoutes.js';
import * as clientUserManagementController from '../modules/clients/clientUserManagementController.js';
router.use('/clients-b2b', clientRoutes);
router.use('/client-users-b2b', clientUserRoutes);

// ==================== CLIENTS (Compatibilidade com Frontend) ====================
// Rotas de compatibilidade - redirecionam para o novo controller
router.use('/clients', clientRoutes); // Mesmas rotas que /clients-b2b
router.use('/client-users', clientUserRoutes); // Mesmas rotas que /client-users-b2b

// ==================== CLIENT USERS (Rotas de gestão de utilizadores de clientes) ====================
// Listar e criar utilizadores de um cliente
router.get('/clients/:clientId/users', authenticate, requireSmartPermission('client_users', 'read'), clientUserManagementController.getClientUsers);
router.post('/clients/:clientId/users', authenticate, requireSmartPermission('client_users', 'create'), auditLog('create', 'client_user'), clientUserManagementController.createClientUser);
// Operações em utilizador específico
router.get('/clients/:clientId/users/:userId', authenticate, requireSmartPermission('client_users', 'read'), clientUserManagementController.getClientUserById);
router.put('/clients/:clientId/users/:userId', authenticate, requireSmartPermission('client_users', 'update'), auditLog('update', 'client_user'), clientUserManagementController.updateClientUser);
router.put('/clients/:clientId/users/:userId/activate', authenticate, requireSmartPermission('client_users', 'update'), auditLog('update', 'client_user'), clientUserManagementController.activateClientUser);
router.put('/clients/:clientId/users/:userId/reset-password', authenticate, requireSmartPermission('client_users', 'update'), auditLog('update', 'client_user'), clientUserManagementController.resetPasswordByAdmin);
router.delete('/clients/:clientId/users/:userId', authenticate, requireSmartPermission('client_users', 'delete'), auditLog('delete', 'client_user'), clientUserManagementController.deleteClientUser);

// ==================== CLIENT STRUCTURE (Estrutura organizacional) ====================
// Directions
router.get('/client/directions', authenticate, validateContext, injectContext, requirePermission('directions', 'read'), clientStructureController.getDirections);
router.post('/client/directions', authenticate, validateContext, injectContext, requirePermission('directions', 'create'), auditLog('create', 'client_direction'), clientStructureController.createDirection);
router.put('/client/directions/:id', authenticate, validateContext, injectContext, requirePermission('directions', 'update'), auditLog('update', 'client_direction'), clientStructureController.updateDirection);
router.delete('/client/directions/:id', authenticate, validateContext, injectContext, requirePermission('directions', 'delete'), auditLog('delete', 'client_direction'), clientStructureController.deleteDirection);
router.put('/client/directions/:id/activate', authenticate, validateContext, injectContext, requirePermission('directions', 'update'), auditLog('activate', 'client_direction'), clientStructureController.reactivateDirection);
// Departments
router.get('/client/departments', authenticate, validateContext, injectContext, requirePermission('departments', 'read'), clientStructureController.getDepartments);
router.post('/client/departments', authenticate, validateContext, injectContext, requirePermission('departments', 'create'), auditLog('create', 'client_department'), clientStructureController.createDepartment);
router.put('/client/departments/:id', authenticate, validateContext, injectContext, requirePermission('departments', 'update'), auditLog('update', 'client_department'), clientStructureController.updateDepartment);
router.delete('/client/departments/:id', authenticate, validateContext, injectContext, requirePermission('departments', 'delete'), auditLog('delete', 'client_department'), clientStructureController.deleteDepartment);
router.put('/client/departments/:id/activate', authenticate, validateContext, injectContext, requirePermission('departments', 'update'), auditLog('activate', 'client_department'), clientStructureController.reactivateDepartment);
// Sections
router.get('/client/sections', authenticate, validateContext, injectContext, requirePermission('sections', 'read'), clientStructureController.getSections);
router.post('/client/sections', authenticate, validateContext, injectContext, requirePermission('sections', 'create'), auditLog('create', 'client_section'), clientStructureController.createSection);
router.put('/client/sections/:id', authenticate, validateContext, injectContext, requirePermission('sections', 'update'), auditLog('update', 'client_section'), clientStructureController.updateSection);
router.delete('/client/sections/:id', authenticate, validateContext, injectContext, requirePermission('sections', 'delete'), auditLog('delete', 'client_section'), clientStructureController.deleteSection);
router.put('/client/sections/:id/activate', authenticate, validateContext, injectContext, requirePermission('sections', 'update'), auditLog('activate', 'client_section'), clientStructureController.reactivateSection);
// Users
router.get('/client/users', authenticate, validateContext, injectContext, requirePermission('client_users', 'read'), clientStructureController.getClientUsers);
router.post('/client/users', authenticate, validateContext, injectContext, requirePermission('client_users', 'create'), auditLog('create', 'client_user'), clientStructureController.createClientUser);
router.put('/client/users/:id', authenticate, validateContext, injectContext, requirePermission('client_users', 'update'), auditLog('update', 'client_user'), clientStructureController.updateClientUser);
router.put('/client/users/:id/activate', authenticate, validateContext, injectContext, requirePermission('client_users', 'update'), auditLog('activate', 'client_user'), clientStructureController.activateClientUser);
router.put('/client/users/:id/reset-password', authenticate, validateContext, injectContext, requirePermission('client_users', 'update'), auditLog('update', 'client_user'), clientStructureController.resetClientUserPassword);
router.delete('/client/users/:id', authenticate, validateContext, injectContext, requirePermission('client_users', 'delete'), auditLog('delete', 'client_user'), clientStructureController.deleteClientUser);

// ==================== CLIENT HOURS BANK (Bolsa de Horas - Cliente) ====================
router.get('/client/hours-banks', authenticate, validateContext, injectContext, requirePermission('hours_bank', 'view'), clientHoursController.getClientHoursBanks);
router.get('/client/hours-banks/:id', authenticate, validateContext, injectContext, requirePermission('hours_bank', 'view'), clientHoursController.getClientHoursBankById);
router.get('/client/hours-banks/:id/transactions', authenticate, validateContext, injectContext, requirePermission('hours_bank', 'view'), clientHoursController.getClientHoursBankTransactions);
router.get('/client/hours-transactions', authenticate, validateContext, injectContext, requirePermission('hours_bank', 'view'), clientHoursController.getClientAllTransactions);

// ==================== CLIENT PROJECTS (Visão Read-Only no Portal Cliente - Onda 9) ====================
import * as clientProjectController from '../modules/projects/clientProjectController.js';
router.get('/client/projects', authenticate, validateContext, injectContext, clientProjectController.getClientProjects);
router.get('/client/projects/:id', authenticate, validateContext, injectContext, clientProjectController.getClientProjectDetail);
router.get('/client/projects/:id/calendar.ics', authenticate, validateContext, injectContext, clientProjectController.exportClientProjectCalendarIcs);

// ==================== CLIENT TODOS (Tarefas do Cliente) ====================
import * as todoController from '../modules/todos/todoController.js';
router.get('/client/todos', authenticate, todoController.getTodos);
router.post('/client/todos', authenticate, todoController.createTodo);
router.put('/client/todos/reorder', authenticate, todoController.reorderTodos);
router.get('/client/todos/users', authenticate, todoController.getAvailableUsers);
router.put('/client/todos/:id', authenticate, todoController.updateTodo);
router.put('/client/todos/:id/move', authenticate, todoController.moveTodo);
router.delete('/client/todos/:id', authenticate, todoController.deleteTodo);
router.post('/client/todos/:id/collaborators', authenticate, todoController.addCollaborator);
router.delete('/client/todos/:id/collaborators/:collaboratorId', authenticate, todoController.removeCollaborator);

// ==================== ORGANIZATION TODOS (Tarefas da Organização) ====================
import * as todoControllerV2 from '../modules/todos/todoControllerV2.js';
router.get('/organization/todos', authenticate, todoControllerV2.getOrganizationTodos);
router.post('/organization/todos', authenticate, todoControllerV2.createOrganizationTodo);
router.put('/organization/todos/reorder', authenticate, todoControllerV2.reorderOrganizationTodos);
router.get('/organization/todos/available-users', authenticate, authorize('org-admin', 'org-manager', 'org-technician', 'agent', 'gerente', 'supervisor', 'agente', 'technician', 'super-admin', 'provider-admin'), todoControllerV2.getAvailableUsersForOrganization);
router.put('/organization/todos/:id', authenticate, todoControllerV2.updateOrganizationTodo);
router.put('/organization/todos/:id/move', authenticate, todoControllerV2.moveOrganizationTodo);
router.delete('/organization/todos/:id', authenticate, todoControllerV2.deleteOrganizationTodo);
router.post('/organization/todos/:id/collaborators', authenticate, todoControllerV2.addOrganizationCollaborator);
router.delete('/organization/todos/:id/collaborators/:collaboratorId', authenticate, todoControllerV2.removeOrganizationCollaborator);

// ==================== HOURS BANK (Bolsa de Horas) ====================
router.get('/hours-banks', authenticate, validateContext, injectContext, requirePermission('hours_bank', 'view'), hoursController.getHoursBanks);
router.get('/hours-banks/statistics', authenticate, validateContext, injectContext, requirePermission('hours_bank', 'view'), hoursController.getStatistics);
router.get('/hours-banks/:id', authenticate, validateContext, injectContext, requirePermission('hours_bank', 'view'), hoursController.getHoursBankById);
router.post('/hours-banks', authenticate, validateContext, injectContext, requirePermission('hours_bank', 'manage'), auditLog('create', 'hours_bank'), hoursController.createHoursBank);
router.put('/hours-banks/:id', authenticate, validateContext, injectContext, requirePermission('hours_bank', 'manage'), auditLog('update', 'hours_bank'), hoursController.updateHoursBank);
router.post('/hours-banks/:id/add', authenticate, validateContext, injectContext, requirePermission('hours_bank', 'manage'), auditLog('update', 'hours_bank'), hoursController.addHours);
router.post('/hours-banks/:id/consume', authenticate, validateContext, injectContext, requirePermission('hours_bank', 'consume'), auditLog('update', 'hours_bank'), hoursController.consumeHours);
router.post('/hours-banks/:id/adjust', authenticate, validateContext, injectContext, requirePermission('hours_bank', 'manage'), auditLog('update', 'hours_bank'), hoursController.adjustHours);

// Hours Transactions
router.get('/hours-transactions', authenticate, validateContext, injectContext, requirePermission('hours_bank', 'view'), hoursController.getTransactions);

// Tickets e Projetos para consumo de horas
router.get('/hours-banks/tickets/completed', authenticate, validateContext, injectContext, requirePermission('hours_bank', 'view'), hoursController.getCompletedTickets);
router.get('/hours-banks/:bankId/available-tickets', authenticate, validateContext, injectContext, requirePermission('hours_bank', 'view'), hoursController.getAvailableTickets);
router.get('/hours-banks/:bankId/available-projects', authenticate, validateContext, injectContext, requirePermission('hours_bank', 'view'), hoursController.getAvailableProjects);
router.get('/tickets/:ticketId/total-time', authenticate, validateContext, injectContext, requirePermission('hours_bank', 'view'), hoursController.getTicketTotalTime);

// ==================== TIME TRACKING (Cronômetro) ====================
router.get('/timers/my-active', authenticate, validateContext, injectContext, timeTrackingController.getMyActiveTimer);
router.post('/tickets/:ticketId/timer/start', authenticate, validateContext, injectContext, timeTrackingController.startTimer);
router.put('/timers/:id/pause', authenticate, validateContext, injectContext, timeTrackingController.pauseTimer);
router.put('/timers/:id/resume', authenticate, validateContext, injectContext, timeTrackingController.resumeTimer);
router.put('/timers/:id/stop', authenticate, validateContext, injectContext, timeTrackingController.stopTimer);
router.get('/tickets/:ticketId/timer/active', authenticate, validateContext, injectContext, timeTrackingController.getActiveTimer);
router.get('/tickets/:ticketId/timers', authenticate, validateContext, injectContext, timeTrackingController.getTicketTimers);
router.get('/tickets/:ticketId/time-entries', authenticate, validateContext, injectContext, timeTrackingController.getTimeEntries);
router.post('/tickets/:ticketId/time-entries/manual', authenticate, validateContext, injectContext, requirePermission('time_tracking', 'create'), auditLog('create', 'time_entry'), timeTrackingController.addManualTime);

// ==================== TAGS ====================
router.get('/tags', authenticate, tagController.getTags);
router.post('/tags', authenticate, authorize('org-admin'), auditLog('create', 'tag'), tagController.createTag);
router.put('/tags/:id', authenticate, authorize('org-admin'), auditLog('update', 'tag'), tagController.updateTag);
router.delete('/tags/:id', authenticate, authorize('org-admin'), auditLog('delete', 'tag'), tagController.deleteTag);
router.post('/tickets/:ticketId/tags', authenticate, tagController.addTagToTicket);
router.delete('/tickets/:ticketId/tags/:tagId', authenticate, tagController.removeTagFromTicket);
router.get('/tickets/:ticketId/tags', authenticate, tagController.getTicketTags);

// ==================== RESPONSE TEMPLATES ====================
router.get('/templates', authenticate, authorize('org-admin', 'org-manager', 'org-technician', 'agent', 'gerente', 'supervisor', 'agente', 'technician', 'super-admin', 'provider-admin'), templateController.getTemplates);
router.post('/templates', authenticate, authorize('org-admin', 'org-manager', 'org-technician', 'agent', 'gerente', 'supervisor', 'agente', 'technician', 'super-admin', 'provider-admin'), auditLog('create', 'template'), templateController.createTemplate);
router.get('/templates/:id', authenticate, authorize('org-admin', 'org-manager', 'org-technician', 'agent', 'gerente', 'supervisor', 'agente', 'technician', 'super-admin', 'provider-admin'), templateController.getTemplateById);
router.put('/templates/:id', authenticate, authorize('org-admin', 'org-manager', 'org-technician', 'agent', 'gerente', 'supervisor', 'agente', 'technician', 'super-admin', 'provider-admin'), auditLog('update', 'template'), templateController.updateTemplate);
router.delete('/templates/:id', authenticate, authorize('org-admin', 'org-manager', 'org-technician', 'agent', 'gerente', 'supervisor', 'agente', 'technician', 'super-admin', 'provider-admin'), auditLog('delete', 'template'), templateController.deleteTemplate);

// ==================== TICKET MERGE ====================
router.post('/tickets/merge', authenticate, authorize('org-admin', 'agent'), auditLog('update', 'ticket'), ticketMergeController.mergeTickets);
router.get('/tickets/:ticketId/duplicates', authenticate, ticketMergeController.findDuplicates);

// ==================== SERVICE CATALOG (V1 - LEGACY) ====================
// ❌ DEPRECATED - Usar catalogRoutes.js V2 (com hierarquia e tipos)
// router.get('/catalog/categories', authenticate, requirePermission('catalog', 'read'), catalogController.getCatalogCategories);
// router.post('/catalog/categories', authenticate, requirePermission('catalog', 'manage'), auditLog('create', 'catalog_category'), catalogController.createCatalogCategory);
// router.put('/catalog/categories/:id', authenticate, requirePermission('catalog', 'manage'), auditLog('update', 'catalog_category'), catalogController.updateCatalogCategory);
// router.delete('/catalog/categories/:id', authenticate, requirePermission('catalog', 'manage'), auditLog('delete', 'catalog_category'), catalogController.deleteCatalogCategory);
// router.get('/catalog/items', authenticate, requirePermission('catalog', 'read'), catalogController.getCatalogItems);
// router.get('/catalog/items/:id', authenticate, requirePermission('catalog', 'read'), catalogController.getCatalogItemById);
// router.post('/catalog/items', authenticate, requirePermission('catalog', 'manage'), auditLog('create', 'catalog_item'), catalogController.createCatalogItem);
// router.put('/catalog/items/:id', authenticate, requirePermission('catalog', 'manage'), auditLog('update', 'catalog_item'), catalogController.updateCatalogItem);
// router.delete('/catalog/items/:id', authenticate, requirePermission('catalog', 'manage'), auditLog('delete', 'catalog_item'), catalogController.deleteCatalogItem);
// router.post('/catalog/requests', authenticate, requirePermission('catalog', 'request'), auditLog('create', 'service_request'), catalogController.createServiceRequest);
// router.get('/catalog/requests', authenticate, requirePermission('catalog', 'read'), catalogController.getServiceRequests);
// router.post('/catalog/requests/:id/approve', authenticate, requirePermission('catalog', 'manage'), auditLog('update', 'service_request'), catalogController.approveServiceRequest);
// router.get('/catalog/statistics', authenticate, catalogController.getCatalogStatistics);

// ==================== NOTIFICATIONS ====================
router.get('/notifications', authenticate, validateContext, injectContext, notificationController.getNotifications);
router.get('/notifications/unread-count', authenticate, validateContext, injectContext, notificationController.getUnreadCount);
router.patch('/notifications/:id/read', authenticate, validateContext, injectContext, notificationController.markAsRead);
router.patch('/notifications/mark-all-read', authenticate, validateContext, injectContext, notificationController.markAllAsRead);
router.delete('/notifications/:id', authenticate, validateContext, injectContext, notificationController.deleteNotification);

// ==================== INVENTORY ====================
router.get('/inventory/assets', authenticate, requireSmartPermission('assets', 'read'), inventoryController.getAssets);
router.get('/inventory/assets/:id', authenticate, requireSmartPermission('assets', 'read'), inventoryController.getAssetById);
router.post('/inventory/assets', authenticate, requireSmartPermission('assets', 'create'), auditLog('create', 'asset'), inventoryController.createAsset);
router.put('/inventory/assets/:id', authenticate, requireSmartPermission('assets', 'update'), auditLog('update', 'asset'), inventoryController.updateAsset);
router.delete('/inventory/assets/:id', authenticate, requireSmartPermission('assets', 'delete'), auditLog('delete', 'asset'), inventoryController.deleteAsset);
router.get('/inventory/statistics', authenticate, requireSmartPermission('assets', 'read'), inventoryController.getStatistics);

// Software
router.get('/inventory/software', authenticate, requireSmartPermission('assets', 'read'), inventoryController.getSoftware);
router.post('/inventory/software', authenticate, requireSmartPermission('assets', 'create'), auditLog('create', 'software'), inventoryController.addSoftware);
router.delete('/inventory/software/:id', authenticate, requireSmartPermission('assets', 'delete'), auditLog('delete', 'software'), inventoryController.deleteSoftware);

// Licenses
router.get('/inventory/licenses', authenticate, requireSmartPermission('assets', 'read'), inventoryController.getLicenses);
router.get('/inventory/licenses/:id', authenticate, requireSmartPermission('assets', 'read'), inventoryController.getLicenseById);
router.post('/inventory/licenses', authenticate, requireSmartPermission('assets', 'create'), auditLog('create', 'license'), inventoryController.createLicense);
router.put('/inventory/licenses/:id', authenticate, requireSmartPermission('assets', 'update'), auditLog('update', 'license'), inventoryController.updateLicense);
router.delete('/inventory/licenses/:id', authenticate, requireSmartPermission('assets', 'delete'), auditLog('delete', 'license'), inventoryController.deleteLicense);
router.post('/inventory/licenses/:id/assign', authenticate, requireSmartPermission('assets', 'update'), auditLog('update', 'license'), inventoryController.assignLicense);
router.post('/inventory/licenses/:id/unassign', authenticate, requireSmartPermission('assets', 'update'), auditLog('update', 'license'), inventoryController.unassignLicense);

// Browser Collection (comentado temporariamente - controller não existe)
// router.post('/inventory/browser-collect', authenticate, inventoryController.browserCollect);

// Desktop Agent Collection
router.post('/inventory/agent-collect', authenticate, inventoryController.agentCollect);

// Organization Inventory
router.get('/inventory/organization/users', authenticate, requirePermission('assets', 'read_all'), inventoryController.getOrganizationUsers);
router.get('/inventory/organization/statistics', authenticate, requirePermission('assets', 'read_all'), inventoryController.getOrganizationInventoryStats);

// Clients Inventory
router.get('/inventory/clients', authenticate, requirePermission('assets', 'read_all'), inventoryController.getClientsWithInventory);
router.get('/inventory/clients/statistics', authenticate, requirePermission('assets', 'read_all'), inventoryController.getClientsInventoryStats);
router.get('/inventory/clients/:clientId', authenticate, requirePermission('assets', 'read_all'), inventoryController.getClientInventory);

// User Inventory
router.get('/inventory/users/:userId', authenticate, requirePermission('assets', 'read_all'), inventoryController.getUserInventory);

// ==================== REMOTE ACCESS ====================
router.use('/remote-access', remoteAccessRoutes);

// ==================== STATUS PAGE ====================
import statusPageRoutes from '../modules/statusPage/statusPageRoutes.js';
router.use('/status', statusPageRoutes);

// ==================== ADVANCED TEMPLATES ====================
import advancedTemplateRoutes from '../modules/templates/advancedTemplateRoutes.js';
router.use('/advanced-templates', advancedTemplateRoutes);

// ==================== WORKFLOW ENGINE ====================
import workflowRoutes from '../modules/workflow/workflowRoutes.js';
router.use('/workflow', workflowRoutes);

// ==================== BUSINESS INTELLIGENCE ====================
import biRoutes from '../modules/bi/biRoutes.js';
router.use('/bi', biRoutes);

// ==================== GLOBAL SEARCH ====================
import searchRoutes from '../modules/search/searchRoutes.js';
router.use('/search', searchRoutes);

// ==================== COLLABORATION ====================
import collaborationRoutes from '../modules/collaboration/collaborationRoutes.js';
router.use('/collaboration', collaborationRoutes);

// ==================== GAMIFICATION ====================
import gamificationRoutes from '../modules/gamification/gamificationRoutes.js';
router.use('/gamification', gamificationRoutes);

// ==================== SECURITY ====================
import securityRoutes from '../modules/security/securityRoutes.js';
router.use('/security', securityRoutes);

// ==================== INTEGRATIONS ====================
import integrationRoutes from '../modules/integrations/integrationRoutes.js';
router.use('/integrations', integrationRoutes);

// ==================== SERVICE CATALOG V2 (Com Hierarquia e Tipos) ====================
import catalogRoutes from '../modules/catalog/catalogRoutes.js';
router.use('/catalog', catalogRoutes);

// ==================== CATALOG ACCESS CONTROL ====================
import catalogAccessRoutes from '../modules/catalogAccess/catalogAccessRoutes.js';
router.use('/catalog-access', catalogAccessRoutes);

// ==================== RBAC (Role-Based Access Control) ====================
import rbacRoutes from './rbacRoutes.js';
router.use('/rbac', rbacRoutes);

// ==================== EMAIL TEST ====================
router.use('/', emailTestRoutes);

// ==================== EMAIL INBOUND WEBHOOK (Público, autenticado por segredo do tenant) ====================
import { handleInboundEmailWebhook } from '../modules/settings/emailInboundController.js';
router.post('/webhooks/email/inbound/:orgSlug/:secret', handleInboundEmailWebhook);

// ==================== DEBUG ROUTES (Apenas fora de produção) ====================
if (process.env.NODE_ENV !== 'production') {
  router.use('/', debugRoutes);
  router.use('/', debugUserRoutes);
}

// ==================== FIX ROUTES (Admin only) ====================
router.use('/', fixTicketsRoutes);

// ==================== DOWNLOADS (Desktop Agent) ====================
router.get('/downloads/agent/info', downloadController.getAgentInfo);
router.get('/downloads/agent/:platform', downloadController.downloadAgent);
router.post('/downloads/agent/upload', authenticate, downloadController.uploadAgent);
router.delete('/downloads/agent/:filename', authenticate, downloadController.deleteAgent);

// ==================== PROJECT MANAGEMENT ====================
import projectRoutes from '../modules/projects/projectRoutes.js';
router.use('/projects', projectRoutes);

// ==================== REPORTS ====================
import reportsRoutes from '../modules/reports/reportsRoutes.js';
router.use('/reports', reportsRoutes);

// ==================== ITSM ENTERPRISE (Onda 10: Expediente/Feriados, Problemas ITIL v4 & Relatórios Agendados) ====================
const itsmAgentRoles = ['org-admin', 'org-manager', 'org-technician', 'agent', 'gerente', 'supervisor', 'agente', 'technician', 'super-admin', 'provider-admin'];
const itsmAdminRoles = ['org-admin', 'org-manager', 'admin', 'gerente', 'super-admin', 'provider-admin'];

router.get('/settings/business-hours', authenticate, validateContext, injectContext, authorize(...itsmAgentRoles), itsmEnterpriseController.getBusinessHoursSettings);
router.put('/settings/business-hours', authenticate, validateContext, injectContext, authorize(...itsmAdminRoles), auditLog('update', 'business_hours'), itsmEnterpriseController.updateBusinessHoursSettings);

router.get('/itsm/problems', authenticate, validateContext, injectContext, authorize(...itsmAgentRoles), itsmEnterpriseController.getProblems);
router.post('/itsm/problems', authenticate, validateContext, injectContext, authorize(...itsmAgentRoles), auditLog('create', 'itil_problem'), itsmEnterpriseController.createProblem);
router.put('/itsm/problems/:id', authenticate, validateContext, injectContext, authorize(...itsmAgentRoles), auditLog('update', 'itil_problem'), itsmEnterpriseController.updateProblem);
router.delete('/itsm/problems/:id', authenticate, validateContext, injectContext, authorize(...itsmAdminRoles), auditLog('delete', 'itil_problem'), itsmEnterpriseController.deleteProblem);
router.post('/itsm/problems/:id/tickets', authenticate, validateContext, injectContext, authorize(...itsmAgentRoles), auditLog('create', 'itil_problem_ticket'), itsmEnterpriseController.linkTicketToProblem);
router.delete('/itsm/problems/:id/tickets/:ticketId', authenticate, validateContext, injectContext, authorize(...itsmAgentRoles), auditLog('delete', 'itil_problem_ticket'), itsmEnterpriseController.unlinkTicketFromProblem);

router.get('/itsm/scheduled-reports', authenticate, validateContext, injectContext, authorize(...itsmAdminRoles), itsmEnterpriseController.getScheduledReports);
router.post('/itsm/scheduled-reports', authenticate, validateContext, injectContext, authorize(...itsmAdminRoles), auditLog('create', 'scheduled_report'), itsmEnterpriseController.createScheduledReport);
router.put('/itsm/scheduled-reports/:id', authenticate, validateContext, injectContext, authorize(...itsmAdminRoles), auditLog('update', 'scheduled_report'), itsmEnterpriseController.updateScheduledReport);
router.delete('/itsm/scheduled-reports/:id', authenticate, validateContext, injectContext, authorize(...itsmAdminRoles), auditLog('delete', 'scheduled_report'), itsmEnterpriseController.deleteScheduledReport);
router.post('/itsm/scheduled-reports/:id/run-now', authenticate, validateContext, injectContext, authorize(...itsmAdminRoles), itsmEnterpriseController.runScheduledReportNow);

// ==================== ITIL v4 CHANGE MANAGEMENT / RFC & CAB (Onda 12) ====================
router.get('/itsm/changes', authenticate, validateContext, injectContext, authorize(...itsmAgentRoles), changeController.getChanges);
router.get('/itsm/changes/fsc.ics', authenticate, validateContext, injectContext, authorize(...itsmAgentRoles), changeController.exportChangesFscIcs);
router.get('/itsm/changes/:id', authenticate, validateContext, injectContext, authorize(...itsmAgentRoles), changeController.getChangeById);
router.post('/itsm/changes', authenticate, validateContext, injectContext, authorize(...itsmAgentRoles), auditLog('create', 'itil_change'), changeController.createChange);
router.put('/itsm/changes/:id', authenticate, validateContext, injectContext, authorize(...itsmAgentRoles), auditLog('update', 'itil_change'), changeController.updateChange);
router.delete('/itsm/changes/:id', authenticate, validateContext, injectContext, authorize(...itsmAdminRoles), auditLog('delete', 'itil_change'), changeController.deleteChange);
router.post('/itsm/changes/:id/transition', authenticate, validateContext, injectContext, authorize(...itsmAgentRoles), auditLog('update', 'itil_change_status'), changeController.transitionChangeStatus);
router.post('/itsm/changes/:id/cab/members', authenticate, validateContext, injectContext, authorize(...itsmAdminRoles), auditLog('create', 'itil_change_cab_member'), changeController.addCabMember);
router.post('/itsm/changes/:id/cab/vote', authenticate, validateContext, injectContext, authorize(...itsmAgentRoles), auditLog('update', 'itil_change_cab_vote'), changeController.submitCabVote);
router.post('/itsm/changes/:id/links', authenticate, validateContext, injectContext, authorize(...itsmAgentRoles), auditLog('create', 'itil_change_link'), changeController.linkItemToChange);
router.delete('/itsm/changes/:id/links/:linkId', authenticate, validateContext, injectContext, authorize(...itsmAgentRoles), auditLog('delete', 'itil_change_link'), changeController.unlinkItemFromChange);

// ==================== OMNICHANNEL INTEGRATIONS PER TENANT (Onda 13: Slack, Teams, WhatsApp & Webhooks) ====================
router.get('/settings/omnichannel', authenticate, validateContext, injectContext, authorize(...itsmAdminRoles), omnichannelController.getOmnichannelChannels);
router.post('/settings/omnichannel', authenticate, validateContext, injectContext, authorize(...itsmAdminRoles), auditLog('create', 'omnichannel_channel'), omnichannelController.createOmnichannelChannel);
router.put('/settings/omnichannel/:channelId', authenticate, validateContext, injectContext, authorize(...itsmAdminRoles), auditLog('update', 'omnichannel_channel'), omnichannelController.updateOmnichannelChannel);
router.delete('/settings/omnichannel/:channelId', authenticate, validateContext, injectContext, authorize(...itsmAdminRoles), auditLog('delete', 'omnichannel_channel'), omnichannelController.deleteOmnichannelChannel);
router.post('/settings/omnichannel/:channelId/test', authenticate, validateContext, injectContext, authorize(...itsmAdminRoles), omnichannelController.testOmnichannelChannel);

// ==================== PLANS (Gestão de Planos e Features) ====================
import * as planControllerCRUD from '../modules/plans/planController.js';

// Rota pública - planos para landing page
router.get('/plans/public', planControllerCRUD.getPublicPlans);

// Rotas de CRUD para backoffice (provider)
router.get('/plans', authenticate, authorize('super-admin', 'provider-admin'), planControllerCRUD.getPlans);
router.post('/plans', authenticate, authorize('super-admin', 'provider-admin'), auditLog('create', 'plan'), planControllerCRUD.createPlan);
router.get('/plans/:id/subscriptions', authenticate, authorize('super-admin', 'provider-admin'), planControllerCRUD.getPlanSubscriptions);
router.get('/plans/:id', authenticate, authorize('super-admin', 'provider-admin'), planControllerCRUD.getPlanById);
router.put('/plans/:id', authenticate, authorize('super-admin', 'provider-admin'), auditLog('update', 'plan'), planControllerCRUD.updatePlan);
router.delete('/plans/:id', authenticate, authorize('super-admin', 'provider-admin'), auditLog('delete', 'plan'), planControllerCRUD.deletePlan);
router.put('/plans/:id/activate', authenticate, authorize('super-admin', 'provider-admin'), auditLog('update', 'plan'), planControllerCRUD.activatePlan);
router.put('/plans/:id/deactivate', authenticate, authorize('super-admin', 'provider-admin'), auditLog('update', 'plan'), planControllerCRUD.deactivatePlan);

// Rotas para organizações (features e limites) - usar prefixo diferente
router.use('/plan-features', planRoutes);

export default router;

