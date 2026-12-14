import { Organization } from '../models/index.js';
import {
  VALID_CHANNEL_TYPES,
  VALID_OMNICHANNEL_EVENTS,
  isSafeOutboundWebhookUrl,
  sanitizeChannelForClient,
  buildStoredChannel,
  sendToOmnichannel
} from './omnichannelService.js';
import logger from '../../config/logger.js';

const getOrgAndChannels = async (organizationId) => {
  const org = await Organization.findByPk(organizationId);
  if (!org) return { org: null, channels: [] };
  const channels = Array.isArray(org.settings?.omnichannelChannels)
    ? [...org.settings.omnichannelChannels]
    : [];
  return { org, channels };
};

const persistChannels = async (org, channels) => {
  const nextSettings = org.settings && typeof org.settings === 'object'
    ? { ...org.settings }
    : {};
  nextSettings.omnichannelChannels = channels;
  org.settings = nextSettings;
  org.changed('settings', true);
  await org.save();
};

// GET /api/settings/omnichannel
export const getOmnichannelChannels = async (req, res, next) => {
  try {
    const organizationId = req.context?.organizationId || req.user.organizationId;
    const { org, channels } = await getOrgAndChannels(organizationId);
    if (!org) return res.status(404).json({ success: false, error: 'Organização não encontrada' });

    res.json({
      success: true,
      channels: channels.map(sanitizeChannelForClient),
      supportedTypes: VALID_CHANNEL_TYPES,
      supportedEvents: VALID_OMNICHANNEL_EVENTS
    });
  } catch (error) {
    logger.error('Erro ao listar canais Omnichannel:', error);
    next(error);
  }
};

// POST /api/settings/omnichannel
export const createOmnichannelChannel = async (req, res, next) => {
  try {
    const organizationId = req.context?.organizationId || req.user.organizationId;
    const { org, channels } = await getOrgAndChannels(organizationId);
    if (!org) return res.status(404).json({ success: false, error: 'Organização não encontrada' });

    const body = req.body || {};
    if (!body.name || !String(body.name).trim()) {
      return res.status(400).json({ success: false, error: 'Nome do canal é obrigatório' });
    }
    if (!VALID_CHANNEL_TYPES.includes(body.type)) {
      return res.status(400).json({ success: false, error: 'Tipo de canal inválido (slack, teams, whatsapp, webhook)' });
    }
    if (!body.webhookUrl || !isSafeOutboundWebhookUrl(body.webhookUrl)) {
      return res.status(400).json({
        success: false,
        error: 'Informe uma URL HTTPS/HTTP pública válida para o webhook do canal'
      });
    }

    const stored = buildStoredChannel({}, body);
    channels.push(stored);
    await persistChannels(org, channels);

    res.status(201).json({
      success: true,
      channel: sanitizeChannelForClient(stored)
    });
  } catch (error) {
    logger.error('Erro ao criar canal Omnichannel:', error);
    next(error);
  }
};

// PUT /api/settings/omnichannel/:channelId
export const updateOmnichannelChannel = async (req, res, next) => {
  try {
    const organizationId = req.context?.organizationId || req.user.organizationId;
    const { channelId } = req.params;
    const { org, channels } = await getOrgAndChannels(organizationId);
    if (!org) return res.status(404).json({ success: false, error: 'Organização não encontrada' });

    const idx = channels.findIndex((c) => c.id === channelId);
    if (idx === -1) return res.status(404).json({ success: false, error: 'Canal não encontrado' });

    const body = req.body || {};
    if (body.webhookUrl && !isSafeOutboundWebhookUrl(body.webhookUrl)) {
      return res.status(400).json({
        success: false,
        error: 'URL de webhook inválida ou bloqueada por segurança'
      });
    }

    const updated = buildStoredChannel(channels[idx], body);
    channels[idx] = updated;
    await persistChannels(org, channels);

    res.json({
      success: true,
      channel: sanitizeChannelForClient(updated)
    });
  } catch (error) {
    logger.error('Erro ao atualizar canal Omnichannel:', error);
    next(error);
  }
};

// DELETE /api/settings/omnichannel/:channelId
export const deleteOmnichannelChannel = async (req, res, next) => {
  try {
    const organizationId = req.context?.organizationId || req.user.organizationId;
    const { channelId } = req.params;
    const { org, channels } = await getOrgAndChannels(organizationId);
    if (!org) return res.status(404).json({ success: false, error: 'Organização não encontrada' });

    const nextChannels = channels.filter((c) => c.id !== channelId);
    if (nextChannels.length === channels.length) {
      return res.status(404).json({ success: false, error: 'Canal não encontrado' });
    }

    await persistChannels(org, nextChannels);
    res.json({ success: true, message: 'Canal Omnichannel removido com sucesso' });
  } catch (error) {
    logger.error('Erro ao remover canal Omnichannel:', error);
    next(error);
  }
};

// POST /api/settings/omnichannel/:channelId/test
export const testOmnichannelChannel = async (req, res, next) => {
  try {
    const organizationId = req.context?.organizationId || req.user.organizationId;
    const { channelId } = req.params;
    const { org, channels } = await getOrgAndChannels(organizationId);
    if (!org) return res.status(404).json({ success: false, error: 'Organização não encontrada' });

    const idx = channels.findIndex((c) => c.id === channelId);
    if (idx === -1) return res.status(404).json({ success: false, error: 'Canal não encontrado' });

    try {
      const result = await sendToOmnichannel(channels[idx], 'omnichannel.test', {
        Organização: org.name,
        Canal: channels[idx].name,
        Mensagem: 'Ligação Omnichannel T-Desk validada com sucesso!'
      });
      channels[idx].lastSuccessAt = new Date().toISOString();
      channels[idx].lastError = null;
      await persistChannels(org, channels);

      return res.json({
        success: true,
        status: result.status,
        message: 'Mensagem de teste enviada com sucesso!'
      });
    } catch (sendErr) {
      channels[idx].lastError = String(sendErr.message || 'Erro no teste').slice(0, 300);
      await persistChannels(org, channels);
      return res.status(400).json({
        success: false,
        error: `Falha ao contactar endpoint do canal: ${sendErr.message}`
      });
    }
  } catch (error) {
    logger.error('Erro ao testar canal Omnichannel:', error);
    next(error);
  }
};

export default {
  getOmnichannelChannels,
  createOmnichannelChannel,
  updateOmnichannelChannel,
  deleteOmnichannelChannel,
  testOmnichannelChannel
};
