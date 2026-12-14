import { simpleParser } from 'mailparser';
import Imap from 'imap-simple';
import { Op } from 'sequelize';
import {
  Ticket,
  Comment,
  Attachment,
  EmailTemplate,
  Organization,
  OrganizationUser,
  ClientUser,
  Client,
} from '../modules/models/index.js';
import emailRouterService from './emailRouterService.js';
import { sendTenantEmail } from './tenantEmailService.js';
import { recordEmailLog } from './emailLogService.js';
import { resolveTenantEmailTemplate, renderEmailTemplate } from './emailTemplateService.js';
import { evaluateTriageRules } from './emailTriageService.js';
import {
  formatTicketStatus,
  formatTicketPriority,
  renderBadgePill,
  formatEmailDate,
  formatDurationMinutes,
  resolveOrganizationLogoUrl,
  sanitizeBrandColor,
  buildTicketMetadataCardHtml,
  buildSlaHighlightHtml,
  buildChangesListHtml,
  buildMessageBlockHtml,
  renderEnterpriseEmail,
  loadTicketEmailContext,
} from './emailLayoutBuilder.js';
import {
  extractSingleEmail,
  extractEmailList,
  extractAllRecipientEmails,
  normalizeHeaders,
  extractTicketNumber,
  detectAutoReplyOrLoop,
  cleanEmailReplyBody,
  isSafeAttachment,
  escapeHtml,
  formatSafeHtmlText,
} from '../utils/emailInboundUtils.js';
import logger from '../config/logger.js';
import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs/promises';

class EmailProcessor {
  constructor() {
    this.config = {
      imap: {
        user: process.env.IMAP_USER,
        password: process.env.IMAP_PASS,
        host: process.env.IMAP_HOST || 'imap.gmail.com',
        port: parseInt(process.env.IMAP_PORT || '993', 10),
        tls: true,
        tlsOptions: {
          rejectUnauthorized: false,
          servername: process.env.IMAP_HOST || 'imap.gmail.com',
          minVersion: 'TLSv1.2',
        },
        authTimeout: 10000,
        connTimeout: 10000,
      },
    };

    this.connection = null;
    this.emailCheckInterval = null;
    this.reconnectTimeout = null;
    this.cleanupInterval = null;
    this.processedEmails = new Set();
  }

  async initialize() {
    try {
      // Limpar emails processados antigos a cada hora
      if (!this.cleanupInterval) {
        this.cleanupInterval = setInterval(() => this.cleanup(), 3600000);
      }

      // Iniciar monitoramento IMAP apenas se configurado (nunca bloquear inicialização nem envio HTTPS/Resend)
      await this.startImapMonitoring();

      return true;
    } catch (error) {
      logger.warn('⚠️ Serviço de monitoramento IMAP não iniciado (webhooks HTTPS continuam operacionais):', error.message);
      return false;
    }
  }

  async startImapMonitoring() {
    if (!process.env.IMAP_USER || !process.env.IMAP_PASS) {
      logger.info('📧 IMAP monitoring global desativado (utilize Webhooks HTTPS Inbound ou configure IMAP_USER/IMAP_PASS)');
      return;
    }

    try {
      logger.info('📧 Tentando conectar ao IMAP...', {
        host: this.config.imap.host,
        port: this.config.imap.port,
        user: this.config.imap.user,
      });

      this.connection = await Imap.connect({
        imap: this.config.imap,
      });

      logger.info('📥 Conectado ao servidor IMAP com sucesso');

      if (this.connection.imap) {
        this.connection.imap.on('error', (err) => {
          logger.error('❌ Erro na conexão IMAP:', err.message);
          this.handleConnectionError();
        });

        this.connection.imap.on('end', () => {
          logger.warn('⚠️ Conexão IMAP encerrada');
          this.handleConnectionError();
        });

        this.connection.imap.on('close', () => {
          logger.warn('⚠️ Conexão IMAP fechada');
          this.handleConnectionError();
        });
      }

      this.emailCheckInterval = setInterval(async () => {
        await this.checkNewEmails();
      }, 60000);

      await this.checkNewEmails();
    } catch (error) {
      logger.warn('⚠️ Não foi possível conectar ao IMAP (se a VPS bloqueia porta 993, use Webhook HTTPS Inbound):', {
        message: error.message,
        code: error.code,
        host: this.config.imap.host,
        port: this.config.imap.port,
      });

      this.handleConnectionError();
    }
  }

  handleConnectionError() {
    this.connection = null;

    if (this.emailCheckInterval) {
      clearInterval(this.emailCheckInterval);
      this.emailCheckInterval = null;
    }

    if (!this.reconnectTimeout) {
      this.reconnectTimeout = setTimeout(() => {
        this.reconnectTimeout = null;
        logger.info('🔄 Tentando reconectar ao IMAP...');
        this.startImapMonitoring();
      }, 300000);
    }
  }

  async checkNewEmails() {
    try {
      if (!this.connection) {
        return;
      }

      await this.connection.openBox('INBOX');

      const searchCriteria = ['UNSEEN'];
      const fetchOptions = {
        bodies: [''],
        markSeen: true,
      };

      const messages = await this.connection.search(searchCriteria, fetchOptions);

      if (messages.length > 0) {
        logger.info(`📬 ${messages.length} novos emails encontrados via IMAP`);
      }

      for (const message of messages) {
        try {
          const parsed = await this.parseEmail(message);
          await this.processIncomingEmail(parsed);
        } catch (error) {
          logger.error('Erro ao processar e-mail individual:', error.message);
        }
      }
    } catch (error) {
      if (error.message?.includes('Not authenticated') || error.message?.includes('ENOTFOUND')) {
        logger.warn('⚠️ Conexão IMAP perdida, agendando reconexão...');
        this.handleConnectionError();
      } else {
        logger.error('Erro ao verificar novos e-mails:', error.message);
      }
    }
  }

  async parseEmail(message) {
    const all = message.parts.find((part) => part.which === '');
    const parsed = await simpleParser(all.body);
    const headers = normalizeHeaders(parsed.headers);
    const toList = extractEmailList(parsed.to);
    const ccList = extractEmailList(parsed.cc);
    const recipients = extractAllRecipientEmails({ headers, to: toList, cc: ccList });
    const referencesRaw = parsed.references;
    const references = Array.isArray(referencesRaw)
      ? referencesRaw
      : typeof referencesRaw === 'string'
        ? referencesRaw.split(/\s+/).filter(Boolean)
        : [];

    const fromEmail = extractSingleEmail(parsed.from);

    return {
      from: fromEmail,
      fromName: parsed.from?.value?.[0]?.name || fromEmail.split('@')[0] || 'Utilizador',
      to: toList[0] || recipients[0] || '',
      toList,
      cc: ccList,
      recipients,
      headers,
      subject: parsed.subject || 'Sem assunto',
      body: cleanEmailReplyBody(parsed.text || '', parsed.html || '') || parsed.subject || '',
      html: parsed.html || '',
      text: parsed.text || '',
      attachments: parsed.attachments || [],
      messageId: parsed.messageId || headers['message-id'] || null,
      inReplyTo: parsed.inReplyTo || headers['in-reply-to'] || null,
      references,
      date: parsed.date || new Date(),
    };
  }

