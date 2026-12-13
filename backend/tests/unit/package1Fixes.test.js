import { expect } from 'chai';
import { escapeHtml, formatSafeHtmlText } from '../../src/utils/emailInboundUtils.js';
import { parseSafeRateLimitWindowMs } from '../../src/app.js';
import { resolvePortalBaseUrl } from '../../src/modules/notifications/notificationService.js';

describe('Pacote 1 - Correções Críticas de Email Multi-Tenant, XSS, Rate Limit & URLs', () => {
  describe('escapeHtml & formatSafeHtmlText', () => {
    it('escapa tags HTML perigosas evitando XSS e quebra de layout nos emails', () => {
      const unsafe = '<script>alert("xss")</script> & <b>teste</b> \'aspas\'';
      expect(escapeHtml(unsafe)).to.equal(
        '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &lt;b&gt;teste&lt;/b&gt; &#39;aspas&#39;'
      );
    });

    it('escapa HTML e converte quebras de linha em <br/>', () => {
      expect(formatSafeHtmlText('Linha 1 <tag>\nLinha 2\r\nLinha 3')).to.equal(
        'Linha 1 &lt;tag&gt;<br/>Linha 2<br/>Linha 3'
      );
    });
  });

  describe('parseSafeRateLimitWindowMs', () => {
    it('evita TimeoutOverflowWarning (32-bit int) quando RATE_LIMIT_WINDOW_MS tem valor gigante como 1e+21', () => {
      const max24h = 24 * 60 * 60 * 1000;
      expect(parseSafeRateLimitWindowMs('1e+21')).to.equal(max24h);
      expect(parseSafeRateLimitWindowMs('999999999999999999999')).to.equal(max24h);
      expect(parseSafeRateLimitWindowMs(Infinity)).to.equal(15 * 60 * 1000);
    });

    it('aplica mínimo de 60s, default de 15m e preserva valores válidos', () => {
      expect(parseSafeRateLimitWindowMs(undefined)).to.equal(15 * 60 * 1000);
      expect(parseSafeRateLimitWindowMs('abc')).to.equal(15 * 60 * 1000);
      expect(parseSafeRateLimitWindowMs('1000')).to.equal(60 * 1000);
      expect(parseSafeRateLimitWindowMs('900000')).to.equal(900000);
    });
  });

  describe('resolvePortalBaseUrl', () => {
    it('direciona utilizadores da organização, clientes e provider para o portal correto', () => {
      const env = {
        ORGANIZATION_PORTAL_URL: 'https://tdesk-organizacao.tatusolutions.com/',
        CLIENT_PORTAL_URL: 'https://tdesk-cliente.tatusolutions.com/',
        BACKOFFICE_PORTAL_URL: 'https://tdesk-backoffice.tatusolutions.com/',
      };

      expect(resolvePortalBaseUrl('organization', env)).to.equal('https://tdesk-organizacao.tatusolutions.com');
      expect(resolvePortalBaseUrl('client', env)).to.equal('https://tdesk-cliente.tatusolutions.com');
      expect(resolvePortalBaseUrl('provider', env)).to.equal('https://tdesk-backoffice.tatusolutions.com');
    });
  });
});
