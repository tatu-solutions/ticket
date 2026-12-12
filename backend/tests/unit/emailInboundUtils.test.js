import { expect } from 'chai';
import {
  extractSingleEmail,
  extractEmailList,
  extractAllRecipientEmails,
  extractTicketNumber,
  detectAutoReplyOrLoop,
  cleanEmailReplyBody,
  isSafeAttachment,
  normalizeInboundWebhookPayload,
} from '../../src/utils/emailInboundUtils.js';

describe('emailInboundUtils (Fase 2/3 - Inbound, Roteamento, Anti-Loop & Threading)', () => {
  describe('extractSingleEmail & extractEmailList', () => {
    it('extrai endereço limpo de formatos variados (display name, plain, objeto mailparser)', () => {
      expect(extractSingleEmail('"Pedro Silva" <PEDRO@Empresa.AO>')).to.equal('pedro@empresa.ao');
      expect(extractSingleEmail('suporte@tatusolutions.com')).to.equal('suporte@tatusolutions.com');
      expect(extractSingleEmail({ value: [{ address: 'Comercial@Org.AO' }] })).to.equal('comercial@org.ao');
      expect(extractSingleEmail('')).to.equal('');
    });

    it('extrai listas únicas de strings separadas por vírgula/ponto-e-vírgula ou arrays', () => {
      const list = extractEmailList(['"A" <a@x.com>, b@x.com', 'A@X.COM; c@x.com']);
      expect(list).to.deep.equal(['a@x.com', 'b@x.com', 'c@x.com']);
    });
  });

  describe('extractAllRecipientEmails', () => {
    it('prioriza X-Original-To e Delivered-To antes de To e Cc para roteamento organizacional', () => {
      const recipients = extractAllRecipientEmails({
        headers: {
          'X-Original-To': 'operacoes@empresa.ao',
          'Delivered-To': 'suporte@empresa.ao',
        },
        to: 'geral@empresa.ao',
        cc: ['comercial@empresa.ao', 'operacoes@empresa.ao'],
      });

      expect(recipients).to.deep.equal([
        'operacoes@empresa.ao',
        'suporte@empresa.ao',
        'geral@empresa.ao',
        'comercial@empresa.ao',
      ]);
    });
  });

  describe('extractTicketNumber', () => {
    it('extrai formato padrão TKT-YYYYMMDD-XXXX com ou sem # e colchetes', () => {
      expect(extractTicketNumber('Re: [#TKT-20261212-9545] Problema no VPN')).to.equal('TKT-20261212-9545');
      expect(extractTicketNumber('[TKT-20261212-1234] Falha no ERP')).to.equal('TKT-20261212-1234');
      expect(extractTicketNumber('Atualização do TKT-20261019-9545 urgente')).to.equal('TKT-20261019-9545');
    });

    it('mantém compatibilidade com formato legado TKT-000001', () => {
      expect(extractTicketNumber('Re: [#TKT-000042] Acesso bloqueado')).to.equal('TKT-000042');
    });

    it('retorna null quando não existe referência de ticket', () => {
      expect(extractTicketNumber('Pedido de orçamento comercial')).to.equal(null);
    });
  });

  describe('detectAutoReplyOrLoop', () => {
    it('bloqueia auto-respostas RFC 3834, Exchange OOF, Precedence bulk e mailer-daemon', () => {
      expect(
        detectAutoReplyOrLoop({
          from: 'cliente@empresa.ao',
          headers: { 'Auto-Submitted': 'auto-replied' },
          subject: 'Férias',
        }).isLoop
      ).to.equal(true);

      expect(
        detectAutoReplyOrLoop({
          from: 'cliente@empresa.ao',
          headers: { 'X-Auto-Response-Suppress': 'OOF, AutoReply' },
          subject: 'Re: Ticket',
        }).isLoop
      ).to.equal(true);

      expect(
        detectAutoReplyOrLoop({
          from: 'MAILER-DAEMON@mail.server.com',
          subject: 'Undelivered Mail Returned to Sender',
        }).isLoop
      ).to.equal(true);

      expect(
        detectAutoReplyOrLoop({
          from: 'suporte@minhaorg.ao',
          ownEmails: ['suporte@minhaorg.ao'],
          subject: 'Teste loop',
        })
      ).to.deep.equal({ isLoop: true, reason: 'self_sender_loop' });

      expect(
        detectAutoReplyOrLoop({
          from: 'cliente@empresa.ao',
          headers: { 'X-TDesk-Auto-Generated': 'true' },
          subject: 'Notificação',
        }).isLoop
      ).to.equal(true);
    });

    it('permite emails normais de utilizadores reais', () => {
      const result = detectAutoReplyOrLoop({
        from: 'joao.silva@cliente.ao',
        ownEmails: ['suporte@minhaorg.ao'],
        headers: { 'Auto-Submitted': 'no' },
        subject: 'Preciso de ajuda com a impressora',
      });
      expect(result).to.deep.equal({ isLoop: false, reason: null });
    });
  });

  describe('cleanEmailReplyBody', () => {
    it('remove citações anteriores (PT/EN) e assinaturas mantendo apenas a nova mensagem', () => {
      const text = [
        'Bom dia,',
        'Já reiniciei o router e continua sem acesso.',
        '',
        'Em sáb., 12 de dez. de 2026 às 14:00, Suporte <suporte@org.ao> escreveu:',
        '> Por favor reinicie o router.',
      ].join('\n');

      expect(cleanEmailReplyBody(text)).to.equal('Bom dia,\nJá reiniciei o router e continua sem acesso.');
    });

    it('converte HTML para texto limpo quando text estiver vazio', () => {
      const html = '<p>Olá equipa,</p><p>Segue em anexo o <strong>comprovativo</strong>.</p>';
      expect(cleanEmailReplyBody('', html)).to.equal('Olá equipa,\nSegue em anexo o comprovativo.');
    });
  });

  describe('isSafeAttachment', () => {
    it('bloqueia extensões perigosas e ficheiros acima de 20 MB', () => {
      expect(isSafeAttachment('malware.exe', 1024).safe).to.equal(false);
      expect(isSafeAttachment('script.ps1', 512).safe).to.equal(false);
      expect(isSafeAttachment('video.mp4', 25 * 1024 * 1024)).to.deep.equal({
        safe: false,
        reason: 'file_too_large',
      });
    });

    it('permite PDFs, imagens e documentos dentro do limite', () => {
      expect(isSafeAttachment('fatura-2026.pdf', 150000)).to.deep.equal({ safe: true, reason: null });
      expect(isSafeAttachment('screenshot.png', 500000)).to.deep.equal({ safe: true, reason: null });
    });
  });

  describe('normalizeInboundWebhookPayload', () => {
    it('normaliza payload do Resend Inbound ({ type: "email.received", data: {...} })', () => {
      const normalized = normalizeInboundWebhookPayload({
        type: 'email.received',
        data: {
          from: 'Maria Costa <maria@cliente.ao>',
          to: ['operacoes@org.ao'],
          cc: ['gestor@cliente.ao'],
          subject: 'Falha no servidor de faturação',
          text: 'O sistema parou às 10h.\n--\nMaria Costa',
          message_id: '<msg-resend-123@mail.cliente.ao>',
          headers: {
            'Delivered-To': 'operacoes@org.ao',
            'In-Reply-To': '<prev-1@org.tdesk.local>',
          },
          attachments: [
            {
              filename: 'erro.txt',
              contentType: 'text/plain',
              content: Buffer.from('log de erro').toString('base64'),
            },
          ],
        },
      });

      expect(normalized.from).to.equal('maria@cliente.ao');
      expect(normalized.fromName).to.equal('Maria Costa');
      expect(normalized.to).to.equal('operacoes@org.ao');
      expect(normalized.cc).to.deep.equal(['gestor@cliente.ao']);
      expect(normalized.recipients).to.include('operacoes@org.ao');
      expect(normalized.body).to.equal('O sistema parou às 10h.');
      expect(normalized.messageId).to.equal('<msg-resend-123@mail.cliente.ao>');
      expect(normalized.inReplyTo).to.equal('<prev-1@org.tdesk.local>');
      expect(normalized.attachments).to.have.lengthOf(1);
      expect(normalized.attachments[0].content.toString('utf8')).to.equal('log de erro');
    });

    it('normaliza payload do Brevo Inbound ({ items: [...] })', () => {
      const normalized = normalizeInboundWebhookPayload({
        items: [
          {
            From: { Address: 'carlos@cliente.ao', Name: 'Carlos' },
            To: [{ Address: 'comercial@org.ao' }],
            Subject: 'Proposta anual',
            RawTextBody: 'Precisamos de renovar a licença.',
            MessageId: '<brevo-99@cliente.ao>',
          },
        ],
      });

      expect(normalized.from).to.equal('carlos@cliente.ao');
      expect(normalized.fromName).to.equal('Carlos');
      expect(normalized.to).to.equal('comercial@org.ao');
      expect(normalized.body).to.equal('Precisamos de renovar a licença.');
      expect(normalized.messageId).to.equal('<brevo-99@cliente.ao>');
    });
  });
});
