import { expect } from 'chai';
import {
  formatTicketStatus,
  formatTicketPriority,
  formatDurationMinutes,
  resolveOrganizationLogoUrl,
  sanitizeBrandColor,
  buildTicketMetadataCardHtml,
  buildSlaHighlightHtml,
  buildChangesListHtml,
  buildMessageBlockHtml,
  renderEnterpriseEmail,
} from '../../src/services/emailLayoutBuilder.js';
import emailProcessor from '../../src/services/emailProcessor.js';
import { generateWatcherEmailBody } from '../../src/services/watcherNotificationService.js';
import { DEFAULT_EMAIL_TEMPLATES, TEMPLATE_KEYS } from '../../src/services/emailTemplateService.js';
import { resolveOutboundEmailConfig, invalidateEmailConfigCache } from '../../src/services/tenantEmailService.js';
import { encryptSecret } from '../../src/utils/secretCrypto.js';

describe('Enterprise Email Design System & SLA/Watcher Fixes', () => {
  const originalOrgUrl = process.env.ORGANIZATION_PORTAL_URL;
  const originalClientUrl = process.env.CLIENT_PORTAL_URL;

  beforeEach(() => {
    process.env.ORGANIZATION_PORTAL_URL = 'https://tdesk-organizacao.tatusolutions.com';
    process.env.CLIENT_PORTAL_URL = 'https://tdesk-cliente.tatusolutions.com';
  });

  afterEach(() => {
    invalidateEmailConfigCache();
    if (originalOrgUrl === undefined) delete process.env.ORGANIZATION_PORTAL_URL;
    else process.env.ORGANIZATION_PORTAL_URL = originalOrgUrl;

    if (originalClientUrl === undefined) delete process.env.CLIENT_PORTAL_URL;
    else process.env.CLIENT_PORTAL_URL = originalClientUrl;
  });

  describe('emailLayoutBuilder helpers', () => {
    it('traduz estados e prioridades PT/EN para etiquetas legíveis sem expor slugs crus', () => {
      expect(formatTicketStatus('em_progresso').label).to.equal('Em Progresso');
      expect(formatTicketStatus('aguardando_cliente').label).to.equal('Aguardando Cliente');
      expect(formatTicketStatus('resolvido').label).to.equal('Resolvido');
      expect(formatTicketPriority('alta').label).to.equal('Alta');
      expect(formatTicketPriority('critical').label).to.equal('Crítica');
      expect(formatTicketPriority('media').label).to.equal('Média');
    });

    it('formata durações em minutos de forma humana e valida cores/logos com segurança', () => {
      expect(formatDurationMinutes(25)).to.equal('25 min');
      expect(formatDurationMinutes(85)).to.equal('1h 25min');
      expect(formatDurationMinutes(1500)).to.equal('1d 1h');

      expect(sanitizeBrandColor('#10b981')).to.equal('#10b981');
      expect(sanitizeBrandColor('red; background:url(javascript:alert(1))')).to.equal('#2563eb');

      expect(resolveOrganizationLogoUrl('https://cdn.example.com/logo.png')).to.equal('https://cdn.example.com/logo.png');
      expect(resolveOrganizationLogoUrl('/uploads/logo.png')).to.include('/uploads/logo.png');
      expect(resolveOrganizationLogoUrl('data:image/png;base64,abc')).to.equal(null);
    });

    it('constrói cartão estruturado de metadados escapando conteúdo XSS', () => {
      const html = buildTicketMetadataCardHtml(
        {
          ticketNumber: 'TKT-20261214-9001',
          subject: '<script>alert(1)</script> Falha VPN',
          status: 'em_progresso',
          priority: 'urgente',
          createdAt: '2026-12-14T10:30:00Z',
        },
        {
          requesterName: 'Ana Silva',
          clientCompanyName: 'Banco Atlântico',
          assigneeName: 'Carlos Mendes',
          directionName: 'Direção TI',
          departmentName: 'Redes',
          categoryName: 'Conectividade',
        }
      );

      expect(html).to.not.include('<script>');
      expect(html).to.include('&lt;script&gt;alert(1)&lt;/script&gt; Falha VPN');
      expect(html).to.include('Em Progresso');
      expect(html).to.include('Urgente');
      expect(html).to.include('Ana Silva (Banco Atlântico)');
      expect(html).to.include('Carlos Mendes');
      expect(html).to.include('Direção TI › Redes');
      expect(html).to.include('Conectividade');
    });

    it('renderiza barra visual de SLA para aviso (90%) e violação (100%)', () => {
      const warnHtml = buildSlaHighlightHtml({
        mode: 'warning',
        type: 'resolution',
        percentage: 90,
        timeRemaining: 35,
      });
      expect(warnHtml).to.include('Alerta de SLA (90%)');
      expect(warnHtml).to.include('Resolução');
      expect(warnHtml).to.include('35 min');
      expect(warnHtml).to.include('width:90%');

      const violHtml = buildSlaHighlightHtml({
        mode: 'violation',
        type: 'response',
        violatedAt: '2026-12-14T15:00:00Z',
      });
      expect(violHtml).to.include('SLA Violado');
      expect(violHtml).to.include('Primeira Resposta');
      expect(violHtml).to.include('width:100%');
    });

    it('renderiza layout enterprise com preheader, branding, reply-above-line e rodapé coerente', () => {
      const html = renderEnterpriseEmail({
        preheader: 'Resumo rápido para inbox',
        organizationName: 'Acme Corp',
        logoUrl: 'https://acme.ao/logo.png',
        primaryColor: '#0f766e',
        badgeText: 'Nova Resposta',
        badgeTone: 'primary',
        title: 'Nova resposta no Ticket #TKT-1',
        ctaLabel: 'Ver Ticket',
        ctaUrl: 'https://tdesk-cliente.tatusolutions.com/tickets/123',
        canReplyByEmail: true,
        replyToAddress: 'suporte@acme.ao',
        showReplyAboveLine: true,
        footerReason: 'Recebeu este email como solicitante.',
      });

      expect(html).to.include('Resumo rápido para inbox');
      expect(html).to.include('https://acme.ao/logo.png');
      expect(html).to.include('#0f766e');
      expect(html).to.include('Responda acima desta linha');
      expect(html).to.include('suporte@acme.ao');
      expect(html).to.include('Recebeu este email como solicitante.');
    });

    it('constrói blocos de mudanças (Antes -> Agora) e comentários com anexos', () => {
      const changesHtml = buildChangesListHtml([
        { label: 'Estado', from: 'Novo', to: 'Em Progresso' },
      ]);
      expect(changesHtml).to.include('Novo');
      expect(changesHtml).to.include('Em Progresso');

      const msgHtml = buildMessageBlockHtml({
        authorName: 'Técnico João',
        content: 'Reiniciámos o serviço.',
        isInternal: true,
        attachments: [{ filename: 'log.txt', size: 2048 }],
      });
      expect(msgHtml).to.include('Nota Interna');
      expect(msgHtml).to.include('log.txt (2.0 KB)');
    });
  });

  describe('emailProcessor.buildTicketUpdateEmailData (Correção do email vazio de SLA)', () => {
    const sampleTicket = {
      id: 'ticket-uuid-1',
      ticketNumber: 'TKT-20260118-3800',
      subject: 'Servidor ERP lento',
      status: 'em_progresso',
      priority: 'alta',
      createdAt: '2026-12-14T08:00:00Z',
    };

    it('renderiza SLA Warning completo com assunto contextual, barra SLA e link do Portal da Organização', () => {
      const data = emailProcessor.buildTicketUpdateEmailData(
        sampleTicket,
        { slaWarning: { type: 'resolution', percentage: 90, timeRemaining: 28 } },
        { organizationName: 'Tatu Solutions', primaryColor: '#1d4ed8', recipientName: 'Pedro' }
      );

      expect(data.subject).to.include('#TKT-20260118-3800');
      expect(data.subject).to.include('SLA 90%');
      expect(data.subject).to.include('Servidor ERP lento');
      expect(data.ticketUrl).to.include('tdesk-organizacao');
      expect(data.html).to.include('Olá <strong>Pedro</strong>');
      expect(data.html).to.include('Alerta de SLA (90%)');
      expect(data.html).to.include('28 min');
      expect(data.html).to.include('Servidor ERP lento');
      expect(data.html).to.include('Em Progresso');
      expect(data.html).to.not.include('<ul></ul>');
      expect(data.text).to.include('AVISO SLA: 90%');
    });

    it('renderiza SLA Violation crítico com alerta vermelho e link interno', () => {
      const data = emailProcessor.buildTicketUpdateEmailData(
        sampleTicket,
        { slaViolation: { type: 'response', violatedAt: '2026-12-14T09:15:00Z' } },
        { organizationName: 'Tatu Solutions' }
      );

      expect(data.subject).to.include('SLA Violado');
      expect(data.subject).to.include('1ª Resposta');
      expect(data.ticketUrl).to.include('tdesk-organizacao');
      expect(data.html).to.include('SLA Violado — Primeira Resposta');
      expect(data.text).to.include('ALERTA CRÍTICO');
    });

    it('renderiza atualizações de estado/prioridade/comentário para cliente apontando para Portal do Cliente', () => {
      const data = emailProcessor.buildTicketUpdateEmailData(
        sampleTicket,
        { status: 'aguardando_cliente', previousStatus: 'em_progresso', comment: 'Pode confirmar o teste?' },
        { recipientType: 'client', organizationName: 'Tatu Solutions', replyTo: 'suporte@tatu.ao' }
      );

      expect(data.ticketUrl).to.include('tdesk-cliente');
      expect(data.subject).to.include('Aguardando Cliente');
      expect(data.html).to.include('Em Progresso');
      expect(data.html).to.include('Aguardando Cliente');
      expect(data.html).to.include('Pode confirmar o teste?');
      expect(data.html).to.include('suporte@tatu.ao');
    });
  });

  describe('watcherNotificationService.generateWatcherEmailBody', () => {
    it('escapa XSS, traduz estado e envia URL do Portal do Cliente para client watchers', () => {
      const html = generateWatcherEmailBody(
        {
          id: 't-99',
          ticketNumber: 'TKT-20261214-0099',
          subject: '<img src=x onerror=alert(1)> Impressora',
          status: 'aguardando_cliente',
          priority: 'alta',
        },
        'status_changed',
        'client',
        {},
        { organizationName: 'Empresa Delta', primaryColor: '#2563eb' }
      );

      expect(html).to.not.include('<img src=x onerror=alert(1)>');
      expect(html).to.include('&lt;img src=x onerror=alert(1)&gt; Impressora');
      expect(html).to.include('Aguardando Cliente');
      expect(html).to.include('tdesk-cliente.tatusolutions.com/tickets/t-99');
      expect(html).to.not.include('localhost:5173');
    });
  });

  describe('emailTemplateService & tenantEmailService contextual fromName', () => {
    it('expõe templates configuráveis sla_alert e ticket_update no catálogo padrão', () => {
      expect(TEMPLATE_KEYS).to.include('sla_alert');
      expect(TEMPLATE_KEYS).to.include('ticket_update');
      expect(DEFAULT_EMAIL_TEMPLATES.sla_alert.variables).to.include('slaHighlightHtml');
      expect(DEFAULT_EMAIL_TEMPLATES.ticket_update.variables).to.include('metadataCardHtml');
    });

    it('usa o nome da organização tenant como fromName quando envia pelo fallback da plataforma mantendo fromEmail verificado', async () => {
      const mockLoader = async (orgId, isProvider) => {
        if (isProvider) {
          return {
            id: 'prov-1',
            name: 'Tatu Solutions',
            type: 'provider',
            emailConfig: {
              isActive: true,
              outboundProvider: 'resend',
              apiKey: encryptSecret('re_provider_key'),
              fromName: 'T-Desk Sistema',
              fromEmail: 'noreply@tatusolutions.com',
            },
          };
        }
        return {
          id: 'tenant-acme',
          name: 'Acme Angola',
          type: 'tenant',
          emailConfig: { usePlatformDefault: true, isActive: true },
        };
      };

      const cfg = await resolveOutboundEmailConfig({
        organizationId: 'tenant-acme',
        loadOrgFn: mockLoader,
        env: {},
      });

      expect(cfg.source).to.equal('provider');
      expect(cfg.fromEmail).to.equal('noreply@tatusolutions.com');
      expect(cfg.fromName).to.equal('Acme Angola (Suporte)');
    });
  });
});
