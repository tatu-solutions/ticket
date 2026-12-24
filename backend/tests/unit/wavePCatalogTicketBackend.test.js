import { expect } from 'chai';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  normalizePriorityKey,
  getPriorityVariants,
  initSlaStateForStatus,
  applySlaPauseTransition,
  computeEffectiveBusinessHours,
} from '../../src/utils/slaPauseHelper.js';
import {
  canUserApproveTicket,
  buildApprovalDecisionMetadata,
  hasExplicitApproverPermission,
} from '../../src/utils/ticketApprovalHelper.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_SRC = path.resolve(__dirname, '../../src');

const readSrc = (rel) => fs.readFileSync(path.join(BACKEND_SRC, rel), 'utf8');

describe('Wave P - Catalog ACL Unification, Real SLA Pauses, Polymorphic Approvals & Ticket Lifecycle', () => {
  describe('P1. SLA Pause Helper & Priority Normalization', () => {
    it('normalizes accented and capitalized priorities cleanly', () => {
      expect(normalizePriorityKey('Média')).to.equal('media');
      expect(normalizePriorityKey('Crítica')).to.equal('critica');
      expect(normalizePriorityKey('ALTA')).to.equal('alta');
      expect(normalizePriorityKey('Urgente')).to.equal('urgente');
      expect(getPriorityVariants('Média')).to.include.members(['media', 'Média']);
    });

    it('initializes paused slaState when a ticket starts in aguardando_aprovacao', () => {
      const t0 = new Date('2026-12-24T09:00:00Z');
      const state = initSlaStateForStatus('aguardando_aprovacao', t0);
      expect(state.isPaused).to.equal(true);
      expect(state.pausedAt).to.equal(t0.toISOString());
      expect(state.pauseReason).to.equal('aguardando_aprovacao');

      const activeState = initSlaStateForStatus('novo', t0);
      expect(activeState.isPaused).to.equal(false);
      expect(activeState.pausedAt).to.equal(null);
    });

    it('subtracts real paused intervals (aguardando_aprovacao + aguardando_cliente) when resuming SLA', () => {
      const createdAt = new Date('2026-12-24T08:00:00Z');
      const approvedAt = new Date('2026-12-24T12:00:00Z'); // 4h paused waiting approval
      const waitClientAt = new Date('2026-12-24T13:00:00Z'); // 1h active work
      const clientRepliedAt = new Date('2026-12-24T16:00:00Z'); // 3h paused waiting client
      const checkNow = new Date('2026-12-24T17:00:00Z'); // +1h active work => total active MUST be 2h (not 9h!)

      let meta = { slaState: initSlaStateForStatus('aguardando_aprovacao', createdAt) };
      meta = applySlaPauseTransition(meta, 'aguardando_aprovacao', 'novo', approvedAt);
      expect(meta.slaState.isPaused).to.equal(false);
      expect(meta.slaState.pauseIntervals).to.have.lengthOf(1);
      expect(meta.slaState.totalPausedMinutes).to.equal(240);

      meta = applySlaPauseTransition(meta, 'em_progresso', 'aguardando_cliente', waitClientAt);
      expect(meta.slaState.isPaused).to.equal(true);

      meta = applySlaPauseTransition(meta, 'aguardando_cliente', 'em_progresso', clientRepliedAt);
      expect(meta.slaState.isPaused).to.equal(false);
      expect(meta.slaState.pauseIntervals).to.have.lengthOf(2);
      expect(meta.slaState.totalPausedMinutes).to.equal(420);

      const linearHours = (a, b) => (b.getTime() - a.getTime()) / 3600000;
      const effectiveHours = computeEffectiveBusinessHours(createdAt, checkNow, meta.slaState, linearHours);
      expect(effectiveHours).to.equal(2);
    });
  });

  describe('P2. Polymorphic Approval Rules (Tenant + Client B2B Segregation + Approver Permission)', () => {
    const ticket = {
      id: 't-1',
      organizationId: 'org-1',
      clientId: 'client-a',
      requiresApproval: true,
      approvalStatus: 'pending',
    };

    it('allows org-admin of the same tenant and blocks org-admin of another tenant', () => {
      const sameOrgAdmin = { id: 'u1', role: 'org-admin', organizationId: 'org-1' };
      const otherOrgAdmin = { id: 'u2', role: 'org-admin', organizationId: 'org-2' };

      expect(canUserApproveTicket(sameOrgAdmin, ticket)).to.deep.equal({ allowed: true, actorType: 'organization' });
      expect(canUserApproveTicket(otherOrgAdmin, ticket).allowed).to.equal(false);
    });

    it('allows client-admin of the same client B2B and blocks client-admin of another client B2B', () => {
      const sameClientAdmin = { id: 'c1', role: 'client-admin', userType: 'client', organizationId: 'org-1', clientId: 'client-a' };
      const otherClientAdmin = { id: 'c2', role: 'client-admin', userType: 'client', organizationId: 'org-1', clientId: 'client-b' };

      expect(canUserApproveTicket(sameClientAdmin, ticket)).to.deep.equal({ allowed: true, actorType: 'client' });
      expect(canUserApproveTicket(otherClientAdmin, ticket)).to.deep.equal({ allowed: false, reason: 'cross_client' });
    });

    it('allows any organization or client user explicitly granted approver permission (catalog.approve or settings.canApprove)', () => {
      const regularOrgTech = { id: 't1', role: 'org-technician', organizationId: 'org-1', permissions: [] };
      const approverOrgTech = { id: 't2', role: 'org-technician', organizationId: 'org-1', permissions: ['catalog.approve'] };
      const regularClientUser = { id: 'cu1', role: 'client-user', userType: 'client', organizationId: 'org-1', clientId: 'client-a', permissions: [] };
      const approverClientUser = { id: 'cu2', role: 'client-user', userType: 'client', organizationId: 'org-1', clientId: 'client-a', settings: { canApprove: true } };

      expect(canUserApproveTicket(regularOrgTech, ticket).allowed).to.equal(false);
      expect(canUserApproveTicket(approverOrgTech, ticket)).to.deep.equal({ allowed: true, actorType: 'organization' });
      expect(canUserApproveTicket(regularClientUser, ticket).allowed).to.equal(false);
      expect(canUserApproveTicket(approverClientUser, ticket)).to.deep.equal({ allowed: true, actorType: 'client' });
      expect(hasExplicitApproverPermission(approverClientUser)).to.equal(true);
    });

    it('allows catalogItem.defaultApproverId on org side and builds polymorphic approvalDecision metadata', () => {
      const designatedApprover = { id: 'agent-99', role: 'agent', organizationId: 'org-1', permissions: [] };
      const res = canUserApproveTicket(designatedApprover, ticket, { catalogItem: { defaultApproverId: 'agent-99' } });
      expect(res).to.deep.equal({ allowed: true, actorType: 'organization' });

      const meta = buildApprovalDecisionMetadata({}, { id: 'c1', name: 'Ana Admin', email: 'ana@empresa.ao' }, 'client', 'approved', 'OK');
      expect(meta.approvalDecision).to.include({
        decision: 'approved',
        actorType: 'client',
        actorId: 'c1',
        actorName: 'Ana Admin',
      });
    });
  });

  describe('P3. Structural Backend Contracts (ACL Unification, Security, Bulk, Merge, History & Models)', () => {
    it('eliminates ACL split-brain by delegating client and client-user controllers to catalogAccessService', () => {
      const clientCtrl = readSrc('modules/clients/clientCatalogAccessController.js');
      const userCtrl = readSrc('modules/catalogAccess/catalogAccessController.js');
      const aclService = readSrc('services/catalogAccessService.js');

      expect(clientCtrl).to.include('catalogAccessService.getClientAccess');
      expect(clientCtrl).to.include('catalogAccessService.setClientAccess');
      expect(userCtrl).to.include('catalogAccessService.getUserAccess');
      expect(userCtrl).to.include('catalogAccessService.setUserAccess');
      expect(userCtrl).to.include('clientAccess');
      expect(aclService).to.include('itemPermittedCategoryIds');
      expect(aclService).to.include('totalItemCount');
    });

    it('prevents catalogModelSimple from overwriting V2 CatalogCategory/CatalogItem models', () => {
      const simpleSrc = readSrc('modules/catalog/catalogModelSimple.js');
      expect(simpleSrc).to.include("import { CatalogCategory, CatalogItem } from './catalogModel.js'");
      expect(simpleSrc).to.not.include("sequelize.define('CatalogCategory'");
      expect(simpleSrc).to.not.include("sequelize.define('CatalogItem'");
    });

    it('enforces ACL, isPublic, required customFields, userPriority and attachment allowlist in catalogService', () => {
      const src = readSrc('services/catalogService.js');
      expect(src).to.include('catalogAccessService.hasAccessToItem');
      expect(src).to.include('CATALOG_ACCESS_DENIED');
      expect(src).to.include('Campos obrigatórios não preenchidos');
      expect(src).to.include('userProvidedPriority || userPriority');
      expect(src).to.include('ALLOWED_BASE64_EXTENSIONS');
      expect(src).to.include('sendTicketCreatedConfirmationEmail');
    });

    it('fixes ticketModel beforeCreate error shadowing and ticketHistory cancelled/merged + real author enrichment', () => {
      const ticketModelSrc = readSrc('modules/tickets/ticketModel.js');
      const historyModelSrc = readSrc('modules/tickets/ticketHistoryModel.js');
      const historyHelperSrc = readSrc('modules/tickets/ticketHistoryHelper.js');

      expect(ticketModelSrc).to.include('catch (autoFillError)');
      expect(ticketModelSrc).to.include('if (!ticket.ticketNumber)');
      expect(historyModelSrc).to.include("'cancelled'");
      expect(historyModelSrc).to.include("'merged'");
      expect(historyHelperSrc).to.include('plain.user = plain.userId');
    });

    it('hardens bulkUpdateTickets, mergeTickets, slaMonitor, ticketController and commentController', () => {
      const bulkSrc = readSrc('modules/itsm/itsmEnterpriseController.js');
      const mergeSrc = readSrc('modules/tickets/ticketMergeController.js');
      const slaMonSrc = readSrc('jobs/slaMonitor.js');
      const ticketCtrlSrc = readSrc('modules/tickets/ticketController.js');
      const commentCtrlSrc = readSrc('modules/comments/commentController.js');
      const transitionsSrc = readSrc('utils/ticketStatusTransitions.js');

      expect(bulkSrc).to.include('ticketVisibilityService.canViewTicket');
      expect(bulkSrc).to.include('isPendingApproval');
      expect(bulkSrc).to.include('applySlaPauseTransition');
      expect(mergeSrc).to.include('Não é possível mesclar um ticket consigo próprio');
      expect(mergeSrc).to.include('Não é permitido mesclar tickets de empresas clientes diferentes');
      expect(slaMonSrc).to.include('computeEffectiveBusinessHours');
      expect(ticketCtrlSrc).to.include('if (ticket.slaId)');
      expect(ticketCtrlSrc).to.include('canUserApproveTicket');
      expect(ticketCtrlSrc).to.include('canViewTicketAsync');
      expect(ticketCtrlSrc).to.not.include("updateData.firstResponseAt = new Date()");
      expect(commentCtrlSrc).to.include('clientTicketVisibilityService.canViewTicketAsync');
      expect(transitionsSrc).to.include('isClientActor(user)');
      expect(transitionsSrc).to.include('applySlaPauseTransition');
    });
  });
});
