import { Subscription, Plan, Organization, OrganizationUser, Notification } from '../modules/models/index.js';
import { Op } from 'sequelize';
import logger from '../config/logger.js';
import { sendEmail } from '../config/email.js';
import { renderEnterpriseEmail } from './emailLayoutBuilder.js';
import { escapeHtml } from '../utils/emailInboundUtils.js';

const getOrgPortalBaseUrl = () =>
  (process.env.ORGANIZATION_PORTAL_URL || process.env.FRONTEND_URL || 'https://tdesk-organizacao.tatusolutions.com').replace(/\/+$/, '');

/**
 * Verificar subscrições expirando e criar notificações
 */
export const checkExpiringSubscriptions = async () => {
  try {
    logger.info('🔍 Verificando subscrições expirando...');

    const now = new Date();
    const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const in3Days = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
    const in1Day = new Date(now.getTime() + 1 * 24 * 60 * 60 * 1000);

    // 1. Verificar trials expirando
    await checkExpiringTrials(now, in7Days, in3Days, in1Day);

    // 2. Verificar subscrições ativas expirando
    await checkExpiringActiveSubscriptions(now, in7Days, in3Days, in1Day);

    // 3. Verificar subscrições já expiradas
    await checkExpiredSubscriptions(now);

    logger.info('✅ Verificação de subscrições concluída');
  } catch (error) {
    logger.error('❌ Erro ao verificar subscrições expirando:', error);
    throw error;
  }
};

/**
 * Verificar trials expirando
 */
const checkExpiringTrials = async (now, in7Days, in3Days, in1Day) => {
  const expiringTrials = await Subscription.findAll({
    where: {
      status: 'trial',
      trialEndsAt: {
        [Op.between]: [now, in7Days]
      }
    },
    include: [
      { model: Organization, as: 'organization' },
      { model: Plan, as: 'plan' }
    ]
  });

  logger.info(`📊 Encontrados ${expiringTrials.length} trials expirando`);

  for (const subscription of expiringTrials) {
    const trialEnd = new Date(subscription.trialEndsAt);
    const daysRemaining = Math.ceil((trialEnd - now) / (1000 * 60 * 60 * 24));

    // Notificar apenas em marcos específicos: 7, 3, 1 dia
    if (daysRemaining === 7 || daysRemaining === 3 || daysRemaining === 1) {
      await createTrialExpiringNotification(subscription, daysRemaining);
      await sendTrialExpiringEmail(subscription, daysRemaining);
    }
  }
};

/**
 * Verificar subscrições ativas expirando
 */
const checkExpiringActiveSubscriptions = async (now, in7Days, in3Days, in1Day) => {
  const expiringSubscriptions = await Subscription.findAll({
    where: {
      status: 'active',
      currentPeriodEnd: {
        [Op.between]: [now, in7Days]
      }
    },
    include: [
      { model: Organization, as: 'organization' },
      { model: Plan, as: 'plan' }
    ]
  });

  logger.info(`📊 Encontradas ${expiringSubscriptions.length} subscrições ativas expirando`);

  for (const subscription of expiringSubscriptions) {
    const periodEnd = new Date(subscription.currentPeriodEnd);
    const daysRemaining = Math.ceil((periodEnd - now) / (1000 * 60 * 60 * 24));

    // Notificar em marcos específicos: 7, 3, 1 dia
    if (daysRemaining === 7 || daysRemaining === 3 || daysRemaining === 1) {
      await createSubscriptionRenewalNotification(subscription, daysRemaining);
      await sendSubscriptionRenewalEmail(subscription, daysRemaining);
    }
  }
};

/**
 * Verificar subscrições já expiradas
 */
