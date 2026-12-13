import { expect } from 'chai';
import { normalizeAttachmentsForProvider } from '../../src/services/tenantEmailService.js';
import {
  MAX_AUTO_RETRIES,
  getRetryDelayMinutes,
  isLogEligibleForRetry,
} from '../../src/jobs/emailRetryJob.js';

describe('Pacote 2 - Anexos Outbound (SMTP/Resend/Brevo) & Fila Automática de Retry', () => {
  describe('normalizeAttachmentsForProvider', () => {
    const sample = [
      {
        filename: 'relatorio.txt',
        content: Buffer.from('Conteudo de teste'),
        contentType: 'text/plain',
      },
    ];

    it('converte anexos para formato Base64 do Resend', () => {
      const result = normalizeAttachmentsForProvider(sample, 'resend');
      expect(result).to.deep.equal([
        {
          filename: 'relatorio.txt',
          content: Buffer.from('Conteudo de teste').toString('base64'),
        },
      ]);
    });

    it('converte anexos para formato Base64 do Brevo ({ name, content })', () => {
      const result = normalizeAttachmentsForProvider(sample, 'brevo');
      expect(result).to.deep.equal([
        {
          name: 'relatorio.txt',
          content: Buffer.from('Conteudo de teste').toString('base64'),
        },
      ]);
    });

    it('mantém Buffer e contentType para Nodemailer SMTP', () => {
      const result = normalizeAttachmentsForProvider(sample, 'smtp');
      expect(result).to.have.lengthOf(1);
      expect(result[0].filename).to.equal('relatorio.txt');
      expect(Buffer.isBuffer(result[0].content)).to.equal(true);
      expect(result[0].contentType).to.equal('text/plain');
    });
  });

  describe('emailRetryJob (Backoff & Elegibilidade)', () => {
    it('aplica backoff progressivo 5 -> 15 -> 30 minutos', () => {
      expect(getRetryDelayMinutes(0)).to.equal(5);
      expect(getRetryDelayMinutes(1)).to.equal(15);
      expect(getRetryDelayMinutes(2)).to.equal(30);
    });

    it('aceita retry apenas para outbound failed dentro de 24h, abaixo de MAX_AUTO_RETRIES e respeitando backoff', () => {
      const now = Date.now();
      const tenMinAgo = new Date(now - 10 * 60 * 1000).toISOString();
      const twoMinAgo = new Date(now - 2 * 60 * 1000).toISOString();
      const twoDaysAgo = new Date(now - 48 * 60 * 60 * 1000).toISOString();

      // Elegível: 10 min atrás, retryCount 0 (precisa 5 min)
      expect(
        isLogEligibleForRetry({
          direction: 'outbound',
          status: 'failed',
          retryCount: 0,
          createdAt: tenMinAgo,
          updatedAt: tenMinAgo,
        }, now)
      ).to.equal(true);

      // Ainda em cooldown: 2 min atrás (< 5 min)
      expect(
        isLogEligibleForRetry({
          direction: 'outbound',
          status: 'failed',
          retryCount: 0,
          createdAt: twoMinAgo,
          updatedAt: twoMinAgo,
        }, now)
      ).to.equal(false);

      // Limite de tentativas atingido
      expect(
        isLogEligibleForRetry({
          direction: 'outbound',
          status: 'failed',
          retryCount: MAX_AUTO_RETRIES,
          createdAt: tenMinAgo,
          updatedAt: tenMinAgo,
        }, now)
      ).to.equal(false);

      // Mais de 24 horas
      expect(
        isLogEligibleForRetry({
          direction: 'outbound',
          status: 'failed',
          retryCount: 0,
          createdAt: twoDaysAgo,
          updatedAt: twoDaysAgo,
        }, now)
      ).to.equal(false);

      // Inbound nunca é elegível
      expect(
        isLogEligibleForRetry({
          direction: 'inbound',
          status: 'failed',
          retryCount: 0,
          createdAt: tenMinAgo,
          updatedAt: tenMinAgo,
        }, now)
      ).to.equal(false);
    });
  });
});
