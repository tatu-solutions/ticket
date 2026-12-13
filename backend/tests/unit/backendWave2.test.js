import { expect } from 'chai';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { authorize, normalizeAllowedRoles } from '../../src/middleware/authorize.js';
import slaMonitor from '../../src/jobs/slaMonitor.js';
import { ACTIVE_SUBSCRIPTION_STATUSES } from '../../src/services/featureAccessService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Backend Wave 2 (Core Engines & Contracts)', () => {
  describe('authorize middleware flattening & role aliases', () => {
    it('flattens array arguments like authorize(["admin", "org-admin"])', () => {
      const roles = normalizeAllowedRoles(['admin', 'org-admin']);
      expect(roles).to.include('admin');
      expect(roles).to.include('org-admin');
      expect(roles).to.include('super-admin');
    });

    it('allows org-admin when route declares authorize(["admin"])', () => {
      const mw = authorize(['admin']);
      let nextCalled = false;
      let statusCode = 200;

      mw(
        { user: { email: 'org@demo.com', role: 'org-admin' }, path: '/test' },
        { status: (code) => { statusCode = code; return { json: () => {} }; } },
        () => { nextCalled = true; }
      );

      expect(nextCalled).to.equal(true);
      expect(statusCode).to.equal(200);
    });

    it('blocks client-user on admin/agent routes', () => {
      const mw = authorize(['admin', 'agent']);
      let nextCalled = false;
      let statusCode = 200;

      mw(
        { user: { email: 'client@demo.com', role: 'client-user' }, path: '/test' },
        { status: (code) => { statusCode = code; return { json: () => {} }; } },
        () => { nextCalled = true; }
      );

      expect(nextCalled).to.equal(false);
      expect(statusCode).to.equal(403);
    });
  });

  describe('SLA Monitor responseTimeMinutes / resolutionTimeMinutes conversion', () => {
    it('converts responseTimeMinutes and resolutionTimeMinutes to hours', () => {
      const sla = { responseTimeMinutes: 90, resolutionTimeMinutes: 240 };
      expect(slaMonitor.resolveSlaHours(sla, 'response')).to.equal(1.5);
      expect(slaMonitor.resolveSlaHours(sla, 'resolution')).to.equal(4);
    });

    it('calculates remaining time accurately using minute-based SLA fields', () => {
      const remaining = slaMonitor.calculateTimeRemaining(
        { sla: { responseTimeMinutes: 120 }, slaTimeElapsed: 0.5 },
        'response'
      );
      expect(remaining).to.deep.equal({ hours: 1, minutes: 30 });
    });

    it('uses org_ (underscore) room name for WebSocket SLA broadcasts', () => {
      const content = fs.readFileSync(path.resolve(__dirname, '../../src/jobs/slaMonitor.js'), 'utf8');
      expect(content).to.not.include('`org-${');
      expect(content).to.include('`org_${');
    });
  });

  describe('FeatureAccessService trial support', () => {
    it('includes both active and trial statuses', () => {
      expect(ACTIVE_SUBSCRIPTION_STATUSES).to.include('active');
      expect(ACTIVE_SUBSCRIPTION_STATUSES).to.include('trial');
    });
  });

  describe('Regression guards for legacy queries & jobs', () => {
    it('clientUserManagementController does not query invalid enum client_user', () => {
      const content = fs.readFileSync(
        path.resolve(__dirname, '../../src/modules/clients/clientUserManagementController.js'),
        'utf8'
      );
      expect(content).to.not.include("requesterType: 'client_user'");
    });

    it('autoCloseInactiveTicketsJob updates reminder metadata with silent: true', () => {
      const content = fs.readFileSync(
        path.resolve(__dirname, '../../src/jobs/autoCloseInactiveTicketsJob.js'),
        'utf8'
      );
      expect(content).to.include('{ silent: true }');
    });

    it('remoteAccessController uses getIO() instead of req.app.get("io")', () => {
      const content = fs.readFileSync(
        path.resolve(__dirname, '../../src/modules/remoteAccess/remoteAccessController.js'),
        'utf8'
      );
      expect(content).to.not.include("req.app.get('io')");
      expect(content).to.include('getIO()');
    });
  });
});
