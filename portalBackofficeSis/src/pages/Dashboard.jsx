import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { tenantService } from '../services/tenantService';
import { Users, Building2, TrendingUp, Activity, AlertCircle, RefreshCw, ArrowRight } from 'lucide-react';

const SUBSCRIPTION_STATUS_LABELS = {
  active: { label: 'Ativo', cls: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300' },
  trial: { label: 'Trial', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300' },
  past_due: { label: 'Em Atraso', cls: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300' },
  suspended: { label: 'Suspenso', cls: 'bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-300' },
  cancelled: { label: 'Cancelado', cls: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300' }
};

export default function Dashboard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await tenantService.getStats();
      setStats(response.stats || response);
    } catch (err) {
      setError('Não foi possível carregar as estatísticas da plataforma.');
      console.error('Erro ao carregar estatísticas:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div>
          <div className="h-8 w-56 bg-gray-200 dark:bg-gray-700 rounded-lg mb-2" />
          <div className="h-4 w-72 bg-gray-200 dark:bg-gray-700 rounded" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 h-36" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 h-64" />
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 h-64" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-6 text-center shadow-sm">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-1">
            Erro ao carregar Dashboard
          </h2>
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-5">{error}</p>
          <button
            type="button"
            onClick={loadStats}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
          >
            <RefreshCw className="w-4 h-4" />
            Tentar Novamente
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white">
            Dashboard Provider
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1 text-sm sm:text-base">
            Visão geral de todas as organizações e atividade da plataforma
          </p>
        </div>
        <button
          type="button"
          onClick={loadStats}
          className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors self-start sm:self-auto"
        >
          <RefreshCw className="w-4 h-4" />
          Atualizar
        </button>
      </div>

      {/* Cards de Estatísticas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <StatCard
          icon={<Building2 className="w-7 h-7" />}
          title="Total de Organizações"
          value={stats?.tenants?.total || 0}
          subtitle={`${stats?.tenants?.active || 0} ativas`}
          color="blue"
          trend={stats?.tenants?.trend}
          onClick={() => navigate('/organizations')}
        />
        <StatCard
          icon={<Users className="w-7 h-7" />}
          title="Total de Utilizadores"
          value={stats?.users?.total || 0}
          subtitle={`${stats?.users?.active || 0} ativos`}
          color="green"
          trend={stats?.users?.trend}
          onClick={() => navigate('/users')}
        />
        <StatCard
          icon={<Building2 className="w-7 h-7" />}
          title="Clientes B2B"
          value={stats?.clients?.total || 0}
          subtitle={`${stats?.clients?.active || 0} ativos`}
          color="purple"
          trend={stats?.clients?.trend}
          onClick={() => navigate('/organizations')}
        />
        <StatCard
          icon={<Activity className="w-7 h-7" />}
          title="Tickets na Plataforma"
          value={stats?.tickets?.total || 0}
          subtitle={`${stats?.tickets?.open || 0} em aberto`}
          color="orange"
          trend={stats?.tickets?.trend}
          onClick={() => navigate('/reports/support')}
        />
      </div>

      {/* Listas Recentes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Organizações Recentes */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              Organizações Recentes
            </h2>
            <button
              type="button"
              onClick={() => navigate('/organizations')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              Ver todas
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-3">
            {stats?.recentTenants?.length > 0 ? (
              stats.recentTenants.map((tenant) => {
                const statusInfo = SUBSCRIPTION_STATUS_LABELS[tenant.subscription?.status] || {
                  label: tenant.subscription?.status || 'Sem plano',
                  cls: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300'
                };
                return (
                  <button
                    key={tenant.id}
                    type="button"
                    onClick={() => navigate(`/organizations/${tenant.id}`)}
                    className="w-full text-left flex items-center justify-between gap-3 p-3 bg-gray-50 dark:bg-gray-900/50 hover:bg-gray-100 dark:hover:bg-gray-700/60 rounded-lg transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-gray-900 dark:text-gray-100 truncate">
                        {tenant.name}
                      </p>
                      <p className="text-sm text-gray-500 dark:text-gray-400 truncate">
                        {tenant.email}
                      </p>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-xs font-medium flex-shrink-0 ${statusInfo.cls}`}>
                      {statusInfo.label}
                    </span>
                  </button>
                );
              })
            ) : (
              <p className="text-gray-500 dark:text-gray-400 text-center py-6 text-sm">
                Nenhuma organização registada.
              </p>
            )}
          </div>
        </div>

        {/* Atividade Recente */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              Atividade Recente
            </h2>
            <button
              type="button"
              onClick={() => navigate('/audit')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              Ver auditoria
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-3">
            {stats?.recentActivity?.length > 0 ? (
              stats.recentActivity.map((activity, index) => (
                <div
                  key={index}
                  className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-gray-900/50 rounded-lg"
                >
                  <div className="w-2 h-2 bg-blue-500 rounded-full mt-2 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
                      {activity.action}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                      {activity.tenant}
                    </p>
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                      {activity.time}
                    </p>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-gray-500 dark:text-gray-400 text-center py-6 text-sm">
                Sem atividade recente registada.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ icon, title, value, subtitle, color, trend, onClick }) {
  const colorClasses = {
    blue: 'bg-blue-600',
    green: 'bg-emerald-600',
    purple: 'bg-purple-600',
    orange: 'bg-amber-600'
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className="text-left w-full bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6 hover:shadow-md hover:border-blue-300 dark:hover:border-blue-600 transition-all"
    >
      <div className="flex items-center justify-between mb-4">
        <div className={`${colorClasses[color]} text-white p-3 rounded-lg`}>
          {icon}
        </div>
        {typeof trend === 'number' && trend !== 0 && (
          <div className={`flex items-center gap-1 text-sm font-medium ${
            trend > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
          }`}>
            <TrendingUp className={`w-4 h-4 ${trend < 0 ? 'rotate-180' : ''}`} />
            <span>{Math.abs(trend)}%</span>
          </div>
        )}
      </div>
      <h3 className="text-gray-500 dark:text-gray-400 text-sm font-medium">{title}</h3>
      <p className="text-3xl font-bold text-gray-900 dark:text-white mt-2">{value}</p>
      <p className="text-gray-400 dark:text-gray-500 text-sm mt-1">{subtitle}</p>
    </button>
  );
}
