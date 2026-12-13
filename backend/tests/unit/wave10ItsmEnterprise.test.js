import { expect } from 'chai';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  computeNextProblemNumber,
  scoreKnowledgeSuggestions,
  normalizeBusinessHoursConfig,
  computeNextScheduledRun,
  renderScheduledReportHtml
} from '../../src/modules/itsm/itsmEnterpriseService.js';
import { buildCollisionSnapshot } from '../../src/socket/index.js';
import slaMonitor from '../../src/jobs/slaMonitor.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Wave 10 — ITSM Enterprise (Bulk, Colisão, Deflexão KB, Expediente, Problemas ITIL & Relatórios Agendados)', () => {
  describe('Deflexão Inteligente de Base de Conhecimento', () => {
    it('pontua artigos publicados priorizando correspondências no título e filtrando stopwords', () => {
      const articles = [
        { id: '1', title: 'Como configurar VPN corporativa', content: 'Passos para ligar a VPN no Windows', viewCount: 20, helpfulCount: 5 },
        { id: '2', title: 'Alterar senha de email', content: 'Aceda ao portal e redefina a senha', viewCount: 50, helpfulCount: 10 },
        { id: '3', title: 'Erros comuns de rede', content: 'Se a VPN corporativa falhar reinicie o cliente', viewCount: 5, helpfulCount: 1 }
      ];

      const suggestions = scoreKnowledgeSuggestions('Problema com VPN corporativa', articles, 4);
      expect(suggestions).to.have.lengthOf(2);
      expect(suggestions[0].id).to.equal('1');
      expect(suggestions[0].score).to.be.greaterThan(suggestions[1].score);
      expect(scoreKnowledgeSuggestions('oi', articles)).to.deep.equal([]);
    });
  });

  describe('Horário Comercial & Feriados no SLA Monitor', () => {
    it('normaliza horário comercial e feriados e pausa contagem de SLA nos feriados configurados', () => {
      const normalized = normalizeBusinessHoursConfig({
        start: 8,
        end: 17,
        timezone: 'Africa/Luanda',
        workDays: [1, 2, 3, 4, 5],
        holidays: [{ date: '2026-11-11', name: 'Independência' }]
      });

      expect(normalized.start).to.equal(8);
      expect(normalized.end).to.equal(17);
      expect(normalized.holidays).to.deep.equal([{ date: '2026-11-11', name: 'Independência' }]);

      // 2026-11-11 (quarta-feira) é feriado -> 0 horas úteis contadas!
      const start = new Date('2026-11-11T08:00:00');
      const end = new Date('2026-11-11T17:00:00');
      const hoursOnHoliday = slaMonitor.calculateBusinessHours(start, end, normalized);
      expect(hoursOnHoliday).to.equal(0);

      // 2026-11-12 (quinta-feira normal) -> 9 horas úteis contadas!
      const normalStart = new Date('2026-11-12T08:00:00');
      const normalEnd = new Date('2026-11-12T17:00:00');
      const hoursNormal = slaMonitor.calculateBusinessHours(normalStart, normalEnd, normalized);
      expect(hoursNormal).to.equal(9);
    });
  });

  describe('Gestão de Problemas ITIL v4', () => {
    it('gera código numérico sequencial PRB-XXX sem colisões após PRB-999', () => {
      expect(computeNextProblemNumber([])).to.equal('PRB-001');
      expect(computeNextProblemNumber(['PRB-001', 'PRB-009', 'PRB-010'])).to.equal('PRB-011');
      expect(computeNextProblemNumber(['PRB-999', 'PRB-1000'])).to.equal('PRB-1001');
    });
  });

  describe('Relatórios Agendados por Email', () => {
    it('calcula nextRunAt para frequências daily, weekly e monthly e escapa HTML', () => {
      const ref = new Date('2026-06-10T10:00:00Z'); // Quarta-feira (day 3)

      const nextDaily = computeNextScheduledRun({ frequency: 'daily', sendHour: 8 }, ref);
      expect(nextDaily.toISOString()).to.equal('2026-06-11T08:00:00.000Z');

      const nextWeekly = computeNextScheduledRun({ frequency: 'weekly', dayOfWeek: 5, sendHour: 9 }, ref);
      expect(nextWeekly.toISOString()).to.equal('2026-06-12T09:00:00.000Z');

      const nextMonthly = computeNextScheduledRun({ frequency: 'monthly', dayOfMonth: 1, sendHour: 8 }, ref);
      expect(nextMonthly.toISOString()).to.equal('2026-07-01T08:00:00.000Z');

      const html = renderScheduledReportHtml({
        organizationName: 'Acme <Corp>',
        reportName: 'Resumo <script>alert(1)</script>',
        reportType: 'tickets_summary',
        stats: { 'Total Tickets': 42 }
      });
      expect(html).to.not.include('<script>');
      expect(html).to.include('&lt;script&gt;');
      expect(html).to.include('42');
    });
  });

  describe('Deteção de Colisão de Agentes (Socket.IO)', () => {
    it('desduplica múltiplos sockets do mesmo agente e preserva estado isTyping', () => {
      const viewersMap = new Map([
        ['sock-1', { userId: 'agent-1', userName: 'Maria', isTyping: false }],
        ['sock-2', { userId: 'agent-1', userName: 'Maria', isTyping: true }],
        ['sock-3', { userId: 'agent-2', userName: 'João', isTyping: false }]
      ]);

      const snapshot = buildCollisionSnapshot(viewersMap);
      expect(snapshot).to.have.lengthOf(2);
      const maria = snapshot.find((v) => v.userId === 'agent-1');
      expect(maria.isTyping).to.equal(true);

      const othersForMaria = buildCollisionSnapshot(viewersMap, 'agent-1');
      expect(othersForMaria).to.have.lengthOf(1);
      expect(othersForMaria[0].userName).to.equal('João');
    });
  });

  describe('Registo de Rotas ITSM Enterprise', () => {
    it('regista endpoints bulk, my-active timer, knowledge suggest, business-hours, problems e scheduled-reports', () => {
      const routesSrc = fs.readFileSync(path.resolve(__dirname, '../../src/routes/index.js'), 'utf8');
      expect(routesSrc).to.include("'/tickets/bulk'");
      expect(routesSrc).to.include("'/timers/my-active'");
      expect(routesSrc).to.include("'/knowledge/suggest'");
      expect(routesSrc).to.include("'/settings/business-hours'");
      expect(routesSrc).to.include("'/itsm/problems'");
      expect(routesSrc).to.include("'/itsm/scheduled-reports'");
      expect(routesSrc).to.include("'/itsm/scheduled-reports/:id/run-now'");
    });
  });
});