  /**
   * Processa um email recebido (via Webhook HTTPS multi-tenant ou IMAP).
   * @param {Object} email - Email normalizado
   * @param {Object} context - { organizationId?, emailConfig?, organization? }
   * @returns {Promise<{action: string, ticket?: Object|null, reason?: string}>}
   */
  async processIncomingEmail(email, context = {}) {
    try {
      const fromEmail = extractSingleEmail(email.from);
      const recipients =
        Array.isArray(email.recipients) && email.recipients.length > 0
          ? email.recipients
          : extractAllRecipientEmails(email);

      const normalizedEmail = {
        ...email,
        from: fromEmail,
        recipients,
        to: email.to || recipients[0] || '',
        cc: Array.isArray(email.cc) ? email.cc : extractEmailList(email.cc),
        headers: normalizeHeaders(email.headers),
      };

      let organization = context.organization || null;
      let organizationId = context.organizationId || organization?.id || null;
      let emailConfig = context.emailConfig || organization?.settings?.email || null;

      // Carregar organização se só o ID foi passado
      if (organizationId && !organization) {
        organization = await Organization.findByPk(organizationId, {
          attributes: ['id', 'name', 'slug', 'email', 'primaryColor', 'settings'],
        });
        emailConfig = emailConfig || organization?.settings?.email || {};
      }

      // 1. Proteção anti-loop e auto-respostas (Out-of-Office, bounces, mailer-daemon, self-email)
      const ownEmails = [
        emailConfig?.fromEmail,
        emailConfig?.replyToEmail,
        organization?.email,
        process.env.SMTP_USER,
        process.env.EMAIL_USER,
        process.env.IMAP_USER,
      ].filter(Boolean);

      const inboundProvider = context.inboundProvider || (context.organizationId ? 'webhook' : 'imap');
      const logInbound = (status, action, extra = {}) => {
        recordEmailLog({
          organizationId: extra.organizationId || organizationId || null,
          direction: 'inbound',
          provider: inboundProvider,
          source: 'inbound',
          fromEmail,
          toEmail: recipients.join(', ') || normalizedEmail.to,
          ccEmails: normalizedEmail.cc,
          subject: normalizedEmail.subject,
          status,
          action,
          messageId: normalizedEmail.messageId || null,
          ticketId: extra.ticket?.id || null,
          ticketNumber: extra.ticket?.ticketNumber || null,
          errorMessage: extra.reason || null,
          metadata: extra.metadata || {},
        }).catch(() => {});
      };

      const loopCheck = detectAutoReplyOrLoop({
        headers: normalizedEmail.headers,
        from: fromEmail,
        subject: normalizedEmail.subject,
        ownEmails,
      });

      if (loopCheck.isLoop) {
        logger.info(`🛡️ Email ignorado (anti-loop: ${loopCheck.reason}) de ${fromEmail}`);
        logInbound('ignored', 'ignored', { reason: loopCheck.reason });
        return { action: 'ignored', reason: loopCheck.reason };
      }

      // 2. Deduplicação por Message-ID (memória + banco)
      const dedupeKey = normalizedEmail.messageId
        ? `${organizationId || 'global'}:${normalizedEmail.messageId}`
        : null;

      if (dedupeKey) {
        if (this.processedEmails.has(dedupeKey)) {
          logger.info(`🔁 Email duplicado (memória) ignorado: ${normalizedEmail.messageId}`);
          return { action: 'ignored', reason: 'duplicate_message_id' };
        }

        const existingComment = await Comment.findOne({
          where: {
            emailMessageId: normalizedEmail.messageId,
            ...(organizationId ? { organizationId } : {}),
          },
          attributes: ['id', 'ticketId'],
        });

        if (existingComment) {
          this.processedEmails.add(dedupeKey);
          logger.info(`🔁 Email já processado (BD) ignorado: ${normalizedEmail.messageId}`);
          return { action: 'ignored', reason: 'duplicate_message_id' };
        }

        this.processedEmails.add(dedupeKey);
      }

      logger.info(`📧 Processando e-mail de: ${fromEmail} para: ${recipients.join(', ') || normalizedEmail.to}`, {
        organizationId: organizationId || 'auto',
        subject: normalizedEmail.subject,
      });

      // 3. Verificar se é resposta a um ticket existente (isolado por organização quando conhecido)
      const existingTicket = await this.findRelatedTicket(normalizedEmail, organizationId);

      if (existingTicket) {
        // Garantir que organização/config correspondem ao ticket
        const ticketOrgId = existingTicket.organizationId;
        if (!organization || organization.id !== ticketOrgId) {
          organization = await Organization.findByPk(ticketOrgId, {
            attributes: ['id', 'name', 'slug', 'email', 'primaryColor', 'settings'],
          });
          emailConfig = organization?.settings?.email || {};
        }

        logger.info(`📎 Adicionando resposta ao ticket #${existingTicket.ticketNumber}`);
        const commentResult = await this.addCommentToTicket(existingTicket, normalizedEmail, {
          organizationId: ticketOrgId,
          emailConfig,
          organization,
        });
        logInbound(
          commentResult.action === 'rejected' ? 'rejected' : 'received',
          commentResult.action,
          { organizationId: ticketOrgId, ticket: existingTicket, reason: commentResult.reason }
        );
        return commentResult;
      }

      // 4. Resolver utilizador remetente (respeitando isolamento multi-tenant e política do tenant)
      const userInfo = await this.resolveSenderUser(normalizedEmail, organizationId, emailConfig);

      if (!userInfo) {
        logger.info(`ℹ️ Email rejeitado: remetente ${fromEmail} não está registado na organização ${organizationId || 'N/A'}`);
        if (emailConfig?.autoReplyEnabled !== false) {
          await this.sendUserNotRegisteredEmail(fromEmail, normalizedEmail.subject, {
            organizationId,
            organization,
          });
        }
        logInbound('rejected', 'rejected', { reason: 'sender_not_registered' });
        return { action: 'rejected', reason: 'sender_not_registered' };
      }

      // Carregar organização resolvida caso tenha vindo do modo IMAP legado
      if (!organization && userInfo.organizationId) {
        organization = await Organization.findByPk(userInfo.organizationId, {
          attributes: ['id', 'name', 'slug', 'email', 'primaryColor', 'settings'],
        });
        emailConfig = emailConfig || organization?.settings?.email || {};
      }

      // 5. Criar novo ticket com roteamento organizacional (Secção -> Departamento -> Direção)
      const { ticket, routingInfo } = await this.createTicketFromEmail(normalizedEmail, userInfo, {
        emailConfig,
        organization,
      });
      logger.info(`✅ Novo ticket criado via email: #${ticket.ticketNumber}`);

      // 6. Processar anexos seguros
      if (normalizedEmail.attachments?.length > 0) {
        await this.processAttachments(ticket, normalizedEmail.attachments, null, userInfo);
      }

      // 7. Enviar auto-resposta com threading e Reply-To da unidade organizacional
      if (emailConfig?.autoReplyEnabled !== false) {
        await this.sendAutoResponse(ticket, fromEmail, {
          organizationId: ticket.organizationId,
          organization,
          replyTo: routingInfo?.unitEmail || undefined,
          inReplyTo: normalizedEmail.messageId || undefined,
        });
      }

      logInbound('received', 'ticket_created', {
        organizationId: ticket.organizationId,
        ticket,
        metadata: routingInfo ? { routedUnit: routingInfo.unitName, routedType: routingInfo.type } : {},
      });

      return { action: 'ticket_created', ticket };
    } catch (error) {
      logger.error('Erro ao processar e-mail:', error);
      recordEmailLog({
        organizationId: context.organizationId || null,
        direction: 'inbound',
        provider: context.inboundProvider || 'webhook',
        source: 'inbound',
        fromEmail: extractSingleEmail(email?.from),
        toEmail: email?.to || null,
        subject: email?.subject || null,
        status: 'failed',
        action: 'error',
        errorMessage: error.message,
      }).catch(() => {});
      return { action: 'error', reason: error.message };
    }
  }

