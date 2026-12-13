import { expect } from 'chai';
import {
  extractDomainFromEmail,
  evaluateSpfRecord,
  evaluateDmarcRecord,
  summarizeDnsDiagnostics,
  checkEmailDnsHealth,
} from '../../src/services/emailDnsService.js';
import {
  DEFAULT_EMAIL_TEMPLATES,
  renderEmailTemplate,
  mergeTenantTemplates,
  buildStoredEmailTemplates,
} from '../../src/services/emailTemplateService.js';

describe('Fase 4 - Diagnóstico DNS & Templates Multi-Tenant', () => {
  describe('emailDnsService', () => {
    it('extrai domínio corretamente a partir de email, display name ou URL', () => {
      expect(extractDomainFromEmail('Suporte <suporte@TatuSolutions.COM>')).to.equal('tatusolutions.com');
      expect(extractDomainFromEmail('operacoes@empresa.ao')).to.equal('empresa.ao');
      expect(extractDomainFromEmail('https://empresa.ao/suporte')).to.equal('empresa.ao');
    });

    it('avalia registos SPF (ok, duplicado, +all permissivo e ausente)', () => {
      expect(evaluateSpfRecord([['v=spf1 include:_spf.resend.com ~all']]).status).to.equal('ok');
      expect(evaluateSpfRecord([['v=spf1 +all']]).status).to.equal('warning');
      expect(evaluateSpfRecord([['v=spf1 a'], ['v=spf1 mx']]).status).to.equal('warning');
      expect(evaluateSpfRecord([]).status).to.equal('missing');
    });

    it('avalia registos DMARC (reject/quarantine ok, none warning, missing)', () => {
      expect(evaluateDmarcRecord([['v=DMARC1; p=reject; rua=mailto:dmarc@x.ao']])).to.include({
        status: 'ok',
        policy: 'reject',
      });
      expect(evaluateDmarcRecord([['v=DMARC1; p=none']])).to.include({
        status: 'warning',
        policy: 'none',
      });
      expect(evaluateDmarcRecord([]).status).to.equal('missing');
    });

    it('calcula pontuação de saúde DNS e executa checkEmailDnsHealth com resolver simulado', async () => {
      const mockResolver = {
        resolveMx: async () => [{ priority: 10, exchange: 'mx1.empresa.ao' }],
        resolveTxt: async (host) => {
          if (host === 'empresa.ao') return [['v=spf1 include:_spf.resend.com ~all']];
          if (host === '_dmarc.empresa.ao') return [['v=DMARC1; p=quarantine']];
          if (host === 'resend._domainkey.empresa.ao') return [['v=DKIM1; k=rsa; p=MIGfMA0GCSqGSIb3DQEB']];
          throw new Error('ENOTFOUND');
        },
        resolveCname: async () => {
          throw new Error('ENOTFOUND');
        },
      };

      const diag = await checkEmailDnsHealth('suporte@empresa.ao', { resolver: mockResolver });
      expect(diag.domain).to.equal('empresa.ao');
      expect(diag.overallStatus).to.equal('healthy');
      expect(diag.score).to.equal(100);
      expect(diag.checks.dkim.selectorsFound[0].selector).to.equal('resend');

      const degraded = summarizeDnsDiagnostics({
        domain: 'incompleto.ao',
        mx: { status: 'ok' },
        spf: { status: 'missing' },
        dkim: { status: 'missing' },
        dmarc: { status: 'warning' },
      });
      expect(degraded.overallStatus).to.equal('critical');
      expect(degraded.score).to.equal(25);
    });
  });

  describe('emailTemplateService', () => {
    it('renderiza placeholders {{chave}} com segurança', () => {
      const out = renderEmailTemplate('[#{{ticketNumber}}] Olá {{name}} — {{missing}}', {
        ticketNumber: 'TKT-20261212-1234',
        name: 'Pedro',
      });
      expect(out).to.equal('[#TKT-20261212-1234] Olá Pedro — ');
    });

    it('mescla templates customizados do tenant com fallback para padrão e suporta reset', () => {
      const stored = buildStoredEmailTemplates(
        {},
        {
          auto_response: {
            subject: 'Recebido #{{ticketNumber}}',
            html: '<p>Custom {{organizationName}}</p>',
          },
        }
      );

      const merged = mergeTenantTemplates(stored);
      expect(merged.auto_response.isCustomized).to.equal(true);
      expect(merged.auto_response.subject).to.equal('Recebido #{{ticketNumber}}');
      expect(merged.ticket_reply.isCustomized).to.equal(false);
      expect(merged.ticket_reply.subject).to.equal(DEFAULT_EMAIL_TEMPLATES.ticket_reply.subject);

      const reset = buildStoredEmailTemplates(stored, {
        auto_response: { resetToDefault: true },
      });
      expect(mergeTenantTemplates(reset).auto_response.isCustomized).to.equal(false);
    });
  });
});
