import { expect } from 'chai';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { submitContactForm } from '../../src/modules/saas/saasController.js';
import { getPerformanceMetrics } from '../../src/modules/organizations/providerReportsMonitoringController.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Wave 3 (Backoffice & Portal SaaS Recovery)', () => {
  describe('POST /api/saas/contact validation', () => {
    it('returns 400 when required fields are missing', async () => {
      let status = 200;
      let payload = null;
      await submitContactForm(
        { body: { name: 'Ana' } },
        {
          status(code) { status = code; return this; },
          json(body) { payload = body; return this; }
        },
        () => {}
      );
      expect(status).to.equal(400);
      expect(payload.success).to.equal(false);
    });

    it('returns 400 when email is invalid', async () => {
      let status = 200;
      let payload = null;
      await submitContactForm(
        { body: { name: 'Ana', email: 'not-an-email', message: 'Olá' } },
        {
          status(code) { status = code; return this; },
          json(body) { payload = body; return this; }
        },
        () => {}
      );
      expect(status).to.equal(400);
      expect(payload.success).to.equal(false);
    });
  });

  describe('Provider Monitoring Performance Endpoint', () => {
    it('returns real Node.js process and OS memory/CPU metrics', async () => {
      let payload = null;
      await getPerformanceMetrics(
        {},
        { json(body) { payload = body; return this; } },
        () => {}
      );
      expect(payload.success).to.equal(true);
      expect(payload.metrics.cpuCount).to.be.greaterThan(0);
      expect(payload.metrics.memory.rssMB).to.be.greaterThan(0);
      expect(payload.metrics.nodeVersion).to.be.a('string');
    });
  });

  describe('Subscription rejectSubscription ENUM safety', () => {
    it('does not write invalid enum value status: "rejected"', () => {
      const content = fs.readFileSync(
        path.resolve(__dirname, '../../src/modules/subscriptions/subscriptionController.js'),
        'utf8'
      );
      expect(content).to.not.include("status: 'rejected'");
    });
  });

  describe('Routes registration for Backoffice reports & monitoring', () => {
    it('registers all 6 /provider/reports/* and /provider/monitoring/* routes', () => {
      const routesContent = fs.readFileSync(
        path.resolve(__dirname, '../../src/routes/index.js'),
        'utf8'
      );
      expect(routesContent).to.include("'/provider/reports/financial'");
      expect(routesContent).to.include("'/provider/reports/usage'");
      expect(routesContent).to.include("'/provider/reports/support'");
      expect(routesContent).to.include("'/provider/monitoring/status'");
      expect(routesContent).to.include("'/provider/monitoring/performance'");
      expect(routesContent).to.include("'/provider/monitoring/logs'");
    });
  });
});