  /**
   * Procura ticket relacionado por:
   * 1. Headers RFC 5322 (In-Reply-To / References) em Comment.emailMessageId
   * 2. Referência no assunto ([#TKT-YYYYMMDD-XXXX] ou [#TKT-000001])
   * 3. Assunto normalizado nas últimas 24h (estritamente dentro da organização!)
   */
  async findRelatedTicket(email, organizationId = null) {
    // 1. Verificar por In-Reply-To ou References headers
    const candidateMessageIds = [];
    if (email.inReplyTo) candidateMessageIds.push(email.inReplyTo);
    if (Array.isArray(email.references)) {
      candidateMessageIds.push(...email.references);
    } else if (typeof email.references === 'string' && email.references.trim()) {
      candidateMessageIds.push(...email.references.split(/\s+/));
    }

    const uniqueMessageIds = [...new Set(candidateMessageIds.filter(Boolean))];
    if (uniqueMessageIds.length > 0) {
      const commentWhere = {
        emailMessageId: { [Op.in]: uniqueMessageIds },
      };
      if (organizationId) {
        commentWhere.organizationId = organizationId;
      }

      const comment = await Comment.findOne({
        where: commentWhere,
        order: [['createdAt', 'DESC']],
      });

      if (comment?.ticketId) {
        const ticketWhere = { id: comment.ticketId };
        if (organizationId) ticketWhere.organizationId = organizationId;
        const ticket = await Ticket.findOne({ where: ticketWhere });
        if (ticket) return ticket;
      }
    }

    // 2. Verificar por referência do número de ticket no assunto
    const ticketNumber = extractTicketNumber(email.subject);
    if (ticketNumber) {
      const where = { ticketNumber };
      if (organizationId) where.organizationId = organizationId;
      const ticket = await Ticket.findOne({ where });
      if (ticket) return ticket;
    }

    // 3. Verificar por assunto normalizado (últimas 24h) - APENAS se organizationId for conhecido
    if (organizationId && email.subject) {
      const normalizedSubject = email.subject.replace(/^((Re|Fwd|Enc|Res):\s*)+/gi, '').trim();
      if (normalizedSubject && normalizedSubject.toLowerCase() !== 'sem assunto') {
        const recentTicket = await Ticket.findOne({
          where: {
            organizationId,
            subject: normalizedSubject,
            createdAt: {
              [Op.gte]: new Date(Date.now() - 24 * 60 * 60 * 1000),
            },
          },
          order: [['createdAt', 'DESC']],
        });
        if (recentTicket) return recentTicket;
      }
    }

    return null;
  }

  /**
   * Resolve o utilizador remetente estritamente dentro da organização (quando conhecida)
   * aplicando a política de remetentes desconhecidos do tenant.
   */
  async resolveSenderUser(email, organizationId = null, emailConfig = {}) {
    const senderEmail = extractSingleEmail(email.from);
    if (!senderEmail) return null;

    const orgFilter = organizationId ? { organizationId } : {};

    // 1. Procurar em organization_users
    const orgUser = await OrganizationUser.findOne({
      where: {
        email: { [Op.iLike]: senderEmail },
        isActive: true,
        ...orgFilter,
      },
    });

    if (orgUser) {
      logger.info(`👤 Utilizador encontrado (organization_users): ${orgUser.email}`);
      return {
        user: orgUser,
        type: 'organization',
        organizationId: orgUser.organizationId,
      };
    }

    // 2. Procurar em client_users
    const clientUser = await ClientUser.findOne({
      where: {
        email: { [Op.iLike]: senderEmail },
        isActive: true,
        ...orgFilter,
      },
    });

    if (clientUser) {
      logger.info(`👤 Utilizador encontrado (client_users): ${clientUser.email}`);
      return {
        user: clientUser,
        type: 'client',
        organizationId: clientUser.organizationId,
      };
    }

    // 3. Política de remetentes desconhecidos (apenas quando a organização está identificada)
    const policy = emailConfig?.unknownSenderPolicy || 'reject';
    if (!organizationId || policy === 'reject') {
      return null;
    }

    const senderDomain = senderEmail.split('@')[1]?.toLowerCase();

    if (policy === 'allow_known_client_domains' && senderDomain) {
      const matchingClient = await Client.findOne({
        where: {
          organizationId,
          isActive: true,
          email: { [Op.iLike]: `%@${senderDomain}` },
        },
      });

      if (matchingClient) {
        const createdClientUser = await ClientUser.create({
          organizationId,
          clientId: matchingClient.id,
          name: email.fromName || senderEmail.split('@')[0],
          email: senderEmail,
          password: crypto.randomBytes(24).toString('hex'),
          role: 'client-user',
          isActive: true,
        });

        logger.info(`👤 Novo ClientUser auto-criado por domínio conhecido (${senderDomain}): ${senderEmail}`);
        return {
          user: createdClientUser,
          type: 'client',
          organizationId,
        };
      }
      return null;
    }

    if (policy === 'create_guest') {
      // Tentar associar a um cliente existente do mesmo domínio ou ao primeiro cliente ativo da organização
      let targetClient = senderDomain
        ? await Client.findOne({
            where: {
              organizationId,
              isActive: true,
              email: { [Op.iLike]: `%@${senderDomain}` },
            },
          })
        : null;

      if (!targetClient) {
        targetClient = await Client.findOne({
          where: { organizationId, isActive: true },
          order: [['createdAt', 'ASC']],
        });
      }

      if (targetClient) {
        const guestUser = await ClientUser.create({
          organizationId,
          clientId: targetClient.id,
          name: email.fromName || senderEmail.split('@')[0],
          email: senderEmail,
          password: crypto.randomBytes(24).toString('hex'),
          role: 'client-user',
          isActive: true,
        });

        logger.info(`👤 Contacto convidado criado automaticamente via email: ${senderEmail}`);
        return {
          user: guestUser,
          type: 'client',
          organizationId,
        };
      }
    }

    return null;
  }

