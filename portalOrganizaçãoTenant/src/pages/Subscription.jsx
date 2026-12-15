import React, { useState, useEffect } from 'react';
import { 
  CreditCard, 
  TrendingUp, 
  Users, 
  Building2, 
  Ticket, 
  HardDrive,
  Calendar,
  AlertCircle,
  CheckCircle
} from 'lucide-react';
import toast from 'react-hot-toast';
import subscriptionService from '../services/subscriptionService';
import PaymentHistory from '../components/subscription/PaymentHistory';
import UpgradeModal from '../components/subscription/UpgradeModal';
import RenewModal from '../components/subscription/RenewModal';
import { confirmAction } from '../utils/alerts';
import { invalidateSubscriptionCache } from '../components/SubscriptionAlert';

const STATUS_BADGE_MAP = {
  active: {
    className: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
    text: 'Ativo',
    icon: CheckCircle,
  },
  trial: {
    className: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
    text: 'Período de Teste',
    icon: AlertCircle,
  },
  past_due: {
    className: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300',
    text: 'Pagamento Pendente',
    icon: AlertCircle,
  },
  suspended: {
    className: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
    text: 'Suspenso',
    icon: AlertCircle,
  },
  cancelled: {
    className: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
    text: 'Cancelado',
    icon: AlertCircle,
  },
};

const BILLING_CYCLE_LABELS = {
  monthly: 'Mensal',
  yearly: 'Anual',
  annual: 'Anual',
  quarterly: 'Trimestral',
};

const getUsageBarClass = (percentage) => {
  const safe = Number(percentage) || 0;
  if (safe >= 90) return 'bg-red-600 dark:bg-red-500';
  if (safe >= 75) return 'bg-orange-500 dark:bg-orange-400';
  return 'bg-blue-600 dark:bg-blue-500';
};

const formatLimit = (limit, suffix = '') => {
  if (limit === null || limit === undefined || limit < 0) return 'Ilimitado';
  return `${limit}${suffix}`;
};

const safePercent = (current, limit) => {
  if (!limit || limit <= 0) return 0;
  const pct = Math.round(((Number(current) || 0) / limit) * 100);
  return Math.min(Math.max(pct, 0), 100);
};

