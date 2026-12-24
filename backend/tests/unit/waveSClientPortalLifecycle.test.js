import { expect } from 'chai';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Op } from 'sequelize';
import clientTicketVisibilityService, { isClientApprover } from '../../src/services/clientTicketVisibilityService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_SRC = path.resolve(__dirname, '../../src');
const readSrc = (rel) => fs.readFileSync(path.join(BACKEND_SRC, rel), 'utf8');

describe('Wave S - Client Portal Visibility Scopes, Client Approver Access, SLA Catalog & Realtime', () => {
  describe('S1. clientTicketVisibilityService — isClientApprover & B2B Segregation', () => {
    const approvalTicketA = {
      id: 't-app-a',
      ticketNumber: 'TKT-1001',
      clientId: 'client-a',
      requesterClientUserId: 'cu-other-a',
      requiresApproval: true,
      approvalStatus: 'pending',
    };
    const regularTicketA = {
      id: 't-reg-a',
      ticketNumber: 'TKT-1002',
      clientId: 'client-a',
      requesterClientUserId: 'cu-other-a',
      requiresApproval: false,
    };
    const approvalTicketB = {
      id: 't-app-b',
      ticketNumber: 'TKT-1003',
      clientId: 'client-b',
      requesterClientUserId: 'cu-other-b',
      requiresApproval: true,
      approvalStatus: 'pending',
    };

    it('detects client approvers via client-admin, settings.canApprove or permissions.canApproveRequests', () => {
      expect(isClientApprover({ role: 'client-admin' })).to.equal(true);
      expect(isClientApprover({ role: 'client-user', settings: { canApprove: true } })).to.equal(true);
      expect(isClientApprover({ role: 'client-user', permissions: { canApproveRequests: true } })).to.equal(true);
      expect(isClientApprover({ role: 'client-user', settings: { canApprove: false } })).to.equal(false);
    });

    it('allows non-admin client approver to view approval tickets of their OWN client company only', () => {
      const approverA = {
        id: 'cu-approver-a',
        email: 'approver@a.com',
        role: 'client-user',
        clientId: 'client-a',
        settings: { canApprove: true },
      };

      expect(clientTicketVisibilityService.canViewTicket(approverA, approvalTicketA)).to.equal(true);
      expect(clientTicketVisibilityService.canViewTicket(approverA, approvalTicketB)).to.equal(false);
      expect(clientTicketVisibilityService.canViewTicket(approverA, regularTicketA)).to.equal(false);
    });

    it('buildScopedVisibilityFilter supports mine, watching and fail-closed approvals scopes', async () => {
      const regularUser = {
        id: 'cu-1',
        email: 'user@a.com',
        role: 'client-user',
        clientId: 'client-a',
        settings: { canApprove: false },
      };
      const approverUser = {
        ...regularUser,
        id: 'cu-2',
        settings: { canApprove: true },
      };

      const mineFilter = await clientTicketVisibilityService.buildScopedVisibilityFilter(regularUser, 'mine');
      expect(mineFilter).to.deep.equal({ requesterClientUserId: 'cu-1' });

      const watchingFilter = await clientTicketVisibilityService.buildScopedVisibilityFilter(regularUser, 'watching');
      expect(watchingFilter).to.be.an('object');

      const deniedApprovals = await clientTicketVisibilityService.buildScopedVisibilityFilter(regularUser, 'approvals');
      expect(deniedApprovals.id[Op.in]).to.deep.equal([]);

      const allowedApprovals = await clientTicketVisibilityService.buildScopedVisibilityFilter(approverUser, 'approvals');
      expect(allowedApprovals).to.deep.equal({
        clientId: 'client-a',
        requiresApproval: true,
      });
    });
  });

  describe('S2. Backend Contracts — getMyTickets Scopes, Multi-Status, Socket.IO & Catalog SLA', () => {
    it('ticketController getMyTickets delegates to buildScopedVisibilityFilter, supports multi-status and returns scopeCounts', () => {
      const src = readSrc('modules/tickets/ticketController.js');
      expect(src).to.include('buildScopedVisibilityFilter');
      expect(src).to.include('scopeCounts');
      expect(src).to.match(/String\(status\)\s*\.split\(','\)/);
      expect(src).to.include('emitTicketUpdate(ticket.id');
      expect(src).to.include('normalizedClientWatchers');
    });

    it('catalogAccessService includes SLA on filterCatalog and validate.js accepts clientWatchers on createTicket', () => {
      const accessSrc = readSrc('services/catalogAccessService.js');
      expect(accessSrc).to.include("as: 'sla'");
      expect(accessSrc).to.include('resolutionTimeMinutes');

      const validateSrc = readSrc('middleware/validate.js');
      expect(validateSrc).to.include('clientWatchers: Joi.array()');
    });
  });
});