  async sendUserNotRegisteredEmail(recipientEmail, originalSubject, { organizationId, organization } = {}) {
    try {
      const orgName = organization?.name || process.env.SYSTEM_NAME || 'T-Desk';
      const primaryColor = sanitizeBrandColor(organization?.primaryColor);
      const portalUrl = (process.env.CLIENT_PORTAL_URL || process.env.ORGANIZATION_PORTAL_URL || 'https://tdesk-cliente.tatusolutions.com').replace(/\/+$/, '');
      const tpl = await resolveTenantEmailTemplate('user_not_registered', { organizationId, organization });
      const subjectVars = {
        recipientEmail,
        originalSubject: originalSubject || 'Sem assunto',
        organizationName: orgName,
      };
      const htmlVars = {
        recipientEmail: escapeHtml(recipientEmail),
        originalSubject: escapeHtml(originalSubject || 'Sem assunto'),
        organizationName: escapeHtml(orgName),
        primaryColor,
        portalUrl,
      };

      await sendTenantEmail({
        organizationId,
        to: recipientEmail,
        subject: renderEmailTemplate(tpl.subject, subjectVars),
        headers: {
          'Auto-Submitted': 'auto-replied',
          'X-TDesk-Auto-Generated': 'true',
        },
        html: renderEmailTemplate(tpl.html, htmlVars),
        text: `Olá, recebemos o seu email "${originalSubject || 'Sem assunto'}", mas o endereço ${recipientEmail} não está registado em ${orgName}. Contacte o administrador para solicitar acesso.`,
      });

      logger.info(`📧 Email de registo necessário enviado para: ${recipientEmail}`);
    } catch (error) {
      logger.error('Erro ao enviar email de registo necessário:', error);
    }
  }

  async createTicketFromEmail(email, userInfo, { emailConfig = {}, organization = null } = {}) {
    const { user, type, organizationId } = userInfo;

    // 1. Roteamento organizacional por TODOS os destinatários (Delivered-To / X-Original-To / To / Cc)
    let routingInfo = null;
    const allRecipients = email.recipients?.length > 0 ? email.recipients : extractAllRecipientEmails(email);

    if (allRecipients.length > 0) {
      try {
        routingInfo = await emailRouterService.findOrganizationalUnitByRecipients(allRecipients, organizationId);
        if (routingInfo) {
          logger.info(`📍 Email roteado para ${routingInfo.type}: ${routingInfo.unitName} (${routingInfo.unitEmail})`);
        }
      } catch (error) {
        logger.error('Erro ao rotear email:', error);
      }
    }

    // 2. Sincronizar emails em CC como clientWatchers (excluindo remetente e emails próprios)
    const clientWatchers = [];
    if (emailConfig?.ccAsWatchers !== false && Array.isArray(email.cc) && email.cc.length > 0) {
      const excluded = new Set(
        [
          email.from,
          routingInfo?.unitEmail,
          emailConfig?.fromEmail,
          emailConfig?.replyToEmail,
          organization?.email,
        ]
          .filter(Boolean)
          .map((e) => e.toLowerCase())
      );

      for (const ccAddr of email.cc) {
        const lower = ccAddr.toLowerCase();
        if (!excluded.has(lower) && !clientWatchers.includes(lower)) {
          clientWatchers.push(lower);
        }
      }
    }

    // 3. Preparar dados do ticket
    const ticketData = {
      ticketNumber: await this.generateTicketNumber(),
      subject: email.subject || 'Sem assunto',
      description: email.body || email.subject || '',
      status: 'novo',
      priority: await this.detectPriority(email),
      type: 'suporte',
      organizationId,
      source: 'email',
      clientWatchers,
    };

    if (type === 'organization') {
      ticketData.requesterOrgUserId = user.id;
      ticketData.requesterType = 'organization';
    } else if (type === 'client') {
      ticketData.requesterClientUserId = user.id;
      ticketData.requesterType = 'client';
      ticketData.clientId = user.clientId;
    }

    if (routingInfo) {
      if (routingInfo.sectionId) ticketData.sectionId = routingInfo.sectionId;
      if (routingInfo.departmentId) ticketData.departmentId = routingInfo.departmentId;
      if (routingInfo.directionId) ticketData.directionId = routingInfo.directionId;

      if (routingInfo.managerId) {
        ticketData.assigneeId = routingInfo.managerId;
        logger.info(`👤 Ticket atribuído ao gestor da unidade: ${routingInfo.managerId}`);
      }
    }

    // Aplicar regras automáticas de triagem (palavras-chave / domínio do remetente)
    const triageMatch = evaluateTriageRules(organization?.settings?.emailTriageRules || [], email);
    if (triageMatch) {
      const actions = triageMatch.actions || {};
      if (actions.priority) ticketData.priority = actions.priority;
      if (Array.isArray(actions.tags) && actions.tags.length > 0) {
        ticketData.tags = [...new Set([...(ticketData.tags || []), ...actions.tags])];
      }
      if (!routingInfo) {
        if (actions.directionId) ticketData.directionId = actions.directionId;
        if (actions.departmentId) ticketData.departmentId = actions.departmentId;
        if (actions.sectionId) ticketData.sectionId = actions.sectionId;
      }
      ticketData.metadata = {
        ...(ticketData.metadata || {}),
        triageRuleId: triageMatch.matchedRuleId,
        triageRuleName: triageMatch.matchedRuleName,
      };
      logger.info(`🎯 Regra de triagem aplicada: "${triageMatch.matchedRuleName}"`);
    }

    const ticket = await Ticket.create(ticketData);

    // 4. Criar primeiro comentário polimórfico (guardando emailMessageId para threading)
    await Comment.create({
      content: email.body || email.subject || '',
      ticketId: ticket.id,
      organizationId,
      isInternal: false,
      authorType: type,
      authorUserId: null,
      authorOrgUserId: type === 'organization' ? user.id : null,
      authorClientUserId: type === 'client' ? user.id : null,
      userId: null,
      emailMessageId: email.messageId || null,
    });

    return { ticket, routingInfo };
  }

  async generateTicketNumber() {
    const now = new Date();
    const datePart = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    const randomPart = Math.floor(1000 + Math.random() * 9000);
    const candidate = `TKT-${datePart}-${randomPart}`;

    const exists = await Ticket.findOne({ where: { ticketNumber: candidate }, attributes: ['id'] });
    if (exists) {
      return `TKT-${datePart}-${Math.floor(10000 + Math.random() * 89999)}`;
    }
    return candidate;
  }

  async detectPriority(email) {
    const urgentKeywords = ['urgente', 'urgent', 'crítico', 'critico', 'critical', 'emergency', 'emergência', 'asap'];
    const highKeywords = ['importante', 'important', 'alta prioridade', 'high priority'];

    const content = `${email.subject || ''} ${email.body || ''}`.toLowerCase();

    if (urgentKeywords.some((keyword) => content.includes(keyword))) {
      return 'urgente';
    }

    if (highKeywords.some((keyword) => content.includes(keyword))) {
      return 'alta';
    }

    return 'media';
  }

