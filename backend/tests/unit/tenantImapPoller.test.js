import { expect } from 'chai';
import { encryptSecret } from '../../src/utils/secretCrypto.js';
import {
  resolveImapConfigForOrg,
  testImapConnection,
  computeBackoffMs,
} from '../../src/services/tenantImapPollerService.js';

describe('Tenant IMAP Poller Service (Multi-Tenant IMAP + Teste de Conexão)', () => {
  describe('resolveImapConfigForOrg', () => {
    it('retorna null quando inbound está desativado ou em modo webhook exclusivo', () => {
      const disabledOrg = {
        settings: {
          email: {
            inboundEnabled: false,
            inboundMode: 'imap',
            imapHost: 'imap.titan.email',
            imapUser: 'suporte@org.ao',
            imapPassword: encryptSecret('segredo'),
          },
        },
      };
      expect(resolveImapConfigForOrg(disabledOrg)).to.equal(null);

      const webhookOnlyOrg = {
        settings: {
          email: {
            inboundEnabled: true,
            inboundMode: 'webhook',
            imapHost: 'imap.titan.email',
            imapUser: 'suporte@org.ao',
            imapPassword: encryptSecret('segredo'),
          },
        },
      };
      expect(resolveImapConfigForOrg(webhookOnlyOrg)).to.equal(null);
    });

    it('desencripta senha IMAP da BD e aceita modos imap e both', () => {
      const org = {
        settings: {
          email: {
            inboundEnabled: true,
            inboundMode: 'both',
            imapHost: 'imap.titan.email',
            imapPort: 993,
            imapTls: true,
            imapUser: 'suporte@empresa.ao',
            imapPassword: encryptSecret('MinhaSenhaIMAP!'),
          },
        },
      };

      const cfg = resolveImapConfigForOrg(org);
      expect(cfg).to.not.equal(null);
      expect(cfg.host).to.equal('imap.titan.email');
      expect(cfg.port).to.equal(993);
      expect(cfg.tls).to.equal(true);
      expect(cfg.user).to.equal('suporte@empresa.ao');
      expect(cfg.password).to.equal('MinhaSenhaIMAP!');
    });

    it('permite override do formulário mantendo senha guardada na BD quando requireEnabled=false', () => {
      const org = {
        settings: {
          email: {
            inboundEnabled: false,
            inboundMode: 'webhook',
            imapHost: 'imap.antigo.com',
            imapUser: 'old@org.ao',
            imapPassword: encryptSecret('SenhaGuardada123'),
          },
        },
      };

      const cfg = resolveImapConfigForOrg(
        org,
        { imapHost: 'imap.titan.email', imapUser: 'novo@org.ao', imapPassword: '' },
        { requireEnabled: false }
      );
      expect(cfg.host).to.equal('imap.titan.email');
      expect(cfg.user).to.equal('novo@org.ao');
      expect(cfg.password).to.equal('SenhaGuardada123');
    });
  });

  describe('testImapConnection', () => {
    it('retorna contagem de mensagens da INBOX e encerra conexão em sucesso', async () => {
      let ended = false;
      const mockClient = {
        connect: async () => ({
          openBox: async (name) => {
            expect(name).to.equal('INBOX');
            return { messages: { total: 42, new: 3 } };
          },
          end: async () => {
            ended = true;
          },
        }),
      };

      const res = await testImapConnection(
        { host: 'imap.titan.email', port: 993, tls: true, user: 'u@x.ao', password: 'p' },
        { imapClient: mockClient }
      );

      expect(res.success).to.equal(true);
      expect(res.totalMessages).to.equal(42);
      expect(res.newMessages).to.equal(3);
      expect(ended).to.equal(true);
    });

    it('retorna erro detalhado quando a ligação falha (ex: ETIMEDOUT)', async () => {
      const mockClient = {
        connect: async () => {
          const err = new Error('Timed out while connecting to server');
          err.code = 'ETIMEDOUT';
          throw err;
        },
      };

      const res = await testImapConnection(
        { host: 'imap.titan.email', port: 993, tls: true, user: 'u@x.ao', password: 'p' },
        { imapClient: mockClient }
      );

      expect(res.success).to.equal(false);
      expect(res.code).to.equal('ETIMEDOUT');
      expect(res.error).to.include('Timed out');
    });
  });

  describe('computeBackoffMs', () => {
    it('aplica backoff progressivo 1m -> 3m -> 5m', () => {
      expect(computeBackoffMs(0)).to.equal(0);
      expect(computeBackoffMs(1)).to.equal(60000);
      expect(computeBackoffMs(2)).to.equal(180000);
      expect(computeBackoffMs(5)).to.equal(300000);
    });
  });
});
