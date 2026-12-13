import { expect } from 'chai';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { verifyWebhookSignature } from '../../src/modules/payments/webhookController.js';
import { sanitizeAuditPayload } from '../../src/middleware/audit.js';
import { isAllowedUploadFile } from '../../src/config/multer.js';
import { resolveSafeDownloadPath } from '../../src/modules/downloads/downloadController.js';
import { syncPasswordAcrossContexts } from '../../src/utils/passwordSync.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Security Wave 1 (P0 Hardening)', () => {
  describe('PM2 ecosystem.config.cjs JWT_SECRET safety', () => {
    it('must not hardcode JWT_SECRET or unsupported env_file', () => {
      const configPath = path.resolve(__dirname, '../../ecosystem.config.cjs');
      const content = fs.readFileSync(configPath, 'utf8');
      expect(content).to.not.include('your-super-secret-jwt-key');
      expect(content).to.not.include('JWT_SECRET');
      expect(content).to.not.include('env_file');
    });
  });

  describe('TPagamento Webhook HMAC Signature Verification', () => {
    const secret = 'test-webhook-secret-2026';
    const payload = { event: 'payment.completed', data: { id: 'pay_1', amount: 25000 } };

    it('rejects missing signature or missing secret', () => {
      expect(verifyWebhookSignature(payload, undefined, secret)).to.equal(false);
      expect(verifyWebhookSignature(payload, '', secret)).to.equal(false);
      expect(verifyWebhookSignature(payload, 'abc', '')).to.equal(false);
      expect(verifyWebhookSignature(payload, 'abc', undefined)).to.equal(false);
    });

    it('rejects forged or truncated signature', () => {
      expect(verifyWebhookSignature(payload, '0000', secret)).to.equal(false);
      const fake = 'a'.repeat(64);
      expect(verifyWebhookSignature(payload, fake, secret)).to.equal(false);
    });

    it('accepts valid HMAC-SHA256 signature', () => {
      const validSig = crypto
        .createHmac('sha256', secret)
        .update(JSON.stringify(payload))
        .digest('hex');
      expect(verifyWebhookSignature(payload, validSig, secret)).to.equal(true);
    });
  });

  describe('Audit Log Sensitive Payload Redaction', () => {
    it('redacts passwords, tokens, SMTP/IMAP secrets and API keys recursively', () => {
      const raw = {
        name: 'Org Demo',
        password: 'plain-password',
        newPassword: 'new-password',
        emailConfig: {
          smtpHost: 'smtp.example.com',
          smtpPassword: 'smtp-secret-value',
          imapPassword: 'imap-secret-value',
          apiKey: 're_123456789',
          webhookSecret: 'whsec_123'
        },
        nested: [{ accessToken: 'jwt.token.here', safeField: 'ok' }]
      };

      const sanitized = sanitizeAuditPayload(raw);
      expect(sanitized.name).to.equal('Org Demo');
      expect(sanitized.password).to.equal('[REDACTED]');
      expect(sanitized.newPassword).to.equal('[REDACTED]');
      expect(sanitized.emailConfig.smtpHost).to.equal('smtp.example.com');
      expect(sanitized.emailConfig.smtpPassword).to.equal('[REDACTED]');
      expect(sanitized.emailConfig.imapPassword).to.equal('[REDACTED]');
      expect(sanitized.emailConfig.apiKey).to.equal('[REDACTED]');
      expect(sanitized.emailConfig.webhookSecret).to.equal('[REDACTED]');
      expect(sanitized.nested[0].accessToken).to.equal('[REDACTED]');
      expect(sanitized.nested[0].safeField).to.equal('ok');
    });
  });

  describe('Multer Upload Extension & MIME Allowlist', () => {
    it('allows legitimate documents and images', () => {
      expect(isAllowedUploadFile('fatura.pdf', 'application/pdf')).to.equal(true);
      expect(isAllowedUploadFile('captura.png', 'image/png')).to.equal(true);
      expect(isAllowedUploadFile('relatorio.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')).to.equal(true);
    });

    it('blocks XSS/executable extensions even with spoofed MIME types', () => {
      expect(isAllowedUploadFile('evil.html', 'image/png')).to.equal(false);
      expect(isAllowedUploadFile('xss.svg', 'image/png')).to.equal(false);
      expect(isAllowedUploadFile('payload.js', 'text/plain')).to.equal(false);
      expect(isAllowedUploadFile('shell.php', 'application/pdf')).to.equal(false);
      expect(isAllowedUploadFile('noext', 'image/png')).to.equal(false);
    });
  });

  describe('Downloads Path Traversal Guard', () => {
    const baseDir = path.resolve('/var/www/tdesk/backend/downloads');

    it('allows normal filenames inside base directory', () => {
      const resolved = resolveSafeDownloadPath(baseDir, 'tdesk-agent-setup.exe');
      expect(resolved).to.equal(path.resolve(baseDir, 'tdesk-agent-setup.exe'));
    });

    it('blocks relative traversal, subdirectories and null bytes', () => {
      expect(resolveSafeDownloadPath(baseDir, '../.env')).to.equal(null);
      expect(resolveSafeDownloadPath(baseDir, '../../etc/passwd')).to.equal(null);
      expect(resolveSafeDownloadPath(baseDir, 'sub/file.exe')).to.equal(null);
      expect(resolveSafeDownloadPath(baseDir, 'sub\\file.exe')).to.equal(null);
      expect(resolveSafeDownloadPath(baseDir, 'file.exe\0.txt')).to.equal(null);
      expect(resolveSafeDownloadPath(baseDir, '..')).to.equal(null);
    });
  });

  describe('Password Sync Multi-Tenant Isolation', () => {
    it('skips cross-tenant sync when organizationId is omitted', async () => {
      const result = await syncPasswordAcrossContexts('user@example.com', '$2a$10$hash');
      expect(result.skipped).to.equal(true);
      expect(result.organizationUsers).to.equal(0);
      expect(result.clientUsers).to.equal(0);
    });
  });
});