  async addCommentToTicket(ticket, email, { organizationId, emailConfig = {}, organization = null } = {}) {
    const effectiveOrgId = organizationId || ticket.organizationId;
    const userInfo = await this.resolveSenderUser(email, effectiveOrgId, emailConfig);

    if (!userInfo) {
      logger.warn(`❌ Comentário NÃO adicionado ao ticket #${ticket.ticketNumber}: ${email.from} não registado`);
      return { action: 'rejected', reason: 'sender_not_registered', ticket };
    }

    const { user, type } = userInfo;

    const comment = await Comment.create({
      content: email.body || email.subject || '',
      ticketId: ticket.id,
      organizationId: effectiveOrgId,
      isInternal: false,
      authorType: type,
      authorUserId: null,
      authorOrgUserId: type === 'organization' ? user.id : null,
      authorClientUserId: type === 'client' ? user.id : null,
      userId: null,
      emailMessageId: email.messageId || null,
    });

    const ticketUpdates = {};

    // Atualizar clientWatchers se novos CCs chegaram na resposta
    if (emailConfig?.ccAsWatchers !== false && Array.isArray(email.cc) && email.cc.length > 0) {
      const existingWatchers = Array.isArray(ticket.clientWatchers) ? [...ticket.clientWatchers] : [];
      const excluded = new Set(
        [email.from, emailConfig?.fromEmail, emailConfig?.replyToEmail, organization?.email]
          .filter(Boolean)
          .map((e) => e.toLowerCase())
      );

      let watchersChanged = false;
      for (const ccAddr of email.cc) {
        const lower = ccAddr.toLowerCase();
        if (!excluded.has(lower) && !existingWatchers.includes(lower)) {
          existingWatchers.push(lower);
          watchersChanged = true;
        }
      }
      if (watchersChanged) {
        ticketUpdates.clientWatchers = existingWatchers;
      }
    }

    // Reabertura automática ao receber resposta por email
    if (emailConfig?.autoReopenOnReply !== false) {
      if (ticket.status === 'resolvido' || ticket.status === 'aguardando_cliente') {
        ticketUpdates.status = 'em_progresso';
      } else if (ticket.status === 'fechado') {
        const reopenWindowDays = Number(emailConfig?.reopenWindowDays ?? 7);
        const closedRef = ticket.closedAt || ticket.updatedAt || ticket.createdAt;
        const daysSinceClosed = closedRef ? (Date.now() - new Date(closedRef).getTime()) / (1000 * 60 * 60 * 24) : 0;
        if (reopenWindowDays > 0 && daysSinceClosed <= reopenWindowDays) {
          ticketUpdates.status = 'em_progresso';
        }
      }
    }

    if (Object.keys(ticketUpdates).length > 0) {
      await ticket.update(ticketUpdates);
    }

    // Processar anexos seguros
    if (email.attachments?.length > 0) {
      await this.processAttachments(ticket, email.attachments, comment.id, userInfo);
    }

    // Notificar agente responsável
    if (ticket.assigneeId) {
      await this.notifyAgent(ticket, comment, user.name || email.fromName || email.from);
    }

    return { action: 'comment_added', ticket, comment };
  }

  async processAttachments(ticket, attachments, commentId = null, userInfo = null) {
    const uploadDir = path.join(process.cwd(), 'uploads', 'tickets', String(ticket.id));
    await fs.mkdir(uploadDir, { recursive: true });

    for (const attachment of attachments) {
      try {
        const originalName = attachment.filename || 'anexo';
        const contentBuffer = Buffer.isBuffer(attachment.content)
          ? attachment.content
          : Buffer.from(attachment.content || '');
        const sizeBytes = attachment.size || contentBuffer.length;

        const safety = isSafeAttachment(originalName, sizeBytes);
        if (!safety.safe) {
          logger.warn(`🛡️ Anexo rejeitado (${safety.reason}): ${originalName}`);
          continue;
        }

        const safeBasename = path.basename(originalName).replace(/[^a-zA-Z0-9._-]/g, '_');
        const filename = `${uuidv4()}-${safeBasename}`;
        const filepath = path.join(uploadDir, filename);

        await fs.writeFile(filepath, contentBuffer);

        await Attachment.create({
          filename,
          originalName,
          path: filepath,
          mimetype: attachment.contentType || 'application/octet-stream',
          size: sizeBytes,
          ticketId: ticket.id,
          commentId,
          uploadedByType: userInfo?.type || null,
          uploadedByOrgUserId: userInfo?.type === 'organization' ? userInfo.user.id : null,
          uploadedByClientUserId: userInfo?.type === 'client' ? userInfo.user.id : null,
        });

        logger.info(`📎 Anexo salvo do email: ${originalName} (${sizeBytes} bytes)`);
      } catch (error) {
        logger.error('Erro ao processar anexo de email:', error);
      }
    }
  }