const checkExpiredSubscriptions = async (now) => {
  // Trials expirados
  const expiredTrials = await Subscription.findAll({
    where: {
      status: 'trial',
      trialEndsAt: {
        [Op.lt]: now
      }
    },
    include: [
      { model: Organization, as: 'organization' },
      { model: Plan, as: 'plan' }
    ]
  });

  logger.info(`📊 Encontrados ${expiredTrials.length} trials expirados`);

  for (const subscription of expiredTrials) {
    // Atualizar status para suspended
    await subscription.update({ status: 'suspended' });
    await createTrialExpiredNotification(subscription);
    await sendTrialExpiredEmail(subscription);
  }

  // Subscrições ativas expiradas
  const expiredSubscriptions = await Subscription.findAll({
    where: {
      status: 'active',
      currentPeriodEnd: {
        [Op.lt]: now
      }
    },
    include: [
      { model: Organization, as: 'organization' },
      { model: Plan, as: 'plan' }
    ]
  });

  logger.info(`📊 Encontradas ${expiredSubscriptions.length} subscrições expiradas`);

  for (const subscription of expiredSubscriptions) {
    // Atualizar status para past_due
    await subscription.update({ status: 'past_due' });
    await createSubscriptionExpiredNotification(subscription);
    await sendSubscriptionExpiredEmail(subscription);
  }
};

/**
 * Criar notificação de trial expirando
 */
const createTrialExpiringNotification = async (subscription, daysRemaining) => {
  const admins = await getOrganizationAdmins(subscription.organizationId);

  const priority = daysRemaining <= 3 ? 'high' : 'normal';
  const title = daysRemaining === 1
    ? 'Trial expira amanhã!'
    : `Trial expira em ${daysRemaining} dias`;
  const message = `Seu período de trial expira em ${daysRemaining} ${daysRemaining === 1 ? 'dia' : 'dias'}. Escolha um plano para continuar usando o sistema.`;

  for (const admin of admins) {
    await Notification.create({
      organizationId: subscription.organizationId,
      recipientId: admin.id,
      recipientType: 'organization',
      type: 'ticket_updated',
      title,
      message,
      link: '/subscription',
      priority,
      data: {
        category: 'subscription_expiring',
        subscriptionId: subscription.id,
        daysRemaining,
        actionUrl: '/subscription'
      }
    }).catch((err) => logger.warn('Falha ao criar notificação de trial:', err.message));
  }

  logger.info(`✅ Notificação criada: Trial expirando em ${daysRemaining} dias - ${subscription.organization.name}`);
};

/**
 * Criar notificação de renovação de subscrição
 */
const createSubscriptionRenewalNotification = async (subscription, daysRemaining) => {
  const admins = await getOrganizationAdmins(subscription.organizationId);

  const title = daysRemaining === 1
    ? 'Renovação amanhã'
    : `Renovação em ${daysRemaining} dias`;
  const message = `Sua subscrição será renovada em ${daysRemaining} ${daysRemaining === 1 ? 'dia' : 'dias'}. Valor: ${subscription.plan.currency} ${subscription.plan.monthlyPrice}`;

  for (const admin of admins) {
    await Notification.create({
      organizationId: subscription.organizationId,
      recipientId: admin.id,
      recipientType: 'organization',
      type: 'ticket_updated',
      title,
      message,
      link: '/subscription',
      priority: 'normal',
      data: {
        category: 'subscription_renewal',
        subscriptionId: subscription.id,
        daysRemaining,
        amount: subscription.plan.monthlyPrice,
        currency: subscription.plan.currency,
        actionUrl: '/subscription'
      }
    }).catch((err) => logger.warn('Falha ao criar notificação de renovação:', err.message));
  }

  logger.info(`✅ Notificação criada: Renovação em ${daysRemaining} dias - ${subscription.organization.name}`);
};

/**
 * Criar notificação de trial expirado
 */
const createTrialExpiredNotification = async (subscription) => {
  const admins = await getOrganizationAdmins(subscription.organizationId);

  for (const admin of admins) {
    await Notification.create({
      organizationId: subscription.organizationId,
      recipientId: admin.id,
      recipientType: 'organization',
      type: 'ticket_updated',
      title: 'Trial expirado',
      message: 'Seu período de trial expirou. Escolha um plano para continuar usando o sistema.',
      link: '/subscription',
      priority: 'high',
      data: {
        category: 'subscription_expired',
        subscriptionId: subscription.id,
        actionUrl: '/subscription'
      }
    }).catch((err) => logger.warn('Falha ao criar notificação de trial expirado:', err.message));
  }

  logger.info(`✅ Notificação criada: Trial expirado - ${subscription.organization.name}`);
};

/**
 * Criar notificação de subscrição expirada
 */
