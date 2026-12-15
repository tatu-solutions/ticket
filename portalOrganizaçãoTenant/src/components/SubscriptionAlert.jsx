import { useState, useEffect, useRef } from 'react';
import { AlertCircle, X, CreditCard } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import subscriptionService from '../services/subscriptionService';
import { usePermissions } from '../hooks/usePermissions';

const CACHE_TTL_MS = 60 * 1000;
let cachedSubscription = null;
let cachedAt = 0;
let inflightRequest = null;

export const invalidateSubscriptionCache = () => {
  cachedSubscription = null;
  cachedAt = 0;
};

const fetchSubscriptionCached = async (force = false) => {
  const now = Date.now();
  if (!force && cachedSubscription && now - cachedAt < CACHE_TTL_MS) {
    return cachedSubscription;
  }
  if (!force && inflightRequest) {
    return inflightRequest;
  }
  inflightRequest = subscriptionService
    .getCurrentSubscription()
    .then((response) => {
      if (response?.success) {
        cachedSubscription = response.data.subscription;
        cachedAt = Date.now();
      }
      return cachedSubscription;
    })
    .finally(() => {
      inflightRequest = null;
    });
  return inflightRequest;
};

const SubscriptionAlert = () => {
  const [subscription, setSubscription] = useState(cachedSubscription);
  const [dismissed, setDismissed] = useState(false);
  const [loading, setLoading] = useState(!cachedSubscription);
  const location = useLocation();
  const prevPathRef = useRef(location.pathname);
  const { hasPermission } = usePermissions();
  const canManageSubscription = hasPermission('settings.view');

  useEffect(() => {
    const dismissedDate = localStorage.getItem('subscriptionAlertDismissed');
    const today = new Date().toDateString();
    if (dismissedDate === today) {
      setDismissed(true);
    }
  }, []);

  useEffect(() => {
    const wasOnSubscription = prevPathRef.current === '/subscription';
    prevPathRef.current = location.pathname;

    if (location.pathname === '/subscription') return;

    let active = true;
    const load = async () => {
      try {
        const sub = await fetchSubscriptionCached(wasOnSubscription);
        if (active && sub) {
          setSubscription(sub);
        }
      } catch (error) {
        // Silencioso para não poluir utilizadores sem acesso à subscrição
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [location.pathname]);

  const handleDismiss = () => {
    setDismissed(true);
    const today = new Date().toDateString();
    localStorage.setItem('subscriptionAlertDismissed', today);
  };

  if (loading || !subscription || dismissed) return null;

  const isInTrial = subscription.status === 'trial';
  const isExpired = subscription.status === 'suspended' || subscription.status === 'past_due';
  const daysRemaining = subscription.trialDaysRemaining || 0;

  // Mostrar alerta apenas se:
  // 1. Está em trial e faltam 7 dias ou menos
  // 2. Subscrição expirada
  const shouldShowAlert = (isInTrial && daysRemaining <= 7) || isExpired;

  if (!shouldShowAlert) return null;

  // Determinar cor e mensagem baseado no status
  let bgColor, borderColor, textColor, iconColor, title, message, buttonText;

  if (isExpired) {
    bgColor = 'bg-red-50 dark:bg-red-900/20';
    borderColor = 'border-red-200 dark:border-red-800';
    textColor = 'text-red-900 dark:text-red-100';
    iconColor = 'text-red-600 dark:text-red-400';
    title = 'Subscrição expirada';
    message = canManageSubscription
      ? 'Sua subscrição expirou. Renove para continuar usando o sistema.'
      : 'A subscrição da organização expirou. Contacte o administrador da organização.';
    buttonText = 'Renovar Agora';
  } else if (daysRemaining === 0) {
    bgColor = 'bg-red-50 dark:bg-red-900/20';
    borderColor = 'border-red-200 dark:border-red-800';
    textColor = 'text-red-900 dark:text-red-100';
    iconColor = 'text-red-600 dark:text-red-400';
    title = 'Seu trial expira hoje!';
    message = canManageSubscription
      ? 'Escolha um plano para continuar usando o sistema sem interrupções.'
      : 'O período de teste termina hoje. Contacte o administrador da organização.';
    buttonText = 'Ver Planos';
  } else if (daysRemaining <= 3) {
    bgColor = 'bg-red-50 dark:bg-red-900/20';
    borderColor = 'border-red-200 dark:border-red-800';
    textColor = 'text-red-900 dark:text-red-100';
    iconColor = 'text-red-600 dark:text-red-400';
    title = `Seu trial expira em ${daysRemaining} ${daysRemaining === 1 ? 'dia' : 'dias'}`;
    message = canManageSubscription
      ? 'Escolha um plano para continuar usando o sistema.'
      : 'O período de teste está a terminar. Contacte o administrador da organização.';
    buttonText = 'Ver Planos';
  } else {
    bgColor = 'bg-yellow-50 dark:bg-yellow-900/20';
    borderColor = 'border-yellow-200 dark:border-yellow-800';
    textColor = 'text-yellow-900 dark:text-yellow-100';
    iconColor = 'text-yellow-600 dark:text-yellow-400';
    title = `Seu trial expira em ${daysRemaining} dias`;
    message = canManageSubscription
      ? 'Não perca acesso ao sistema. Escolha um plano agora.'
      : 'O período de teste está a terminar. Contacte o administrador da organização.';
    buttonText = 'Ver Planos';
  }

  return (
    <div className={`${bgColor} border ${borderColor} rounded-lg p-4 mb-6 relative`}>
      <button
        onClick={handleDismiss}
        className={`absolute top-4 right-4 ${iconColor} hover:opacity-70 transition-opacity`}
        title="Dispensar por hoje"
      >
        <X className="w-5 h-5" />
      </button>

      <div className="flex items-start gap-3 pr-8">
        <AlertCircle className={`w-6 h-6 ${iconColor} flex-shrink-0 mt-0.5`} />
        <div className="flex-1">
          <h3 className={`font-semibold ${textColor} mb-1`}>
            {title}
          </h3>
          <p className={`text-sm ${textColor} opacity-90 ${canManageSubscription ? 'mb-3' : ''}`}>
            {message}
          </p>
          {canManageSubscription && (
            <Link
              to="/subscription"
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors ${
                isExpired || daysRemaining <= 3
                  ? 'bg-red-600 hover:bg-red-700 text-white'
                  : 'bg-yellow-600 hover:bg-yellow-700 text-white'
              }`}
            >
              <CreditCard className="w-4 h-4" />
              {buttonText}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
};

export default SubscriptionAlert;