  async sendAutoResponse(ticket, recipientEmail, { organizationId, organization, replyTo, inReplyTo } = {}) {
    try {
      const effectiveOrgId = organizationId || ticket.organizationId;
      const [tpl, ctx, resolvedReplyTo] = await Promise.all([
        resolveTenantEmailTemplate('auto_response', {
          organizationId: effectiveOrgId,
          organization,
        }),
        loadTicketEmailContext(ticket, { organization }),
        replyTo ? Promise.resolve(replyTo) : emailRouterService.getTicketReplyToAddress(ticket),
      ]);

      const orgName = ctx.organizationName;
      const primaryColor = ctx.primaryColor;
      const logoUrl = resolveOrganizationLogoUrl(ctx.logoUrl);
      const organizationHeader = logoUrl
        ? `<img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(orgName)}" style="max-height:34px;max-width:170px;display:block;border:0;" />`
        : escapeHtml(orgName);

      const portalUrl = (
        ticket.requesterType === 'client'
          ? (process.env.CLIENT_PORTAL_URL || 'https://tdesk-cliente.tatusolutions.com')
          : (process.env.ORGANIZATION_PORTAL_URL || 'https://tdesk-organizacao.tatusolutions.com')
      ).replace(/\/+$/, '');

      const domain = ctx.organization?.slug ? `${ctx.organization.slug}.tdesk.local` : (process.env.SYSTEM_DOMAIN || 't-desk.com');
      const generatedMessageId = `<auto-${ticket.ticketNumber}-${uuidv4()}@${domain}>`;

      const headers = {
        'Message-ID': generatedMessageId,
        'Auto-Submitted': 'auto-replied',
        'X-TDesk-Auto-Generated': 'true',
        'X-TDesk-Ticket-Number': ticket.ticketNumber,
        'X-TDesk-Ticket-ID': ticket.id,
      };
      if (inReplyTo) {
        headers['In-Reply-To'] = inReplyTo;
        headers['References'] = inReplyTo;
      }

      const statusMeta = formatTicketStatus(ticket.status);
      const priorityMeta = formatTicketPriority(ticket.priority);
      const unitDisplay = [ctx.directionName, ctx.departmentName, ctx.sectionName].filter(Boolean).join(' › ');
      const createdAtStr = formatEmailDate(ticket.createdAt || new Date(), ctx.timezone);

      const extraRows = [];
      if (unitDisplay) {
        extraRows.push(`<tr><td style="padding:9px 14px;width:130px;font-size:12px;font-weight:600;color:#6b7280;text-transform:uppercase;border-top:1px solid #e5e7eb;">Unidade</td><td style="padding:9px 14px;font-size:14px;color:#1f2937;border-top:1px solid #e5e7eb;">${escapeHtml(unitDisplay)}</td></tr>`);
      }
      if (createdAtStr) {
        extraRows.push(`<tr><td style="padding:9px 14px;width:130px;font-size:12px;font-weight:600;color:#6b7280;text-transform:uppercase;border-top:1px solid #e5e7eb;">Aberto em</td><td style="padding:9px 14px;font-size:14px;color:#1f2937;border-top:1px solid #e5e7eb;">${escapeHtml(createdAtStr)}</td></tr>`);
      }

      const subjectVars = {
        ticketNumber: ticket.ticketNumber,
        ticketId: ticket.id,
        subject: ticket.subject,
        status: statusMeta.label,
        priority: priorityMeta.label,
        requesterName: ctx.requesterName || 'Cliente',
        unitName: unitDisplay,
        createdAt: createdAtStr,
        organizationName: orgName,
      };
      const htmlVars = {
        ticketNumber: escapeHtml(ticket.ticketNumber),
        ticketId: ticket.id,
        subject: escapeHtml(ticket.subject),
        status: renderBadgePill(statusMeta.label, statusMeta),
        priority: renderBadgePill(priorityMeta.label, priorityMeta),
        requesterName: escapeHtml(ctx.requesterName || 'Cliente'),
        unitName: escapeHtml(unitDisplay),
        createdAt: escapeHtml(createdAtStr),
        organizationName: escapeHtml(orgName),
        organizationHeader,
        extraMetadataRows: extraRows.join(''),
        primaryColor,
        portalUrl,
      };

      await sendTenantEmail({
        organizationId: effectiveOrgId,
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        to: recipientEmail,
        replyTo: resolvedReplyTo || undefined,
        subject: renderEmailTemplate(tpl.subject, subjectVars),
        headers,
        html: renderEmailTemplate(tpl.html, htmlVars),
        text: `Recebemos a sua solicitação e criámos o ticket #${ticket.ticketNumber}: ${ticket.subject}.\nEstado: ${statusMeta.label} | Prioridade: ${priorityMeta.label}\nAcompanhe no portal: ${portalUrl}/tickets/${ticket.id}\n\nPode responder diretamente a este email para adicionar mais informações.`,
      });

      logger.info(`✉️ Auto-resposta enviada para: ${recipientEmail}`);
    } catch (error) {
      logger.error('Erro ao enviar auto-resposta:', error);
    }
  }

  async getAutoResponseTemplate() {
    try {
      const template = await EmailTemplate.findOne({
        where: { type: 'auto_response', active: true },
      });

      if (template?.content) {
        return template.content;
      }
    } catch (error) {
      logger.debug('Usando template padrão de auto-resposta:', error.message);
    }

    return `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: linear-gradient(135deg, #2563eb 0%, #4f46e5 100%); padding: 28px; border-radius: 10px 10px 0 0; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 24px;">Ticket Criado com Sucesso</h1>
        </div>
        <div style="background: #f8f9fa; padding: 28px; border-radius: 0 0 10px 10px;">
          <p style="font-size: 15px; color: #333; line-height: 1.6;">Olá,</p>
          <p style="font-size: 15px; color: #333; line-height: 1.6;">
            Recebemos a sua solicitação e criámos o ticket <strong style="color: #2563eb;">#{{ticketNumber}}</strong>.
          </p>
          <div style="background: white; border-left: 4px solid #2563eb; padding: 18px; margin: 18px 0; border-radius: 4px;">
            <p style="margin: 0 0 8px 0; color: #666; font-size: 13px;"><strong>Assunto:</strong></p>
            <p style="margin: 0 0 14px 0; color: #333; font-size: 15px;">{{subject}}</p>
            <p style="margin: 0 0 8px 0; color: #666; font-size: 13px;"><strong>Status:</strong></p>
            <p style="margin: 0; color: #333; font-size: 14px;">
              <span style="background: #dbeafe; color: #1d4ed8; padding: 4px 12px; border-radius: 16px;">{{status}}</span>
            </p>
          </div>
          <p style="font-size: 14px; color: #555; line-height: 1.6;">
            Para adicionar mais informações, basta responder diretamente a este email ou aceder ao portal:
          </p>
          <div style="text-align: center; margin: 24px 0;">
            <a href="{{portalUrl}}/tickets/{{ticketId}}" style="display: inline-block; padding: 12px 26px; background: #2563eb; color: white; text-decoration: none; border-radius: 6px; font-weight: bold;">
              Ver Ticket #{{ticketNumber}}
            </a>
          </div>
          <p style="font-size: 13px; color: #666; margin-top: 24px; padding-top: 16px; border-top: 1px solid #ddd;">
            Atenciosamente,<br>
            <strong>{{organizationName}}</strong>
          </p>
        </div>
      </div>
    `;
  }

  renderTemplate(template, variables) {
    let rendered = template;
    Object.keys(variables).forEach((key) => {
      const regex = new RegExp(`{{${key}}}`, 'g');
      rendered = rendered.replace(regex, variables[key] ?? '');
    });
    return rendered;
  }

  async notifyAgent(ticket, comment, senderName = 'Cliente') {
    try {
      const agent = await OrganizationUser.findByPk(ticket.assigneeId, {
        attributes: ['id', 'name', 'email'],
      });
      if (!agent || !agent.email) return;

      const orgPortalUrl = (process.env.ORGANIZATION_PORTAL_URL || 'https://tdesk-organizacao.tatusolutions.com').replace(/\/+$/, '');
      const ticketUrl = `${orgPortalUrl}/tickets/${ticket.id}`;
      const [replyTo, ctx] = await Promise.all([
        emailRouterService.getTicketReplyToAddress(ticket),
        loadTicketEmailContext(ticket),
      ]);

      const messageBlock = buildMessageBlockHtml({
        authorName: senderName,
        authorRole: 'Resposta por Email',
        timestamp: comment.createdAt || new Date(),
        content: comment.content || '',
        accentColor: ctx.primaryColor,
        timezone: ctx.timezone,
      });

      const metadataHtml = buildTicketMetadataCardHtml(ticket, {
        ...ctx,
        assigneeName: ctx.assigneeName || agent.name,
      });

      const html = renderEnterpriseEmail({
        preheader: `${senderName} respondeu ao ticket #${ticket.ticketNumber}: ${String(comment.content || '').slice(0, 90)}`,
        organizationName: ctx.organizationName,
        logoUrl: ctx.logoUrl,
        primaryColor: ctx.primaryColor,
        badgeText: 'Nova Resposta',
        badgeTone: 'primary',
        title: `Nova resposta no Ticket #${ticket.ticketNumber}`,
        subtitle: ticket.subject || '',
        greeting: `Olá <strong>${escapeHtml(agent.name)}</strong>,`,
        introHtml: `<strong>${escapeHtml(senderName)}</strong> enviou uma nova resposta por email no ticket atribuído a si.`,
        bodyHtml: messageBlock,
        ticketMetadataHtml: metadataHtml,
        ctaLabel: `Responder no Portal (#${ticket.ticketNumber})`,
        ctaUrl: ticketUrl,
        canReplyByEmail: Boolean(replyTo),
        replyToAddress: replyTo || '',
        showReplyAboveLine: Boolean(replyTo),
        footerReason: 'Recebeu este email porque é o técnico responsável por este ticket.',
      });

      await sendTenantEmail({
        organizationId: ticket.organizationId,
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        to: agent.email,
        replyTo: replyTo || undefined,
        subject: `[#${ticket.ticketNumber}] Nova resposta de ${senderName} — ${ticket.subject || 'Ticket'}`,
        headers: {
          'X-TDesk-Auto-Generated': 'true',
          'X-TDesk-Ticket-Number': ticket.ticketNumber,
        },
        html,
        text: `Nova resposta no ticket #${ticket.ticketNumber} (${ticket.subject}) de ${senderName}:\n\n${comment.content}\n\nAbrir ticket no portal: ${ticketUrl}`,
      });
    } catch (error) {
      logger.error('Erro ao notificar agente sobre resposta de email:', error);
    }
  }