const createSubscriptionExpiredNotification = async (subscription) => {
  const admins = await getOrganizationAdmins(subscription.organizationId);

  for (const admin of admins) {
    await Notification.create({
      organizationId: subscription.organizationId,
      recipientId: admin.id,
      recipientType: 'organization',
      type: 'ticket_updated',
      title: 'Subscrição expirada',
      message: 'Sua subscrição expirou. Renove para continuar usando o sistema.',
      link: '/subscription',
      priority: 'high',
      data: {
        category: 'subscription_expired',
        subscriptionId: subscription.id,
        actionUrl: '/subscription'
      }
    }).catch((err) => logger.warn('Falha ao criar notificação de subscrição expirada:', err.message));
  }

  logger.info(`✅ Notificação criada: Subscrição expirada - ${subscription.organization.name}`);
};

/**
 * Enviar email de trial expirando
 */
const sendTrialExpiringEmail = async (subscription, daysRemaining) => {
  try {
    const admins = await getOrganizationAdmins(subscription.organizationId);
    const actionUrl = `${getOrgPortalBaseUrl()}/subscription`;
    const orgName = subscription.organization?.name || 'T-Desk';
    const subject = `Trial expira em ${daysRemaining} ${daysRemaining === 1 ? 'dia' : 'dias'} — ${orgName}`;

    for (const admin of admins) {
      const html = renderEnterpriseEmail({
        preheader: `O período de teste de ${orgName} termina em ${daysRemaining} ${daysRemaining === 1 ? 'dia' : 'dias'}.`,
        organizationName: 'T-Desk',
        badgeText: 'Subscrição',
        badgeTone: daysRemaining <= 3 ? 'danger' : 'warning',
        title: `O seu período de teste termina em ${daysRemaining} ${daysRemaining === 1 ? 'dia' : 'dias'}`,
        subtitle: `${orgName} • Plano ${subscription.plan?.displayName || ''}`,
        greeting: `Olá <strong>${escapeHtml(admin.name || 'Administrador')}</strong>,`,
        introHtml: `O período experimental da organização <strong>${escapeHtml(orgName)}</strong> termina em <strong>${daysRemaining} ${daysRemaining === 1 ? 'dia' : 'dias'}</strong>. Escolha um plano para evitar interrupções no atendimento.`,
        ctaLabel: 'Escolher Plano Agora',
        ctaUrl: actionUrl,
        footerReason: 'Aviso automático de gestão da sua subscrição T-Desk.',
      });

      await sendEmail({
        to: admin.email,
        subject,
        html,
        text: `${subject}. Aceda a ${actionUrl} para ativar o seu plano.`,
      });
    }

    logger.info(`📧 Email enviado: Trial expirando - ${orgName}`);
  } catch (error) {
    logger.error('❌ Erro ao enviar email de trial expirando:', error);
  }
};

/**
 * Enviar email de renovação de subscrição
 */
const sendSubscriptionRenewalEmail = async (subscription, daysRemaining) => {
  try {
    const admins = await getOrganizationAdmins(subscription.organizationId);
    const actionUrl = `${getOrgPortalBaseUrl()}/subscription`;
    const orgName = subscription.organization?.name || 'T-Desk';
    const subject = `Renovação em ${daysRemaining} ${daysRemaining === 1 ? 'dia' : 'dias'} — ${orgName}`;

    for (const admin of admins) {
      const html = renderEnterpriseEmail({
        preheader: `A subscrição de ${orgName} renova em ${daysRemaining} ${daysRemaining === 1 ? 'dia' : 'dias'}.`,
        organizationName: 'T-Desk',
        badgeText: 'Renovação',
        badgeTone: 'info',
        title: `Renovação de subscrição em ${daysRemaining} ${daysRemaining === 1 ? 'dia' : 'dias'}`,
        subtitle: `${orgName} • Plano ${subscription.plan?.displayName || ''}`,
        greeting: `Olá <strong>${escapeHtml(admin.name || 'Administrador')}</strong>,`,
        introHtml: `A subscrição de <strong>${escapeHtml(orgName)}</strong> (${escapeHtml(subscription.plan?.displayName || '')}) vence em <strong>${daysRemaining} ${daysRemaining === 1 ? 'dia' : 'dias'}</strong>. Valor de referência: <strong>${escapeHtml(subscription.plan?.currency || 'AOA')} ${escapeHtml(String(subscription.plan?.monthlyPrice || ''))}</strong>.`,
        ctaLabel: 'Gerir Subscrição',
        ctaUrl: actionUrl,
        footerReason: 'Aviso automático de renovação de subscrição T-Desk.',
      });

      await sendEmail({
        to: admin.email,
        subject,
        html,
        text: `${subject}. Valor: ${subscription.plan?.currency || 'AOA'} ${subscription.plan?.monthlyPrice || ''}. Gerir em: ${actionUrl}`,
      });
    }

    logger.info(`📧 Email enviado: Renovação - ${orgName}`);
  } catch (error) {
    logger.error('❌ Erro ao enviar email de renovação:', error);
  }
};

