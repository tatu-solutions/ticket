import { expect } from 'chai';
import {
  buildStoredEmailConfig,
  sanitizeEmailConfigForClient,
  resolveOutboundEmailConfig,
  invalidateEmailConfigCache,
} from '../../src/services/tenantEmailService.js';
import { encryptSecret } from '../../src/utils/secretCrypto.js';

describe('Tenant Email Service (Multi-Tenant Cascade & Security)', () => {
  afterEach(() => {
    invalidateEmailConfigCache();
  });

  it('encripta segredos ao gravar e nunca expõe senhas/API keys em texto claro ao cliente', () => {
    const stored = buildStoredEmailConfig(
      {},
      {
        usePlatformDefault: false,
        outboundProvider: 'resend',
        apiKey: 're_test_1234567890abcd',
        smtpPassword: 'my-smtp-password',
        imapPassword: 'my-imap-password',
        fromName: 'Empresa Alpha',
        fromEmail: 'suporte@alpha.co.ao',
      }
    );

    expect(stored.apiKey.startsWith('enc:v1:')).to.equal(true);
    expect(stored.smtpPassword.startsWith('enc:v1:')).to.equal(true);
    expect(stored.imapPassword.startsWith('enc:v1:')).to.equal(true);

    const sanitized = sanitizeEmailConfigForClient(stored, { organizationSlug: 'alpha' });
    expect(sanitized.apiKey).to.equal(undefined);
    expect(sanitized.smtpPassword).to.equal(undefined);
    expect(sanitized.imapPassword).to.equal(undefined);
    expect(sanitized.hasApiKey).to.equal(true);
    expect(sanitized.maskedApiKey).to.equal('re_••••••abcd');
    expect(sanitized.hasSmtpPassword).to.equal(true);
    expect(sanitized.webhookUrl).to.include('/api/webhooks/email/inbound/alpha/');
    expect(sanitized.isConfigured).to.equal(true);
  });

  it('preserva segredos existentes quando o update chega com campos de senha vazios', () => {
    const first = buildStoredEmailConfig({}, { outboundProvider: 'resend', apiKey: 're_keep_9999xxxx' });
    const second = buildStoredEmailConfig(first, { fromName: 'Novo Nome', apiKey: '' });

    expect(second.apiKey).to.equal(first.apiKey);
    expect(second.fromName).to.equal('Novo Nome');
  });

  it('respeita a cascata Tenant próprio -> Backoffice Provider -> .env', async () => {
    const providerRecord = {
      id: 'provider-id',
      name: 'Backoffice Provider',
      email: 'noreply@provider.com',
      emailConfig: {
        usePlatformDefault: false,
        isActive: true,
        outboundProvider: 'brevo',
        apiKey: encryptSecret('xkeysib-provider-key'),
        fromName: 'T-Desk Provider',
        fromEmail: 'noreply@provider.com',
      },
    };

    const tenantWithOwnEmail = {
      id: 'tenant-1',
      name: 'Empresa Alpha',
      email: 'suporte@alpha.com',
      emailConfig: {
        usePlatformDefault: false,
        isActive: true,
        outboundProvider: 'resend',
        apiKey: encryptSecret('re_alpha_secret'),
        fromName: 'Suporte Alpha',
        fromEmail: 'suporte@alpha.com',
      },
    };

    const tenantUsingDefault = {
      id: 'tenant-2',
      name: 'Empresa Beta',
      email: 'suporte@beta.com',
      emailConfig: {
        usePlatformDefault: true,
        isActive: true,
      },
    };

    const mockLoader = async (orgId, isProvider) => {
      if (isProvider) return providerRecord;
      if (orgId === 'tenant-1') return tenantWithOwnEmail;
      if (orgId === 'tenant-2') return tenantUsingDefault;
      return null;
    };

    // 1. Tenant com email próprio usa sua config
    const cfg1 = await resolveOutboundEmailConfig({ organizationId: 'tenant-1', loadOrgFn: mockLoader, env: {} });
    expect(cfg1.source).to.equal('tenant');
    expect(cfg1.outboundProvider).to.equal('resend');
    expect(cfg1.apiKey).to.equal('re_alpha_secret');
    expect(cfg1.fromEmail).to.equal('suporte@alpha.com');

    // 2. Tenant com usePlatformDefault=true cai para o Backoffice Provider
    const cfg2 = await resolveOutboundEmailConfig({ organizationId: 'tenant-2', loadOrgFn: mockLoader, env: {} });
    expect(cfg2.source).to.equal('provider');
    expect(cfg2.outboundProvider).to.equal('brevo');
    expect(cfg2.apiKey).to.equal('xkeysib-provider-key');

    // 3. Sem Provider configurado na BD cai para .env
    const cfg3 = await resolveOutboundEmailConfig({
      organizationId: 'tenant-2',
      loadOrgFn: async () => null,
      env: { RESEND_API_KEY: 're_env_fallback', SMTP_FROM: 'env@tdesk.com' },
    });
    expect(cfg3.source).to.equal('env');
    expect(cfg3.outboundProvider).to.equal('resend');
    expect(cfg3.apiKey).to.equal('re_env_fallback');
  });
});