  async sendTicketUpdate(ticket, updates = {}, recipientEmail, options = {}) {
    try {
      const isSlaEvent = Boolean(updates?.slaViolation || updates?.slaWarning);
      const recipientType = options.recipientType || (isSlaEvent ? 'organization' : 'client');

      const [replyTo, ctx] = await Promise.all([
        emailRouterService.getTicketReplyToAddress(ticket),
        loadTicketEmailContext(ticket, { organization: options.organization || null }),
      ]);

      const renderContext = {
        ...ctx,
        recipientType,
        recipientName: options.recipientName || '',
        replyTo: replyTo || '',
      };

      const built = this.buildTicketUpdateEmailData(ticket, updates, renderContext);

      let html = built.html;
      let subject = built.subject;

      // Respeitar template customizado pelo tenant/provider quando configurado no painel
      const tplKey = isSlaEvent ? 'sla_alert' : 'ticket_update';
      try {
        const tpl = await resolveTenantEmailTemplate(tplKey, {
          organizationId: ticket.organizationId,
          organization: ctx.organization,
        });
        if (tpl && tpl.source !== 'default') {
          const logoUrl = resolveOrganizationLogoUrl(ctx.logoUrl);
          const organizationHeader = logoUrl
            ? `<img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(ctx.organizationName)}" style="max-height:34px;max-width:170px;display:block;border:0;" />`
            : escapeHtml(ctx.organizationName);
          subject = renderEmailTemplate(tpl.subject, built.templateSubjectVars);
          html = renderEmailTemplate(tpl.html, {
            ...built.templateHtmlVars,
            organizationHeader,
          });
        }
      } catch {
        // Fallback seguro para o layout corporativo gerado
      }

      await sendTenantEmail({
        organizationId: ticket.organizationId,
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        to: recipientEmail,
        replyTo: replyTo || undefined,
        subject,
        headers: {
          'X-TDesk-Auto-Generated': 'true',
          'X-TDesk-Ticket-Number': ticket.ticketNumber,
          ...(isSlaEvent ? { 'X-Priority': updates?.slaViolation ? '1 (Highest)' : '2 (High)' } : {}),
        },
        html,
        text: built.text,
      });
      logger.info(`📧 Notificação de atualização enviada para: ${recipientEmail}`);
    } catch (error) {
      logger.error('Erro ao enviar atualização de ticket:', error);
    }
  }