/**
 * Enviar email de trial expirado
 */
const sendTrialExpiredEmail = async (subscription) => {
  try {
    const admins = await getOrganizationAdmins(subscription.organizationId);
    const actionUrl = `${getOrgPortalBaseUrl()}/subscription`;
    const orgName = subscription.organization?.name || 'T-Desk';

    for (const admin of admins) {
      const html = renderEnterpriseEmail({
        preheader: `O período de teste de ${orgName} expirou.`,
        organizationName: 'T-Desk',
        badgeText: 'Trial Expirado',
        badgeTone: 'danger',
        title: 'O seu período experimental expirou',
        subtitle: orgName,
        greeting: `Olá <strong>${escapeHtml(admin.name || 'Administrador')}</strong>,`,
        introHtml: `O período de teste da organização <strong>${escapeHtml(orgName)}</strong> terminou. Ative um plano para continuar a utilizar todos os recursos do T-Desk.`,
        ctaLabel: 'Ativar Subscrição',
        ctaUrl: actionUrl,
        footerReason: 'Aviso automático de estado da subscrição T-Desk.',
      });

      await sendEmail({
        to: admin.email,
        subject: `Trial expirado — ${orgName}`,
        html,
        text: `O período de teste de ${orgName} expirou. Ative um plano em ${actionUrl}`,
      });
    }

    logger.info(`📧 Email enviado: Trial expirado - ${orgName}`);
  } catch (error) {
    logger.error('❌ Erro ao enviar email de trial expirado:', error);
  }
};

/**
 * Enviar email de subscrição expirada
 */
const sendSubscriptionExpiredEmail = async (subscription) => {
  try {
    const admins = await getOrganizationAdmins(subscription.organizationId);
    const actionUrl = `${getOrgPortalBaseUrl()}/subscription`;
    const orgName = subscription.organization?.name || 'T-Desk';

    for (const admin of admins) {
      const html = renderEnterpriseEmail({
        preheader: `A subscrição de ${orgName} expirou — renove agora para manter o acesso.`,
        organizationName: 'T-Desk',
        badgeText: 'Subscrição Expirada',
        badgeTone: 'danger',
        title: 'A sua subscrição expirou',
        subtitle: orgName,
        greeting: `Olá <strong>${escapeHtml(admin.name || 'Administrador')}</strong>,`,
        introHtml: `A subscrição da organização <strong>${escapeHtml(orgName)}</strong> atingiu o fim do ciclo. Renove agora para restabelecer o acesso completo da sua equipa.`,
        ctaLabel: 'Renovar Subscrição',
        ctaUrl: actionUrl,
        footerReason: 'Aviso automático de estado da subscrição T-Desk.',
      });

      await sendEmail({
        to: admin.email,
        subject: `Subscrição expirada — ${orgName}`,
        html,
        text: `A subscrição de ${orgName} expirou. Renove em ${actionUrl}`,
      });
    }

    logger.info(`📧 Email enviado: Subscrição expirada - ${orgName}`);
  } catch (error) {
    logger.error('❌ Erro ao enviar email de subscrição expirada:', error);
  }
};

/**
 * Obter administradores da organização
 */
const getOrganizationAdmins = async (organizationId) => {
  const admins = await OrganizationUser.findAll({
    where: {
      organizationId,
      role: {
        [Op.in]: ['admin', 'org-admin', 'super-admin']
      },
      isActive: true
    },
    attributes: ['id', 'name', 'email']
  });

  return admins;
};

export default {
  checkExpiringSubscriptions
};
