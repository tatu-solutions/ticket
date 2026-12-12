import crypto from 'crypto';
import { Organization } from '../models/index.js';
import emailProcessor from '../../services/emailProcessor.js';
import { normalizeInboundWebhookPayload } from '../../utils/emailInboundUtils.js';
import logger from '../../config/logger.js';

const safeCompare = (a, b) => {
  if (!a || !b) return false;
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

/**
 * POST /api/webhooks/email/inbound/:orgSlug/:secret
 * Recebe emails via Webhook HTTPS (Resend Inbound, Brevo Inbound, Cloudflare Email Workers, Mailgun, etc.)
 * e encaminha para processamento multi-tenant de tickets/comentários.
 */
export const handleInboundEmailWebhook = async (req, res) => {
  try {
    const { orgSlug, secret } = req.params;

    const organization = await Organization.findOne({
      where: { slug: orgSlug, isActive: true },
      attributes: ['id', 'name', 'slug', 'email', 'settings'],
    });

    if (!organization) {
      return res.status(404).json({ success: false, error: 'Organização não encontrada' });
    }

    const emailConfig = organization.settings?.email || {};

    if (!emailConfig.webhookSecret || !safeCompare(secret, emailConfig.webhookSecret)) {
      logger.warn(`Tentativa de webhook inbound com segredo inválido para org=${orgSlug}`);
      return res.status(401).json({ success: false, error: 'Segredo de webhook inválido' });
    }

    if (!emailConfig.inboundEnabled) {
      return res.status(200).json({
        success: true,
        ignored: true,
        reason: 'inbound_disabled',
      });
    }

    if (emailConfig.inboundMode === 'imap') {
      return res.status(200).json({
        success: true,
        ignored: true,
        reason: 'webhook_mode_disabled',
      });
    }

    const normalizedEmail = normalizeInboundWebhookPayload(req.body);

    if (!normalizedEmail.from) {
      return res.status(400).json({
        success: false,
        error: 'Payload de email inválido: remetente (from) ausente',
      });
    }

    const outcome = await emailProcessor.processIncomingEmail(normalizedEmail, {
      organizationId: organization.id,
      emailConfig,
      organization,
    });

    return res.status(200).json({
      success: true,
      organization: organization.slug,
      action: outcome?.action || 'processed',
      ticketNumber: outcome?.ticket?.ticketNumber || null,
      ticketId: outcome?.ticket?.id || null,
      reason: outcome?.reason || null,
    });
  } catch (error) {
    logger.error('Erro no webhook inbound de email:', error);
    return res.status(500).json({
      success: false,
      error: 'Erro ao processar email recebido',
      message: error.message,
    });
  }
};

export default {
  handleInboundEmailWebhook,
};
