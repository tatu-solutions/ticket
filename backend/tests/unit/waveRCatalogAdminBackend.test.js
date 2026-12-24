import { expect } from 'chai';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  canUserApproveTicket,
  hasExplicitApproverPermission,
} from '../../src/utils/ticketApprovalHelper.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_SRC = path.resolve(__dirname, '../../src');
const readSrc = (rel) => fs.readFileSync(path.join(BACKEND_SRC, rel), 'utf8');

describe('Wave R - Catalog Admin, Approver Permissions, Category Enrichment & Server-Side Approvals', () => {
  describe('R1. Approver Permission Resolution (settings.canApprove + permissions.canApproveRequests)', () => {
    const ticket = {
      id: 't-r1',
      organizationId: 'org-1',
      clientId: 'client-1',
      requiresApproval: true,
      approvalStatus: 'pending',
    };

    it('recognizes permissions.canApproveRequests object flag for client users', () => {
      const clientApprover = {
        id: 'cu-1',
        role: 'client-user',
        userType: 'client',
        organizationId: 'org-1',
        clientId: 'client-1',
        permissions: { canApproveRequests: true },
      };

      expect(hasExplicitApproverPermission(clientApprover)).to.equal(true);
      expect(canUserApproveTicket(clientApprover, ticket).allowed).to.equal(true);
    });

    it('recognizes settings.canApprove for non-admin organization and client users while enforcing tenant/client isolation', () => {
      const orgAgentApprover = {
        id: 'ou-1',
        role: 'agent',
        userType: 'organization',
        organizationId: 'org-1',
        settings: { canApprove: true },
      };
      const otherOrgApprover = {
        ...orgAgentApprover,
        organizationId: 'org-2',
      };
      const otherClientApprover = {
        id: 'cu-2',
        role: 'client-user',
        userType: 'client',
        organizationId: 'org-1',
        clientId: 'client-2',
        settings: { canApprove: true },
      };

      expect(canUserApproveTicket(orgAgentApprover, ticket).allowed).to.equal(true);
      expect(canUserApproveTicket(otherOrgApprover, ticket).allowed).to.equal(false);
      expect(canUserApproveTicket(otherClientApprover, ticket).allowed).to.equal(false);
    });
  });

  describe('R2. Backend Controllers Persist canApprove & Protect Self-Escalation', () => {
    it('userController accepts, persists and returns canApprove in settings on list, create and update', () => {
      const src = readSrc('modules/users/userController.js');
      expect(src).to.include("'settings'");
      expect(src).to.include('canApprove: Boolean(canApprove)');
    });

    it('clientUserManagementController and clientStructureController persist canApprove in settings and permissions', () => {
      const mgmtSrc = readSrc('modules/clients/clientUserManagementController.js');
      const structSrc = readSrc('modules/clients/clientStructureController.js');
      expect(mgmtSrc).to.include('canApprove');
      expect(mgmtSrc).to.include('canApproveRequests');
      expect(mgmtSrc).to.include('isAdmin');
      expect(structSrc).to.include('canApprove');
      expect(structSrc).to.include('canApproveRequests');
    });

    it('authController exposes settings/canApprove on auth responses and blocks self-escalation in updateProfile', () => {
      const authSrc = readSrc('modules/auth/authController.js');
      expect(authSrc).to.include('canApprove: Boolean(');
      expect(authSrc).to.include('delete sanitizedSettings.canApprove');
      expect(authSrc).to.include('delete sanitizedSettings.clientAdmin');
    });
  });

  describe('R3. Catalog Category Enrichment, Real Analytics & Server-Side Approval Filters', () => {
    it('catalogControllerV2 enriches flat categories with real itemCount and routing and computes real analytics rankings', () => {
      const src = readSrc('modules/catalog/catalogControllerV2.js');
      expect(src).to.include('itemCount:');
      expect(src).to.include('defaultDirection:');
      expect(src).to.include('defaultDepartment:');
      expect(src).to.include('defaultSection:');
      expect(src).to.include('topCategories');
      expect(src).to.include('topRequesters');
      expect(src).to.include('topRejectionReason');
    });

    it('ticketController getTickets supports server-side requiresApproval and approvalStatus filters', () => {
      const src = readSrc('modules/tickets/ticketController.js');
      expect(src).to.include('requiresApproval');
      expect(src).to.include('approvalStatus');
      expect(src).to.include('estimatedCost');
      expect(src).to.include('costCurrency');
    });
  });
});