const Subscription = () => {
  const [subscription, setSubscription] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [showRenewModal, setShowRenewModal] = useState(false);
  const [renewing, setRenewing] = useState(false);

  useEffect(() => {
    loadSubscription();
  }, []);

  const loadSubscription = async () => {
    try {
      setLoading(true);
      invalidateSubscriptionCache();
      const response = await subscriptionService.getCurrentSubscription();
      if (response.success) {
        setSubscription(response.data);
      }
    } catch (error) {
      console.error('Error loading subscription:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleRenew = async () => {
    const confirmed = await confirmAction(
      'Renovar Subscrição',
      'Deseja renovar a sua subscrição por mais um mês?',
      'Sim, renovar'
    );
    if (!confirmed) return;

    try {
      setRenewing(true);
      const response = await subscriptionService.renewSubscription({
        paymentMethod: 'manual',
        paymentReference: `RENEW-${Date.now()}`
      });

      if (response.success) {
        toast.success('Subscrição renovada com sucesso!');
        loadSubscription();
      }
    } catch (error) {
      console.error('Error renewing subscription:', error);
      toast.error(error.response?.data?.error || 'Erro ao renovar subscrição. Tente novamente.');
    } finally {
      setRenewing(false);
    }
  };

  const getStatusBadge = (status) => {
    const badge = STATUS_BADGE_MAP[status] || {
      className: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300',
      text: status || 'Desconhecido',
      icon: AlertCircle,
    };
    const Icon = badge.icon;

    return (
      <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${badge.className}`}>
        <Icon className="w-4 h-4 mr-2" />
        {badge.text}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!subscription) {
    return (
      <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
        <p className="text-red-800 dark:text-red-300">Erro ao carregar informações da subscrição</p>
      </div>
    );
  }

  const { subscription: sub, plan, usage } = subscription;
  const usersPct = Math.min(Math.max(Number(usage?.percentages?.users) || 0, 0), 100);
  const clientsPct = Math.min(Math.max(Number(usage?.percentages?.clients) || 0, 0), 100);
  const ticketsPct = Math.min(Math.max(Number(usage?.percentages?.tickets) || 0, 0), 100);
  const storagePct = safePercent(usage?.current?.storageUsedGB, plan?.maxStorageGB);
  const billingLabel = BILLING_CYCLE_LABELS[sub.billingCycle] || sub.billingCycle || 'Mensal';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Gestão de Subscrição</h1>
          <p className="text-gray-600 dark:text-gray-400">Gerencie o seu plano e pagamentos</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => setShowRenewModal(true)}
            disabled={renewing}
            className="flex items-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 transition-colors"
          >
            <CreditCard className="w-5 h-5" />
            <span>Renovar Plano</span>
          </button>
          <button
            onClick={() => setShowUpgradeModal(true)}
            className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <TrendingUp className="w-5 h-5" />
            <span>Upgrade de Plano</span>
          </button>
        </div>
      </div>

      {/* Plano Atual */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-sm p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div>
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
              {plan.displayName}
            </h2>
            <p className="text-gray-600 dark:text-gray-400">{plan.description}</p>
          </div>
          <div className="sm:text-right">
            <div className="text-3xl font-bold text-blue-600 dark:text-blue-400">
              {Number(sub.amount || 0).toLocaleString('pt-AO')} Kz
            </div>
            <div className="text-sm text-gray-500 dark:text-gray-400">
              {sub.billingCycle === 'yearly' || sub.billingCycle === 'annual' ? 'por ano' : 'por mês'}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-blue-100 dark:bg-blue-900/30 rounded-lg">
              <Calendar className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <div className="text-sm text-gray-500 dark:text-gray-400">Status</div>
              <div className="mt-0.5">{getStatusBadge(sub.status)}</div>
            </div>
          </div>

          {sub.isInTrial && (
            <div className="flex items-center space-x-3">
              <div className="p-2 bg-orange-100 dark:bg-orange-900/30 rounded-lg">
                <AlertCircle className="w-5 h-5 text-orange-600 dark:text-orange-400" />
              </div>
              <div>
                <div className="text-sm text-gray-500 dark:text-gray-400">Dias de Teste Restantes</div>
                <div className="font-semibold text-gray-900 dark:text-white">{sub.trialDaysRemaining} dias</div>
              </div>
            </div>
          )}

          <div className="flex items-center space-x-3">
            <div className="p-2 bg-green-100 dark:bg-green-900/30 rounded-lg">
              <CreditCard className="w-5 h-5 text-green-600 dark:text-green-400" />
            </div>
            <div>
              <div className="text-sm text-gray-500 dark:text-gray-400">Ciclo de Cobrança</div>
              <div className="font-semibold text-gray-900 dark:text-white">{billingLabel}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Uso Atual */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-sm p-6">
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-6">Uso Atual</h2>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {/* Utilizadores */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center space-x-2">
                <Users className="w-5 h-5 text-gray-600 dark:text-gray-400" />
                <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Utilizadores</span>
              </div>
              <span className="text-sm font-semibold text-gray-900 dark:text-white">
                {usage.current.users} / {formatLimit(plan.maxUsers)}
              </span>
            </div>
            <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
              <div
                className={`${getUsageBarClass(usersPct)} h-2 rounded-full transition-all`}
                style={{ width: `${usersPct}%` }}
              />
            </div>
            <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">{usersPct}% usado</div>
          </div>

          {/* Clientes */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center space-x-2">
                <Building2 className="w-5 h-5 text-gray-600 dark:text-gray-400" />
                <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Clientes</span>
              </div>
              <span className="text-sm font-semibold text-gray-900 dark:text-white">
                {usage.current.clients} / {formatLimit(plan.maxClients)}
              </span>
            </div>
            <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
              <div
                className={`${getUsageBarClass(clientsPct)} h-2 rounded-full transition-all`}
                style={{ width: `${clientsPct}%` }}
              />
            </div>
            <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">{clientsPct}% usado</div>
          </div>

          {/* Tickets */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center space-x-2">
                <Ticket className="w-5 h-5 text-gray-600 dark:text-gray-400" />
                <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Tickets/Mês</span>
              </div>
              <span className="text-sm font-semibold text-gray-900 dark:text-white">
                {usage.current.ticketsThisMonth} / {formatLimit(plan.maxTicketsPerMonth)}
              </span>
            </div>
            <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
              <div
                className={`${getUsageBarClass(ticketsPct)} h-2 rounded-full transition-all`}
                style={{ width: `${ticketsPct}%` }}
              />
            </div>
            <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">{ticketsPct}% usado</div>
          </div>

          {/* Armazenamento */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center space-x-2">
                <HardDrive className="w-5 h-5 text-gray-600 dark:text-gray-400" />
                <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Armazenamento</span>
              </div>
              <span className="text-sm font-semibold text-gray-900 dark:text-white">
                {usage.current.storageUsedGB} GB / {formatLimit(plan.maxStorageGB, ' GB')}
              </span>
            </div>
            <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
              <div
                className={`${getUsageBarClass(storagePct)} h-2 rounded-full transition-all`}
                style={{ width: `${storagePct}%` }}
              />
            </div>
            <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              {storagePct}% usado
            </div>
          </div>
        </div>
      </div>

      {/* Histórico de Pagamentos */}
      <PaymentHistory />

      {/* Modal de Upgrade */}
      <UpgradeModal
        isOpen={showUpgradeModal}
        currentPlan={plan}
        subscription={sub}
        onClose={() => setShowUpgradeModal(false)}
        onUpgradeComplete={loadSubscription}
      />

      {/* Modal de Renovação */}
      <RenewModal
        isOpen={showRenewModal}
        currentPlan={plan}
        subscription={sub}
        onClose={() => setShowRenewModal(false)}
        onRenewComplete={loadSubscription}
      />
    </div>
  );
};

export default Subscription;