  buildTicketUpdateEmailData(ticket, updates = {}, context = {}) {
    const isViolation = Boolean(updates?.slaViolation);
    const isWarning = Boolean(updates?.slaWarning);
    const isSlaEvent = isViolation || isWarning;

    const recipientType = context.recipientType || (isSlaEvent ? 'organization' : 'client');
    const portalUrl = (
      recipientType === 'organization'
        ? (process.env.ORGANIZATION_PORTAL_URL || 'https://tdesk-organizacao.tatusolutions.com')
        : (process.env.CLIENT_PORTAL_URL || process.env.ORGANIZATION_PORTAL_URL || 'https://tdesk-cliente.tatusolutions.com')
    ).replace(/\/+$/, '');
    const ticketUrl = `${portalUrl}/tickets/${ticket.id}`;

    const orgName = context.organizationName || process.env.SYSTEM_NAME || 'T-Desk';
    const primaryColor = sanitizeBrandColor(context.primaryColor);
    const timezone = context.timezone || 'Africa/Luanda';
    const statusMeta = formatTicketStatus(updates.status || ticket.status);
    const priorityMeta = formatTicketPriority(updates.priority || ticket.priority);
    const ticketSubject = ticket.subject || 'Sem assunto';

    let subject = `[#${ticket.ticketNumber}] Atualização: ${ticketSubject}`;
    let badgeText = 'Atualização';
    let badgeTone = 'info';
    let title = `Atualização do Ticket #${ticket.ticketNumber}`;
    let preheader = `O ticket #${ticket.ticketNumber} (${ticketSubject}) foi atualizado.`;
    let introHtml = isSlaEvent
      ? 'O monitor automático de SLA detetou um evento que requer a atenção da equipa:'
      : 'Houve uma nova atualização no seu ticket:';
    let highlightHtml = '';
    let slaTitle = '';
    let slaSummary = '';
    let slaBadgeBg = '#fef3c7';
    let slaBadgeColor = '#92400e';
    let slaBadgeText = 'SLA';
    const textLines = [];

    if (isViolation) {
      const metricType = updates.slaViolation.type === 'response' ? 'response' : 'resolution';
      const metricLabel = metricType === 'response' ? '1ª Resposta' : 'Resolução';
      const violatedAtStr = formatEmailDate(updates.slaViolation.violatedAt || new Date(), timezone);
      slaTitle = `🚨 SLA Violado (${metricLabel})`;
      slaSummary = `SLA de ${metricLabel} violado no ticket #${ticket.ticketNumber} (${ticketSubject}) • Prioridade: ${priorityMeta.label}`;
      slaBadgeBg = '#fee2e2';
      slaBadgeColor = '#991b1b';
      slaBadgeText = 'SLA Violado';

      subject = `[#${ticket.ticketNumber}] ${slaTitle} — ${ticketSubject}`;
      badgeText = 'SLA Violado';
      badgeTone = 'danger';
      title = `SLA Violado — ${metricLabel}`;
      preheader = slaSummary;
      highlightHtml = buildSlaHighlightHtml({
        mode: 'violation',
        type: metricType,
        percentage: 100,
        violatedAt: updates.slaViolation.violatedAt,
        timezone,
      });
      textLines.push(`ALERTA CRÍTICO: SLA de ${metricLabel} violado em ${violatedAtStr || 'agora'}.`);
    } else if (isWarning) {
      const metricType = updates.slaWarning.type === 'response' ? 'response' : 'resolution';
      const metricLabel = metricType === 'response' ? '1ª Resposta' : 'Resolução';
      const pct = Math.round(Number(updates.slaWarning.percentage) || 75);
      const remainingText =
        typeof updates.slaWarning.timeRemaining === 'number'
          ? formatDurationMinutes(updates.slaWarning.timeRemaining)
          : String(updates.slaWarning.timeRemaining || '').trim();

      slaTitle = `⚠️ Aviso de SLA ${pct}% (${metricLabel})`;
      slaSummary = `SLA de ${metricLabel} em ${pct}%${remainingText ? ` (restam ${remainingText})` : ''} • Prioridade: ${priorityMeta.label}`;
      slaBadgeBg = pct >= 90 ? '#ffedd5' : '#fef3c7';
      slaBadgeColor = pct >= 90 ? '#9a3412' : '#92400e';
      slaBadgeText = `SLA ${pct}%`;

      subject = `[#${ticket.ticketNumber}] ${slaTitle} — ${ticketSubject}`;
      badgeText = `SLA ${pct}%`;
      badgeTone = pct >= 90 ? 'orange' : 'warning';
      title = `Aviso de SLA (${pct}%) — ${metricLabel}`;
      preheader = slaSummary;
      highlightHtml = buildSlaHighlightHtml({
        mode: 'warning',
        type: metricType,
        percentage: pct,
        timeRemaining: updates.slaWarning.timeRemaining,
        timezone,
      });
      textLines.push(`AVISO SLA: ${pct}% do prazo de ${metricLabel} consumido.${remainingText ? ` Tempo restante: ${remainingText}.` : ''}`);
    }

    const changes = [];
    if (updates.status) {
      const nextStatus = formatTicketStatus(updates.status);
      const prevStatus = updates.previousStatus ? formatTicketStatus(updates.previousStatus) : null;
      changes.push({
        label: 'Estado',
        fromHtml: prevStatus ? renderBadgePill(prevStatus.label, prevStatus) : '',
        toHtml: renderBadgePill(nextStatus.label, nextStatus),
      });
      textLines.push(`Estado alterado para: ${nextStatus.label}`);
      if (!isSlaEvent) {
        subject = `[#${ticket.ticketNumber}] Estado: ${nextStatus.label} — ${ticketSubject}`;
        preheader = `Estado atualizado para ${nextStatus.label} no ticket #${ticket.ticketNumber} (${ticketSubject}).`;
      }
    }
    if (updates.priority) {
      const nextPriority = formatTicketPriority(updates.priority);
      const prevPriority = updates.previousPriority ? formatTicketPriority(updates.previousPriority) : null;
      changes.push({
        label: 'Prioridade',
        fromHtml: prevPriority ? renderBadgePill(prevPriority.label, prevPriority) : '',
        toHtml: renderBadgePill(nextPriority.label, nextPriority),
      });
      textLines.push(`Prioridade alterada para: ${nextPriority.label}`);
    }
    if (updates.assignee) {
      changes.push({
        label: 'Responsável',
        to: updates.assignee,
      });
      textLines.push(`Atribuído para: ${updates.assignee}`);
    }

    const changesHtml = buildChangesListHtml(changes);
    const commentHtml = updates.comment
      ? buildMessageBlockHtml({
          authorName: updates.commentAuthor || '',
          content: updates.comment,
          accentColor: primaryColor,
          timezone,
        })
      : '';
    if (updates.comment) {
      textLines.push(`Comentário: ${updates.comment}`);
    }

    const metadataCardHtml = buildTicketMetadataCardHtml(ticket, {
      ...context,
      showUnassigned: recipientType === 'organization',
    });

    const canReplyByEmail = !isSlaEvent && Boolean(context.replyTo);
    const html = renderEnterpriseEmail({
      preheader,
      organizationName: orgName,
      logoUrl: context.logoUrl || null,
      primaryColor,
      badgeText,
      badgeTone,
      title,
      subtitle: `Ticket #${ticket.ticketNumber} — ${ticketSubject}`,
      greeting: context.recipientName ? `Olá <strong>${escapeHtml(context.recipientName)}</strong>,` : '',
      introHtml,
      highlightHtml: `${highlightHtml}${changesHtml}`,
      bodyHtml: commentHtml,
      ticketMetadataHtml: metadataCardHtml,
      ctaLabel: recipientType === 'organization' ? `Abrir Ticket #${ticket.ticketNumber} no Portal` : `Ver Ticket #${ticket.ticketNumber}`,
      ctaUrl: ticketUrl,
      canReplyByEmail,
      replyToAddress: context.replyTo || '',
      showReplyAboveLine: canReplyByEmail,
      footerReason: isSlaEvent
        ? 'Alerta automático do monitor de SLA para a equipa de suporte e gestão.'
        : 'Recebeu este email porque está associado a este ticket.',
    });

    const text = [
      `Ticket #${ticket.ticketNumber} — ${ticketSubject}`,
      `Estado: ${statusMeta.label} | Prioridade: ${priorityMeta.label}`,
      '',
      ...textLines,
      '',
      `Abrir ticket: ${ticketUrl}`,
    ].join('\n');

    return {
      subject,
      html,
      text,
      ticketUrl,
      templateSubjectVars: {
        ticketNumber: ticket.ticketNumber,
        subject: ticketSubject,
        slaTitle,
        status: statusMeta.label,
        priority: priorityMeta.label,
        organizationName: orgName,
      },
      templateHtmlVars: {
        ticketNumber: escapeHtml(ticket.ticketNumber),
        subject: escapeHtml(ticketSubject),
        slaTitle: escapeHtml(slaTitle),
        slaSummary: escapeHtml(slaSummary),
        slaBadgeBg,
        slaBadgeColor,
        slaBadgeText: escapeHtml(slaBadgeText),
        slaHighlightHtml: highlightHtml,
        changesHtml,
        commentHtml,
        metadataCardHtml,
        status: renderBadgePill(statusMeta.label, statusMeta),
        priority: renderBadgePill(priorityMeta.label, priorityMeta),
        organizationName: escapeHtml(orgName),
        primaryColor,
        ticketUrl,
      },
    };
  }

  renderUpdateTemplate(ticket, updates = {}, context = {}) {
    return this.buildTicketUpdateEmailData(ticket, updates, context).html;
  }

  async cleanup() {
    if (this.processedEmails.size > 1000) {
      const entries = Array.from(this.processedEmails);
      this.processedEmails = new Set(entries.slice(-500));
    }
  }

  async stop() {
    if (this.emailCheckInterval) {
      clearInterval(this.emailCheckInterval);
      this.emailCheckInterval = null;
    }

    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }

    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }

    if (this.connection) {
      try {
        await this.connection.end();
        logger.info('📧 Conexão IMAP encerrada');
      } catch (error) {
        logger.error('Erro ao encerrar conexão IMAP:', error.message);
      }
      this.connection = null;
    }
  }
}

export default new EmailProcessor();
