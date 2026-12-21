import { useState, useEffect, useCallback } from 'react';
import { Search, Clock, CheckCircle, XCircle, AlertTriangle, X } from 'lucide-react';
import Card from '../../components/common/Card';
import Table from '../../components/common/Table';
import Button from '../../components/common/Button';
import Badge from '../../components/common/Badge';
import Loading from '../../components/common/Loading';
import Modal from '../../components/common/Modal';
import ConfirmModal from '../../components/common/ConfirmModal';
import subscriptionService from '../../services/subscriptionService';
import planService from '../../services/planService';
import { showSuccess, showError } from '../../utils/alerts';

const statusConfig = {
  active: { label: 'Ativo', variant: 'success', icon: CheckCircle },
  trial: { label: 'Trial', variant: 'warning', icon: Clock },
  past_due: { label: 'Pagamento em Atraso', variant: 'warning', icon: AlertTriangle },
  suspended: { label: 'Suspenso', variant: 'info', icon: AlertTriangle },
  cancelled: { label: 'Cancelado', variant: 'danger', icon: XCircle }
};

const SubscriptionsList = () => {
  const [subscriptions, setSubscriptions] = useState([]);
  const [plans, setPlans] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Modal alterar plano
  const [showModal, setShowModal] = useState(false);
  const [selectedSub, setSelectedSub] = useState(null);
  const [newPlanId, setNewPlanId] = useState('');
  const [changeReason, setChangeReason] = useState('');
  const [changingPlan, setChangingPlan] = useState(false);

  // Modal cancelar subscrição
  const [subToCancel, setSubToCancel] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  // Modal estender trial
  const [subToExtend, setSubToExtend] = useState(null);
  const [extendDays, setExtendDays] = useState('7');
  const [extendingTrial, setExtendingTrial] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const params = statusFilter !== 'all' ? { status: statusFilter } : {};
      const [subsData, plansData, statsData] = await Promise.all([
        subscriptionService.getAll(params),
        planService.getAll(),
        subscriptionService.getStats()
      ]);
      setSubscriptions(subsData.subscriptions || []);
      setPlans(plansData.plans || []);
      setStats(statsData.stats);
    } catch {
      showError('Erro ao carregar dados');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleChangePlan = async () => {
    if (!newPlanId) return showError('Selecione um plano');
    try {
      setChangingPlan(true);
      await subscriptionService.changePlan(selectedSub.id, newPlanId, changeReason);
      showSuccess('Plano alterado com sucesso');
      closeModal();
      loadData();
    } catch {
      showError('Erro ao alterar plano');
    } finally {
      setChangingPlan(false);
    }
  };

  const closeModal = () => {
    setShowModal(false);
    setSelectedSub(null);
    setNewPlanId('');
    setChangeReason('');
  };

  const confirmCancelSubscription = async () => {
    if (!subToCancel) return;
    try {
      setCancelling(true);
      await subscriptionService.cancel(subToCancel.id, 'Cancelamento manual', false);
      showSuccess('Subscrição será cancelada no fim do período');
      setSubToCancel(null);
      loadData();
    } catch {
      showError('Erro ao cancelar subscrição');
    } finally {
      setCancelling(false);
    }
  };

  const handleReactivate = async (id) => {
    try {
      await subscriptionService.reactivate(id);
      showSuccess('Subscrição reativada');
      loadData();
    } catch {
      showError('Erro ao reativar');
    }
  };

  const confirmExtendTrial = async (e) => {
    e.preventDefault();
    if (!subToExtend) return;
    const parsedDays = Number.parseInt(extendDays, 10);
    if (!Number.isFinite(parsedDays) || parsedDays < 1 || parsedDays > 365) {
      showError('Informe um número de dias válido entre 1 e 365.');
      return;
    }
    try {
      setExtendingTrial(true);
      await subscriptionService.extendTrial(subToExtend.id, parsedDays);
      showSuccess(`Trial estendido por ${parsedDays} dias`);
      setSubToExtend(null);
      setExtendDays('7');
      loadData();
    } catch {
      showError('Erro ao estender trial');
    } finally {
      setExtendingTrial(false);
    }
  };

  const columns = [
    {
      header: 'Organização',
      render: (sub) => (
        <div>
          <div className="font-medium text-gray-900 dark:text-white">{sub.organization?.name}</div>
          <div className="text-sm text-gray-500 dark:text-gray-400">{sub.organization?.email}</div>
        </div>
      )
    },
    {
      header: 'Plano',
      render: (sub) => (
        <div>
          <div className="font-medium">{sub.planFormatted || sub.plan?.displayName}</div>
          <div className="text-sm text-gray-500 dark:text-gray-400">{sub.priceFormatted}/mês</div>
        </div>
      )
    },
    {
      header: 'Estado',
      render: (sub) => {
        const cfg = statusConfig[sub.status] || statusConfig.active;
        return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
      }
    },
    {
      header: 'Período',
      render: (sub) => (
        <div className="text-sm">
          {sub.status === 'trial' && sub.trialEndsAt ? (
            <>
              <div className="text-amber-600 dark:text-amber-400">Trial até</div>
              <div>{new Date(sub.trialEndsAt).toLocaleDateString('pt-PT')}</div>
            </>
          ) : sub.currentPeriodEnd ? (
            <>
              <div className="text-gray-500 dark:text-gray-400">Renova em</div>
              <div>{new Date(sub.currentPeriodEnd).toLocaleDateString('pt-PT')}</div>
            </>
          ) : (
            <span className="text-gray-400">-</span>
          )}
        </div>
      )
    },
    {
      header: 'Ações',
      render: (sub) => (
        <div className="flex gap-2 flex-wrap">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setSelectedSub(sub);
              setNewPlanId(sub.planId);
              setShowModal(true);
            }}
          >
            Alterar Plano
          </Button>
          {sub.status === 'trial' && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setSubToExtend(sub);
                setExtendDays('7');
              }}
            >
              +Trial
            </Button>
          )}
          {sub.status === 'active' && (
            <Button size="sm" variant="danger" onClick={() => setSubToCancel(sub)}>
              Cancelar
            </Button>
          )}
          {sub.status === 'cancelled' && (
            <Button size="sm" variant="success" onClick={() => handleReactivate(sub.id)}>
              Reativar
            </Button>
          )}
        </div>
      )
    }
  ];

  const filtered = subscriptions.filter(
    (s) =>
      s.organization?.name?.toLowerCase().includes(search.toLowerCase()) ||
      s.organization?.email?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Subscrições</h1>
        <p className="text-gray-600 dark:text-gray-400 mt-1">
          Gerir as subscrições e períodos de avaliação das organizações
        </p>
      </div>

      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-6">
          <Card className="p-4">
            <div className="text-2xl font-bold text-gray-900 dark:text-white">{stats.total}</div>
            <div className="text-sm text-gray-500 dark:text-gray-400">Total</div>
          </Card>
          <Card className="p-4">
            <div className="text-2xl font-bold text-green-600 dark:text-green-400">
              {stats.byStatus?.active || 0}
            </div>
            <div className="text-sm text-gray-500 dark:text-gray-400">Ativos</div>
          </Card>
          <Card className="p-4">
            <div className="text-2xl font-bold text-amber-600 dark:text-amber-400">
              {stats.byStatus?.trial || 0}
            </div>
            <div className="text-sm text-gray-500 dark:text-gray-400">Trial</div>
          </Card>
          <Card className="p-4">
            <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
              {stats.byStatus?.past_due || 0}
            </div>
            <div className="text-sm text-gray-500 dark:text-gray-400">Em Atraso</div>
          </Card>
          <Card className="p-4">
            <div className="text-2xl font-bold text-red-600 dark:text-red-400">
              {stats.byStatus?.cancelled || 0}
            </div>
            <div className="text-sm text-gray-500 dark:text-gray-400">Cancelados</div>
          </Card>
          <Card className="p-4">
            <div className="text-2xl font-bold text-orange-600 dark:text-orange-400">
              {stats.trialsEndingSoon || 0}
            </div>
            <div className="text-sm text-gray-500 dark:text-gray-400">Trials a Expirar</div>
          </Card>
        </div>
      )}

      <Card>
        <div className="mb-4 flex flex-col sm:flex-row gap-3">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Pesquisar por organização ou email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-10 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Limpar pesquisa"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">Todos</option>
            <option value="active">Ativos</option>
            <option value="trial">Trial</option>
            <option value="past_due">Em Atraso</option>
            <option value="cancelled">Cancelados</option>
          </select>
        </div>
        {loading ? (
          <Loading />
        ) : (
          <Table columns={columns} data={filtered} emptyMessage="Nenhuma subscrição encontrada" />
        )}
      </Card>

      {/* Modal Alterar Plano */}
      <Modal
        isOpen={showModal}
        onClose={closeModal}
        title="Alterar Plano"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={closeModal} disabled={changingPlan}>
              Cancelar
            </Button>
            <Button onClick={handleChangePlan} loading={changingPlan}>
              Confirmar
            </Button>
          </>
        }
      >
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
          Organização: <strong className="text-gray-900 dark:text-white">{selectedSub?.organization?.name}</strong>
        </p>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">
              Novo Plano
            </label>
            <select
              value={newPlanId}
              onChange={(e) => setNewPlanId(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.displayName} - {p.priceFormatted}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">
              Motivo (opcional)
            </label>
            <input
              type="text"
              value={changeReason}
              onChange={(e) => setChangeReason(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              placeholder="Ex: Upgrade solicitado"
            />
          </div>
        </div>
      </Modal>

      {/* Modal Estender Trial */}
      <Modal
        isOpen={Boolean(subToExtend)}
        onClose={() => !extendingTrial && setSubToExtend(null)}
        title="Estender Período Trial"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSubToExtend(null)} disabled={extendingTrial}>
              Cancelar
            </Button>
            <Button type="submit" form="extend-trial-form" loading={extendingTrial}>
              Estender Trial
            </Button>
          </>
        }
      >
        <form id="extend-trial-form" onSubmit={confirmExtendTrial} className="space-y-4">
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Organização: <strong className="text-gray-900 dark:text-white">{subToExtend?.organization?.name}</strong>
          </p>
          <div>
            <label htmlFor="extend-trial-days" className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">
              Dias adicionais (1 a 365)
            </label>
            <input
              id="extend-trial-days"
              type="number"
              min={1}
              max={365}
              step={1}
              required
              value={extendDays}
              onChange={(e) => setExtendDays(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            />
          </div>
        </form>
      </Modal>

      {/* Modal Cancelar Subscrição */}
      <ConfirmModal
        isOpen={Boolean(subToCancel)}
        onClose={() => setSubToCancel(null)}
        onConfirm={confirmCancelSubscription}
        loading={cancelling}
        variant="danger"
        title="Cancelar subscrição"
        message={
          <>
            Deseja cancelar a subscrição da organização{' '}
            <strong className="text-gray-900 dark:text-white">{subToCancel?.organization?.name}</strong>?
            A subscrição permanecerá ativa até ao fim do período atual.
          </>
        }
        confirmLabel="Cancelar subscrição"
      />
    </div>
  );
};

export default SubscriptionsList;
