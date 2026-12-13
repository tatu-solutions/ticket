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
      const primaryColor = organization?.primaryColor || '#2563eb';
      const portalUrl = process.env.CLIENT_PORTAL_URL || process.env.ORGANIZATION_PORTAL_URL || 'https://tdesk-cliente.tatusolutions.com';
      const tpl = await resolveTenantEmailTemplate('user_not_registered', { organizationId, organization });
      const vars = { recipientEmail, originalSubject, organizationName: orgName, primaryColor, portalUrl };

      await sendTenantEmail({
        organizationId,
        to: recipientEmail,
        subject: renderEmailTemplate(tpl.subject, vars),
        headers: {
          'Auto-Submitted': 'auto-replied',
          'X-TDesk-Auto-Generated': 'true',
        },
        html: renderEmailTemplate(tpl.html, vars),
        text: `Olá, recebemos o seu email "${originalSubject}", mas o endereço ${recipientEmail} não está registado em ${orgName}. Contacte o administrador para solicitar acesso.`,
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
      const tpl = await resolveTenantEmailTemplate('auto_response', {
        organizationId: effectiveOrgId,
        organization,
      });
      const orgName = organization?.name || process.env.SYSTEM_NAME || 'T-Desk';
      const primaryColor = organization?.primaryColor || '#2563eb';
      const portalUrl =
        ticket.requesterType === 'client'
          ? (process.env.CLIENT_PORTAL_URL || 'https://tdesk-cliente.tatusolutions.com')
          : (process.env.ORGANIZATION_PORTAL_URL || 'https://tdesk-organizacao.tatusolutions.com');

      const domain = organization?.slug ? `${organization.slug}.tdesk.local` : (process.env.SYSTEM_DOMAIN || 't-desk.com');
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

      const resolvedReplyTo = replyTo || (await emailRouterService.getTicketReplyToAddress(ticket)) || undefined;
      const vars = {
        ticketNumber: ticket.ticketNumber,
        ticketId: ticket.id,
        subject: ticket.subject,
        status: ticket.status,
        organizationName: orgName,
        primaryColor,
        portalUrl: portalUrl.replace(/\/+$/, ''),
      };

      await sendTenantEmail({
        organizationId: effectiveOrgId,
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        to: recipientEmail,
        replyTo: resolvedReplyTo,
        subject: renderEmailTemplate(tpl.subject, vars),
        headers,
        html: renderEmailTemplate(tpl.html, vars),
        text: `Recebemos a sua solicitação e criámos o ticket #${ticket.ticketNumber}: ${ticket.subject}. Pode responder diretamente a este email para adicionar mais informações.`,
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
      const replyTo = (await emailRouterService.getTicketReplyToAddress(ticket)) || undefined;

      await sendTenantEmail({
        organizationId: ticket.organizationId,
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        to: agent.email,
        replyTo,
        subject: `[#${ticket.ticketNumber}] Nova resposta por email`,
        headers: {
          'X-TDesk-Auto-Generated': 'true',
          'X-TDesk-Ticket-Number': ticket.ticketNumber,
        },
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h3 style="color: #2563eb;">Nova resposta no ticket #${escapeHtml(ticket.ticketNumber)}</h3>
            <p><strong>Assunto:</strong> ${escapeHtml(ticket.subject)}</p>
            <p><strong>Remetente:</strong> ${escapeHtml(senderName)}</p>
            <blockquote style="border-left: 3px solid #2563eb; padding-left: 12px; margin: 16px 0; color: #374151;">
              ${formatSafeHtmlText(comment.content || '')}
            </blockquote>
            <p><a href="${orgPortalUrl}/tickets/${ticket.id}" style="display: inline-block; padding: 10px 18px; background: #2563eb; color: #fff; text-decoration: none; border-radius: 6px;">Abrir Ticket no Portal</a></p>
          </div>
        `,
        text: `Nova resposta no ticket #${ticket.ticketNumber} de ${senderName}:\n\n${comment.content}\n\nVer ticket: ${orgPortalUrl}/tickets/${ticket.id}`,
      });
    } catch (error) {
      logger.error('Erro ao notificar agente sobre resposta de email:', error);
    }
  }

  async sendTicketUpdate(ticket, updates, recipientEmail) {
    try {
      const replyTo = (await emailRouterService.getTicketReplyToAddress(ticket)) || undefined;
      await sendTenantEmail({
        organizationId: ticket.organizationId,
        to: recipientEmail,
        replyTo,
        subject: `[#${ticket.ticketNumber}] Atualização do ticket`,
        headers: {
          'X-TDesk-Auto-Generated': 'true',
          'X-TDesk-Ticket-Number': ticket.ticketNumber,
        },
        html: this.renderUpdateTemplate(ticket, updates),
      });
      logger.info(`📧 Notificação de atualização enviada para: ${recipientEmail}`);
    } catch (error) {
      logger.error('Erro ao enviar atualização de ticket:', error);
    }
  }

  renderUpdateTemplate(ticket, updates) {
    let updatesList = '';

    if (updates.status) {
      updatesList += `<li>Status alterado para: <strong>${escapeHtml(updates.status)}</strong></li>`;
    }
    if (updates.priority) {
      updatesList += `<li>Prioridade alterada para: <strong>${escapeHtml(updates.priority)}</strong></li>`;
    }
    if (updates.assignee) {
      updatesList += `<li>Atribuído para: <strong>${escapeHtml(updates.assignee)}</strong></li>`;
    }
    if (updates.comment) {
      updatesList += `<li>Novo comentário adicionado</li>`;
    }

    const portalUrl = (process.env.CLIENT_PORTAL_URL || process.env.ORGANIZATION_PORTAL_URL || 'https://tdesk-cliente.tatusolutions.com').replace(/\/+$/, '');

    return `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #2563eb;">Atualização do Ticket #${escapeHtml(ticket.ticketNumber)}</h2>
        <p>O seu ticket foi atualizado:</p>
        <ul>${updatesList}</ul>
        ${updates.comment ? `
          <div style="background-color: #f3f4f6; padding: 15px; border-radius: 5px; margin-top: 20px;">
            <strong>Comentário:</strong>
            <p>${formatSafeHtmlText(updates.comment)}</p>
          </div>
        ` : ''}
        <p style="margin-top: 24px;">
          <a href="${portalUrl}/tickets/${ticket.id}" style="display: inline-block; padding: 10px 20px; background-color: #2563eb; color: white; text-decoration: none; border-radius: 5px;">Ver Ticket</a>
        </p>
      </div>
    `;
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
