import { expect } from 'chai';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { resolveNextSlaAlertStage } from '../../src/jobs/slaMonitor.js';
import { isLogEligibleForRetry } from '../../src/jobs/emailRetryJob.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Correção Flood de Emails — SLA Monitor Monotónico & Purga da Fila de Retry', () => {
  describe('resolveNextSlaAlertStage (anti-loop SLA)', () => {
    it('nunca regride de violated para critical/warning/attention evitando flood a cada 5 minutos', () => {
      expect(resolveNextSlaAlertStage(120, 'ok')).to.equal('violated');
      expect(resolveNextSlaAlertStage(120, 'violated')).to.equal(null);
      expect(resolveNextSlaAlertStage(95, 'violated')).to.equal(null);
      expect(resolveNextSlaAlertStage(80, 'critical')).to.equal(null);
      expect(resolveNextSlaAlertStage(92, 'critical')).to.equal(null);
      expect(resolveNextSlaAlertStage(101, 'critical')).to.equal('violated');
      expect(resolveNextSlaAlertStage(76, 'attention')).to.equal('warning');
      expect(resolveNextSlaAlertStage(40, 'ok')).to.equal(null);
    });
  });

  describe('Purga da Fila de Reenvio Automático', () => {
    it('ignora imediatamente emails marcados como cancelled ou com retryCount=99 no emailRetryJob', () => {
      const now = Date.now();
      const recent = new Date(now - 20 * 60 * 1000).toISOString();

      const pendingFailed = {
        direction: 'outbound',
        status: 'failed',
        retryCount: 0,
        createdAt: recent,
        updatedAt: recent
      };
      expect(isLogEligibleForRetry(pendingFailed, now)).to.equal(true);

      const cancelledLog = {
        ...pendingFailed,
        status: 'cancelled',
        retryCount: 99
      };
      expect(isLogEligibleForRetry(cancelledLog, now)).to.equal(false);
    });

    it('regista rotas purge-queue no Portal Organização e no Backoffice Provider', () => {
      const mainRoutes = fs.readFileSync(path.resolve(__dirname, '../../src/routes/index.js'), 'utf8');
      const providerRoutes = fs.readFileSync(path.resolve(__dirname, '../../src/routes/providerRoutes.js'), 'utf8');

      expect(mainRoutes).to.include("'/settings/email/logs/purge-queue'");
      expect(providerRoutes).to.include("'/settings/email/logs/purge-queue'");
      expect(providerRoutes).to.include("'/tenants/:id/email-logs/purge-queue'");
    });
  });
});
