import { expect } from 'chai';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  getRaidSeverity,
  calculateRaidSummary,
  calculateProjectEvm,
  generateIcsCalendar,
  buildProjectCalendarEvents,
  calculateResourceWorkload
} from '../../src/modules/projects/projectGovernanceService.js';
import {
  assertClientProjectScope,
  sanitizeProjectForClient
} from '../../src/modules/projects/clientProjectController.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Wave 9 — Governança PMO (RAID, Budget/EVM, ICS, Workload & Portal Cliente)', () => {
  describe('RAID Log & Matriz Probabilidade × Impacto', () => {
    it('classifica severidade e preenche a matriz 5×5 apenas para itens ativos', () => {
      expect(getRaidSeverity(20)).to.equal('critical');
      expect(getRaidSeverity(12)).to.equal('high');
      expect(getRaidSeverity(6)).to.equal('medium');
      expect(getRaidSeverity(2)).to.equal('low');

      const summary = calculateRaidSummary([
        { type: 'risk', probability: 5, impact: 4, score: 20, status: 'open', clientVisible: true },
        { type: 'issue', probability: 3, impact: 4, score: 12, status: 'mitigating', clientVisible: false },
        { type: 'decision', probability: 2, impact: 2, score: 4, status: 'closed', clientVisible: true }
      ]);

      expect(summary.total).to.equal(3);
      expect(summary.openCount).to.equal(2);
      expect(summary.highExposureOpen).to.equal(2);
      expect(summary.clientVisibleCount).to.equal(2);
      expect(summary.byType.risk).to.equal(1);
      expect(summary.byType.issue).to.equal(1);
      expect(summary.byType.decision).to.equal(1);
      // Impacto 4 (index 3), Probabilidade 5 (index 4) => 1
      expect(summary.matrix[3][4]).to.equal(1);
      // Impacto 4 (index 3), Probabilidade 3 (index 2) => 1
      expect(summary.matrix[3][2]).to.equal(1);
      // Item fechado (2x2) não entra na matriz de ativos
      expect(summary.matrix[1][1]).to.equal(0);
    });
  });

  describe('Orçamento & Earned Value Management (EVM)', () => {
    it('calcula BAC, PV, EV, AC, SPI, CPI e EAC integrando horas de tarefas + tickets + despesas', () => {
      const evm = calculateProjectEvm({
        project: {
          budgetPlanned: 100000,
          budgetCurrency: 'AOA',
          hourlyRate: 1000,
          progress: 50,
          startDate: '2026-01-01',
          endDate: '2026-01-21'
        },
        tasks: [
          { estimatedHours: 30, actualHours: 20 },
          { estimatedHours: 20, actualHours: 10 }
        ],
        expenses: [
          { category: 'software', amount: 15000, status: 'paid' },
          { category: 'vendor', amount: 5000, status: 'committed' },
          { category: 'travel', amount: 9000, status: 'planned' }
        ],
        ticketTrackedHours: 10,
        now: new Date('2026-01-11T12:00:00Z') // exatamente 50% do prazo
      });

      // Total horas reais = 20 + 10 + 10 = 40h -> 40.000 AOA mão de obra
      // Despesas efetivas (paid + committed) = 20.000 AOA (planned não entra no AC)
      // AC = 60.000 AOA | EV = 50% de 100.000 = 50.000 AOA | PV = 50% = 50.000 AOA
      expect(evm.bac).to.equal(100000);
      expect(evm.ev).to.equal(50000);
      expect(evm.pv).to.be.closeTo(50000, 3000);
      expect(evm.ac).to.equal(60000);
      expect(evm.hours.totalActual).to.equal(40);
      expect(evm.costs.labor).to.equal(40000);
      expect(evm.costs.totalExpenses).to.equal(20000);
      expect(evm.costs.plannedExpenses).to.equal(9000);
      expect(evm.cpi).to.be.closeTo(0.83, 0.02);
      expect(evm.eac).to.be.closeTo(120000, 1000);
      expect(evm.health).to.equal('warning');
    });
  });

  describe('Calendário de Projetos & Exportação RFC 5545 (.ics)', () => {
    it('gera ficheiro .ics válido com escape correto e eventos ordenados', () => {
      const events = buildProjectCalendarEvents({
        project: { id: 'p1', code: 'PRJ-010', name: 'ERP; Fase 1, Core', startDate: '2026-06-01', endDate: '2026-06-30', status: 'in_progress' },
        phases: [{ id: 'ph1', name: 'Go-Live', startDate: '2026-06-20', endDate: '2026-06-30', status: 'pending' }],
        tasks: [{ id: 't1', title: 'Entrega Final', dueDate: '2026-06-25', isMilestone: true, status: 'todo' }],
        sprints: [{ id: 's1', name: 'Sprint 1', startDate: '2026-06-01', endDate: '2026-06-14', status: 'active' }],
        raidItems: [{ id: 'r1', type: 'risk', title: 'Risco Rede', dueDate: '2026-06-10', status: 'open' }]
      });

      expect(events).to.have.lengthOf(6);
      const ics = generateIcsCalendar({
        calendarName: 'PRJ-010 - ERP; Fase 1, Core',
        events,
        generatedAt: new Date('2026-06-01T10:00:00Z')
      });

      expect(ics).to.include('BEGIN:VCALENDAR');
      expect(ics).to.include('END:VCALENDAR');
      expect(ics).to.include('X-WR-CALNAME:PRJ-010 - ERP\\; Fase 1\\, Core');
      expect(ics).to.include('CATEGORIES:MARCO');
      expect(ics).to.include('DTSTART;VALUE=DATE:20260625');
      expect(ics).to.include('DTEND;VALUE=DATE:20260626');
    });
  });

  describe('Workload / Carga por Recurso', () => {
    it('deteta recursos sobrecarregados (>100%) e separa tarefas sem responsável', () => {
      const now = new Date('2026-05-04T10:00:00Z');
      const result = calculateResourceWorkload({
        weeklyCapacityHours: 40,
        now,
        tasks: [
          {
            id: '1',
            title: 'Migração BD',
            status: 'in_progress',
            assignedTo: 'u1',
            assignee: { id: 'u1', name: 'Ana Silva' },
            estimatedHours: 50,
            actualHours: 0,
            startDate: '2026-05-04',
            dueDate: '2026-05-08',
            projectCode: 'PRJ-001'
          },
          {
            id: '2',
            title: 'Documentação',
            status: 'todo',
            assignedTo: 'u2',
            assignee: { id: 'u2', name: 'Bruno Costa' },
            estimatedHours: 10,
            actualHours: 0,
            startDate: '2026-05-04',
            dueDate: '2026-05-08',
            projectCode: 'PRJ-001'
          },
          {
            id: '3',
            title: 'Sem dono',
            status: 'todo',
            assignedTo: null,
            estimatedHours: 8,
            actualHours: 0,
            dueDate: '2026-05-07'
          }
        ]
      });

      expect(result.summary.totalResources).to.equal(2);
      expect(result.summary.overloadedCount).to.equal(1);
      expect(result.summary.unassignedTasks).to.equal(1);
      expect(result.resources[0].name).to.equal('Ana Silva');
      expect(result.resources[0].status).to.equal('overloaded');
      expect(result.resources[0].utilizationPercent).to.equal(125);
      expect(result.resources[1].name).to.equal('Bruno Costa');
      expect(result.resources[1].status).to.equal('available');
    });
  });

  describe('Isolamento & Sanitização do Portal Cliente (Meus Projetos)', () => {
    it('rejeita utilizadores sem clientId ou organizationId', () => {
      expect(assertClientProjectScope(null)).to.equal(null);
      expect(assertClientProjectScope({ organizationId: 'org-1' })).to.equal(null);
      expect(assertClientProjectScope({ clientId: 'cli-1' })).to.equal(null);
      expect(assertClientProjectScope({ organizationId: 'org-1', clientId: 'cli-1' }))
        .to.deep.equal({ organizationId: 'org-1', clientId: 'cli-1' });
    });

    it('nunca expõe orçamento interno, custo/hora ou methodologyConfig ao cliente', () => {
      const sanitized = sanitizeProjectForClient({
        id: 'p1',
        code: 'PRJ-001',
        name: 'Implementação CRM',
        methodology: 'hybrid',
        status: 'in_progress',
        progress: 65,
        budgetPlanned: 500000,
        hourlyRate: 7500,
        methodologyConfig: { wipLimits: { in_progress: 3 } }
      });

      expect(sanitized.code).to.equal('PRJ-001');
      expect(sanitized.progress).to.equal(65);
      expect(sanitized).to.not.have.property('budgetPlanned');
      expect(sanitized).to.not.have.property('hourlyRate');
      expect(sanitized).to.not.have.property('methodologyConfig');
    });

    it('mantém rotas internas /projects bloqueadas para clientes e expõe /client/projects read-only', () => {
      const projectRoutesPath = path.resolve(__dirname, '../../src/modules/projects/projectRoutes.js');
      const mainRoutesPath = path.resolve(__dirname, '../../src/routes/index.js');
      const projectRoutesSrc = fs.readFileSync(projectRoutesPath, 'utf8');
      const mainRoutesSrc = fs.readFileSync(mainRoutesPath, 'utf8');

      expect(projectRoutesSrc).to.include("req.user?.userType === 'client'");
      expect(projectRoutesSrc).to.include("'/portfolio/workload'");
      expect(projectRoutesSrc).to.include("'/:id/raid'");
      expect(projectRoutesSrc).to.include("'/:id/budget'");
      expect(projectRoutesSrc).to.include("'/:id/calendar.ics'");

      expect(mainRoutesSrc).to.include("'/client/projects'");
      expect(mainRoutesSrc).to.include("'/client/projects/:id'");
      expect(mainRoutesSrc).to.include("'/client/projects/:id/calendar.ics'");
    });
  });
});
