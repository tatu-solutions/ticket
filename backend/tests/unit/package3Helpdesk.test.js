import { expect } from 'chai';
import {
  signCsatToken,
  verifyCsatToken,
  computeCsatStats,
} from '../../src/services/csatService.js';
import { evaluateTicketInactivity } from '../../src/jobs/autoCloseInactiveTicketsJob.js';
import {
  sanitizeTriageRules,
  evaluateTriageRules,
} from '../../src/services/emailTriageService.js';

describe('Pacote 3 - CSAT 1-Clique, Auto-Fecho por Inatividade & Regras de Triagem', () => {
  describe('csatService (HMAC Token & Estatísticas)', () => {
    it('gera e valida token HMAC CSAT rejeitando tokens adulterados', () => {
      const token = signCsatToken('ticket-123', 'org-abc');
      expect(token).to.be.a('string').with.lengthOf(32);
      expect(verifyCsatToken('ticket-123', 'org-abc', token)).to.equal(true);
      expect(verifyCsatToken('ticket-123', 'org-other', token)).to.equal(false);
      expect(verifyCsatToken('ticket-123', 'org-abc', '0'.repeat(32))).to.equal(false);
    });

    it('calcula nota média, índice positivo (4-5★) e taxa de resposta corretamente', () => {
      const stats = computeCsatStats([
        { id: '1', ticketNumber: 'TKT-1', subject: 'A', metadata: { csat: { sentAt: '2026-12-10', rating: 5, comment: 'Ótimo!' } } },
        { id: '2', ticketNumber: 'TKT-2', subject: 'B', metadata: { csat: { sentAt: '2026-12-11', rating: 4 } } },
        { id: '3', ticketNumber: 'TKT-3', subject: 'C', metadata: { csat: { sentAt: '2026-12-12', rating: 2 } } },
        { id: '4', ticketNumber: 'TKT-4', subject: 'D', metadata: { csat: { sentAt: '2026-12-12' } } },
      ]);

      expect(stats.totalSent).to.equal(4);
      expect(stats.totalRated).to.equal(3);
      expect(stats.averageRating).to.equal(3.67);
      expect(stats.satisfactionScore).to.equal(67);
      expect(stats.responseRate).to.equal(75);
      expect(stats.distribution[5]).to.equal(1);
      expect(stats.distribution[4]).to.equal(1);
      expect(stats.distribution[2]).to.equal(1);
    });
  });

  describe('autoCloseInactiveTicketsJob', () => {
    it('dispara lembrete após 3 dias, fecha após 7 dias e ignora outros estados', () => {
      const now = Date.now();
      const day = 24 * 60 * 60 * 1000;
      const cfg = { autoCloseEnabled: true, inactivityReminderDays: 3, autoCloseDays: 7 };

      expect(
        evaluateTicketInactivity({ status: 'em_progresso', updatedAt: new Date(now - 10 * day) }, cfg, now)
      ).to.equal('none');

      expect(
        evaluateTicketInactivity({ status: 'aguardando_cliente', updatedAt: new Date(now - 2 * day), metadata: {} }, cfg, now)
      ).to.equal('none');

      expect(
        evaluateTicketInactivity({ status: 'aguardando_cliente', updatedAt: new Date(now - 4 * day), metadata: {} }, cfg, now)
      ).to.equal('remind');

      // Já enviou lembrete e ainda não atingiu 7 dias
      expect(
        evaluateTicketInactivity(
          { status: 'aguardando_cliente', updatedAt: new Date(now - 4 * day), metadata: { inactivityReminderSentAt: new Date(now - day).toISOString() } },
          cfg,
          now
        )
      ).to.equal('none');

      expect(
        evaluateTicketInactivity({ status: 'aguardando_cliente', updatedAt: new Date(now - 8 * day), metadata: {} }, cfg, now)
      ).to.equal('close');
    });
  });

  describe('emailTriageService', () => {
    it('sanitiza regras e aplica a primeira regra correspondente por assunto ou domínio', () => {
      const rules = sanitizeTriageRules([
        {
          name: 'Financeiro Faturas',
          subjectContains: 'fatura, cobrança',
          priority: 'alta',
          departmentId: 'dept-fin',
          tags: 'financeiro, vip',
        },
        {
          name: 'Cliente Banco X',
          senderDomain: 'bancox.ao',
          priority: 'urgente',
          directionId: 'dir-vip',
        },
      ]);

      const match1 = evaluateTriageRules(rules, {
        from: 'joao@cliente.ao',
        subject: 'Dúvida sobre Fatura #2026',
        body: 'Olá',
      });
      expect(match1.matchedRuleName).to.equal('Financeiro Faturas');
      expect(match1.actions.priority).to.equal('alta');
      expect(match1.actions.departmentId).to.equal('dept-fin');
      expect(match1.actions.tags).to.deep.equal(['financeiro', 'vip']);

      const match2 = evaluateTriageRules(rules, {
        from: 'admin@sub.bancox.ao',
        subject: 'Sistema lento',
        body: 'Ajuda',
      });
      expect(match2.matchedRuleName).to.equal('Cliente Banco X');
      expect(match2.actions.priority).to.equal('urgente');
      expect(match2.actions.directionId).to.equal('dir-vip');

      expect(
        evaluateTriageRules(rules, { from: 'x@outro.ao', subject: 'Dúvida geral', body: 'Olá' })
      ).to.equal(null);
    });
  });
});
