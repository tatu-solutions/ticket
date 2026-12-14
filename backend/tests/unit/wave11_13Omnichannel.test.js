import { expect } from 'chai';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  isSafeOutboundWebhookUrl,
  signWebhookBody,
  formatSlackPayload,
  formatTeamsPayload,
  formatWhatsappPayload,
  buildStoredChannel,
  sanitizeChannelForClient
} from '../../src/modules/itsm/omnichannelService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Waves 11 & 13 — Omnichannel (Slack, Teams, WhatsApp, HMAC Webhooks)', () => {
  describe('Segurança Anti-SSRF e Encriptação de Credenciais', () => {
    it('bloqueia URLs internas/privadas (localhost, 127.0.0.1, 169.254, RFC1918) e protocolos inválidos', () => {
      expect(isSafeOutboundWebhookUrl('https://hooks.slack.com/services/T00/B00/XXX')).to.equal(true);
      expect(isSafeOutboundWebhookUrl('http://localhost:4003/api')).to.equal(false);
      expect(isSafeOutboundWebhookUrl('http://127.0.0.1:6379')).to.equal(false);
      expect(isSafeOutboundWebhookUrl('http://169.254.169.254/latest/meta-data')).to.equal(false);
      expect(isSafeOutboundWebhookUrl('http://192.168.1.10/hook')).to.equal(false);
      expect(isSafeOutboundWebhookUrl('file:///etc/passwd')).to.equal(false);
    });

    it('encripta webhookUrl, apiToken e signingSecret no armazenamento e nunca expõe texto claro ao cliente', () => {
      const stored = buildStoredChannel({}, {
        name: 'NOC Slack',
        type: 'slack',
        webhookUrl: 'https://hooks.slack.com/services/T123/B456/SECRETTOKEN',
        apiToken: 'xoxb-super-secret-token',
        signingSecret: 'whsec-my-hmac-key',
        events: ['ticket.created', 'sla.violated', 'evento.invalido']
      });

      expect(stored.webhookUrl).to.not.include('SECRETTOKEN');
      expect(stored.apiToken).to.not.include('xoxb-super-secret');
      expect(stored.signingSecret).to.not.include('whsec-my-hmac');
      expect(stored.events).to.deep.equal(['ticket.created', 'sla.violated']);

      const sanitized = sanitizeChannelForClient(stored);
      expect(sanitized.hasWebhookUrl).to.equal(true);
      expect(sanitized.hasApiToken).to.equal(true);
      expect(sanitized.hasSigningSecret).to.equal(true);
      expect(sanitized.maskedWebhookUrl).to.not.include('SECRETTOKEN');
      expect(sanitized).to.not.have.property('webhookUrl');
      expect(sanitized).to.not.have.property('apiToken');
      expect(sanitized).to.not.have.property('signingSecret');
    });
  });

  describe('Formatadores Slack, Teams, WhatsApp & Assinatura HMAC', () => {
    it('formata payloads específicos para Slack Block Kit, Teams MessageCard e WhatsApp Business', () => {
      const slack = formatSlackPayload('sla.violated', { ticketNumber: 'TKT-001', Prioridade: 'urgente' });
      expect(slack.text).to.include('TKT-001');
      expect(slack.blocks).to.be.an('array').with.lengthOf(3);

      const teams = formatTeamsPayload('sla.violated', { ticketNumber: 'TKT-001' });
      expect(teams['@type']).to.equal('MessageCard');
      expect(teams.themeColor).to.equal('DC2626');

      const wa = formatWhatsappPayload('ticket.created', { ticketNumber: 'TKT-002' }, { whatsappRecipient: '244923000000' });
      expect(wa.messaging_product).to.equal('whatsapp');
      expect(wa.to).to.equal('244923000000');
      expect(wa.text.body).to.include('TKT-002');
    });

    it('gera assinatura HMAC-SHA256 determinística no formato sha256=<hex>', () => {
      const sig = signWebhookBody('{"event":"ticket.created"}', 'segredo-123');
      expect(sig).to.match(/^sha256=[a-f0-9]{64}$/);
      expect(signWebhookBody('{"a":1}', '')).to.equal(null);
    });

    it('regista rotas /settings/omnichannel em routes/index.js', () => {
      const routesSrc = fs.readFileSync(path.resolve(__dirname, '../../src/routes/index.js'), 'utf8');
      expect(routesSrc).to.include("'/settings/omnichannel'");
      expect(routesSrc).to.include("'/settings/omnichannel/:channelId'");
      expect(routesSrc).to.include("'/settings/omnichannel/:channelId/test'");
    });
  });
});
