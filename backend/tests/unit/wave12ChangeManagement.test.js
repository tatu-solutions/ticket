import { expect } from 'chai';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  computeNextChangeNumber,
  calculateChangeRiskAssessment,
  validateChangeGovernance,
  detectMaintenanceWindowConflicts,
  evaluateCabConsensus,
  generateChangesIcs
} from '../../src/modules/itsm/changeService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Wave 12 — Gestão de Mudanças / RFC (ITIL v4, CAB, Rollback & FSC)', () => {
  describe('Gerador numérico CHG-XXX', () => {
    it('gera código sequencial numérico evitando colisão após CHG-999', () => {
      expect(computeNextChangeNumber([])).to.equal('CHG-001');
      expect(computeNextChangeNumber(['CHG-001', 'CHG-009', 'CHG-010'])).to.equal('CHG-011');
      expect(computeNextChangeNumber(['CHG-999', 'CHG-1000'])).to.equal('CHG-1001');
    });
  });

  describe('Avaliação de Risco ITIL v4', () => {
    it('classifica mudança padrão com rollback testado como risco baixo e emergência enterprise com downtime como crítico', () => {
      const lowRisk = calculateChangeRiskAssessment({
        changeType: 'standard',
        impact: 'low',
        priority: 'low',
        hasDowntime: false,
        rollbackTested: true,
        rollbackPlan: 'Reverter pacote via snapshot'
      });
      expect(lowRisk.riskLevel).to.equal('low');
      expect(lowRisk.riskScore).to.be.below(30);

      const criticalRisk = calculateChangeRiskAssessment({
        changeType: 'emergency',
        impact: 'enterprise',
        priority: 'critical',
        hasDowntime: true,
        expectedDowntimeMinutes: 120,
        rollbackTested: false,
        rollbackPlan: ''
      });
      expect(criticalRisk.riskLevel).to.equal('critical');
      expect(criticalRisk.riskScore).to.be.at.least(75);
    });
  });

  describe('Guardas de Governança ITIL v4 (Rollback & Janela)', () => {
    it('bloqueia submissão de mudança normal sem plano de implementação e rollback', () => {
      const res = validateChangeGovernance({ changeType: 'normal', implementationPlan: '', rollbackPlan: '' }, 'cab_review');
      expect(res.valid).to.equal(false);
      expect(res.errors).to.have.lengthOf(2);
    });

    it('permite mudança padrão sem rollback obrigatório mas exige janela válida para agendar', () => {
      const okSubmit = validateChangeGovernance({ changeType: 'standard', implementationPlan: 'Passo 1' }, 'submitted');
      expect(okSubmit.valid).to.equal(true);

      const invalidWindow = validateChangeGovernance({
        changeType: 'standard',
        implementationPlan: 'Passo 1',
        plannedStartAt: '2026-07-10T22:00:00Z',
        plannedEndAt: '2026-07-10T20:00:00Z'
      }, 'scheduled');
      expect(invalidWindow.valid).to.equal(false);
    });
  });

  describe('Deteção de Conflitos de Janela de Manutenção', () => {
    it('deteta sobreposição apenas contra mudanças ativas/agendadas de outro ID', () => {
      const candidate = {
        id: 'chg-new',
        plannedStartAt: '2026-08-01T22:00:00Z',
        plannedEndAt: '2026-08-02T01:00:00Z'
      };
      const existing = [
        { id: 'chg-1', changeNumber: 'CHG-001', title: 'Upgrade Firewall', status: 'scheduled', plannedStartAt: '2026-08-01T23:00:00Z', plannedEndAt: '2026-08-02T02:00:00Z' },
        { id: 'chg-2', changeNumber: 'CHG-002', title: 'Cancelada', status: 'cancelled', plannedStartAt: '2026-08-01T22:30:00Z', plannedEndAt: '2026-08-02T00:30:00Z' },
        { id: 'chg-3', changeNumber: 'CHG-003', title: 'Sem sobreposição', status: 'scheduled', plannedStartAt: '2026-08-03T22:00:00Z', plannedEndAt: '2026-08-03T23:00:00Z' }
      ];

      const conflicts = detectMaintenanceWindowConflicts(candidate, existing);
      expect(conflicts).to.have.lengthOf(1);
      expect(conflicts[0].changeNumber).to.equal('CHG-001');
    });
  });

  describe('Consenso do Comité CAB', () => {
    it('aprova ao atingir quórum, rejeita imediatamente em caso de voto contrário e mantém pendente abaixo do quórum', () => {
      expect(evaluateCabConsensus([{ decision: 'approved' }], 2).consensus).to.equal('pending');
      expect(evaluateCabConsensus([{ decision: 'approved' }, { decision: 'approved' }], 2).consensus).to.equal('approved');
      expect(evaluateCabConsensus([{ decision: 'approved' }, { decision: 'rejected' }], 1).consensus).to.equal('rejected');
    });
  });

  describe('Exportação FSC (.ics) e Registo de Rotas', () => {
    it('gera ficheiro .ics RFC 5545 válido e regista endpoints /itsm/changes* em routes/index.js', () => {
      const ics = generateChangesIcs([
        {
          id: 'c1',
          changeNumber: 'CHG-001',
          title: 'Migração Core, Fase 1',
          changeType: 'normal',
          riskLevel: 'high',
          riskScore: 68,
          hasDowntime: true,
          expectedDowntimeMinutes: 30,
          plannedStartAt: '2026-08-15T22:00:00Z',
          plannedEndAt: '2026-08-15T23:30:00Z'
        }
      ], 'Tatu Solutions');

      expect(ics).to.include('BEGIN:VCALENDAR');
      expect(ics).to.include('SUMMARY:[CHG-001] Migração Core\\, Fase 1');
      expect(ics).to.include('DTSTART:20260815T220000Z');
      expect(ics).to.include('DTEND:20260815T233000Z');

      const routesSrc = fs.readFileSync(path.resolve(__dirname, '../../src/routes/index.js'), 'utf8');
      expect(routesSrc).to.include("'/itsm/changes'");
      expect(routesSrc).to.include("'/itsm/changes/fsc.ics'");
      expect(routesSrc).to.include("'/itsm/changes/:id/transition'");
      expect(routesSrc).to.include("'/itsm/changes/:id/cab/vote'");
    });
  });
});
