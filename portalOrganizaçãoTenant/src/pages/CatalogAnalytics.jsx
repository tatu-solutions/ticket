import { useState, useEffect } from 'react';
import {
  TrendingUp,
  ShoppingCart,
  Clock,
  CheckCircle,
  XCircle,
  Users,
  Loader2,
  BarChart3,
  PieChart,
  Calendar,
  RefreshCw,
  AlertCircle
} from 'lucide-react';
import api from '../services/api';
import toast from 'react-hot-toast';
import DynamicIcon from '../components/DynamicIcon';

const CatalogAnalytics = () => {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [period, setPeriod] = useState('30'); // dias

  useEffect(() => {
    loadAnalytics();
  }, [period]);

  const loadAnalytics = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await api.get('/catalog/analytics', {
        params: { period }
      });
      setStats(response.data.data || {});
    } catch (error) {
      console.error('Erro ao carregar analytics:', error);
      setLoadError(error.response?.data?.error || 'Não foi possível carregar as métricas do catálogo.');
      toast.error('Erro ao carregar estatísticas');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="w-8 h-8 animate-spin text-primary-500" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-8 text-center space-y-3">
        <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
        <p className="text-sm font-medium text-gray-800 dark:text-gray-200">{loadError}</p>
        <button
          type="button"
          onClick={loadAnalytics}
          className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium"
        >
          <RefreshCw className="w-4 h-4" />
          Tentar novamente
        </button>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="text-center py-12">
        <BarChart3 className="w-16 h-16 mx-auto text-gray-300 mb-4" />
        <p className="text-gray-500">Nenhum dado disponível</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Analytics do Catálogo</h1>
          <p className="text-gray-500 dark:text-gray-400 mt-1">
            Estatísticas e métricas de uso do catálogo de serviços
          </p>
        </div>

        <select
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700"
        >
          <option value="7">Últimos 7 dias</option>
          <option value="30">Últimos 30 dias</option>
          <option value="90">Últimos 90 dias</option>
          <option value="365">Último ano</option>
        </select>
      </div>

      {/* Overview Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-gray-800 rounded-lg p-6 border border-gray-200 dark:border-gray-700">
          <div className="flex items-center justify-between mb-2">
            <ShoppingCart className="w-8 h-8 text-blue-500" />
            <TrendingUp className="w-5 h-5 text-green-500" />
          </div>
          <div className="text-2xl font-bold">{stats.summary?.totalRequests || 0}</div>
          <div className="text-sm text-gray-500">Total de Solicitações</div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-lg p-6 border border-gray-200 dark:border-gray-700">
          <div className="flex items-center justify-between mb-2">
            <Clock className="w-8 h-8 text-yellow-500" />
          </div>
          <div className="text-2xl font-bold">{stats.requestsByStatus?.pending || 0}</div>
          <div className="text-sm text-gray-500">Aguardando Aprovação</div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-lg p-6 border border-gray-200 dark:border-gray-700">
          <div className="flex items-center justify-between mb-2">
            <CheckCircle className="w-8 h-8 text-green-500" />
          </div>
          <div className="text-2xl font-bold">{stats.requestsByStatus?.approved || 0}</div>
          <div className="text-sm text-gray-500">Aprovadas</div>
          {stats.summary?.approvalRate && (
            <div className="text-xs text-gray-500 mt-1">
              {stats.summary.approvalRate}% de taxa de aprovação
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-lg p-6 border border-gray-200 dark:border-gray-700">
          <div className="flex items-center justify-between mb-2">
            <Users className="w-8 h-8 text-purple-500" />
          </div>
          <div className="text-2xl font-bold">{stats.requestsByStatus?.rejected || 0}</div>
          <div className="text-sm text-gray-500">Rejeitadas</div>
        </div>
      </div>

      {/* Evolução Temporal de Solicitações (Últimos 7 dias) */}
      {Array.isArray(stats.timeline) && stats.timeline.length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold flex items-center gap-2 text-gray-900 dark:text-white">
              <BarChart3 className="w-5 h-5 text-primary-600" />
              Evolução Diária de Solicitações
            </h2>
            <span className="text-xs text-gray-500 dark:text-gray-400">Últimos {stats.timeline.length} dias</span>
          </div>
          {(() => {
            const maxVal = Math.max(1, ...stats.timeline.map((d) => Number(d.count || 0)));
            return (
              <div className="grid grid-cols-7 gap-3 items-end h-40 pt-4">
                {stats.timeline.map((point) => {
                  const count = Number(point.count || 0);
                  const heightPct = Math.max(count > 0 ? 12 : 4, Math.round((count / maxVal) * 100));
                  const label = new Date(`${point.date}T00:00:00`).toLocaleDateString('pt-PT', {
                    day: '2-digit',
                    month: 'short'
                  });
                  return (
                    <div key={point.date} className="flex flex-col items-center justify-end h-full gap-1.5">
                      <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">{count}</span>
                      <div className="w-full max-w-[44px] flex-1 flex items-end">
                        <div
                          className={`w-full rounded-t-md transition-all ${
                            count > 0 ? 'bg-primary-600 dark:bg-primary-500' : 'bg-gray-200 dark:bg-gray-700'
                          }`}
                          style={{ height: `${heightPct}%` }}
                          title={`${label}: ${count} solicitação(ões)`}
                        />
                      </div>
                      <span className="text-[11px] text-gray-500 dark:text-gray-400 whitespace-nowrap">{label}</span>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}

      {/* Top Items */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Items Mais Solicitados */}
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
          <div className="p-6 border-b border-gray-200 dark:border-gray-700">
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <TrendingUp className="w-5 h-5" />
              Items Mais Solicitados
            </h2>
          </div>
          <div className="p-6">
            {stats.topItems && stats.topItems.length > 0 ? (
              <div className="space-y-4">
                {stats.topItems.map((item, index) => (
                  <div key={item.id || index} className="flex items-center gap-4">
                    <div className="w-8 h-8 rounded-full bg-primary-100 dark:bg-primary-900/20 flex items-center justify-center font-bold text-primary-600">
                      {index + 1}
                    </div>
                    <div className="w-8 h-8 flex items-center justify-center">
                      <DynamicIcon icon={item.icon} className="w-6 h-6" />
                    </div>
                    <div className="flex-1">
                      <div className="font-medium">{item.name}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-xl font-bold">{item.count}</div>
                      <div className="text-xs text-gray-500">solicitações</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-center text-gray-500 py-8">Nenhum dado disponível</p>
            )}
          </div>
        </div>

        {/* Categorias Mais Populares */}
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
          <div className="p-6 border-b border-gray-200 dark:border-gray-700">
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <PieChart className="w-5 h-5" />
              Categorias Mais Populares
            </h2>
          </div>
          <div className="p-6">
            {stats.topCategories && stats.topCategories.length > 0 ? (
              <div className="space-y-4">
                {stats.topCategories.map((category, index) => (
                  <div key={category.id || index}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <div
                          className="w-3 h-3 rounded"
                          style={{ backgroundColor: category.color }}
                        />
                        <span className="font-medium">{category.name}</span>
                      </div>
                      <span className="font-bold">{category.requestCount}</span>
                    </div>
                    <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                      <div
                        className="h-2 rounded-full"
                        style={{
                          width: `${(() => {
                            const denom = Number(stats.summary?.totalRequests || stats.totalRequests || 0);
                            return denom > 0 ? Math.min(100, (Number(category.requestCount || 0) / denom) * 100) : 0;
                          })()}%`,
                          backgroundColor: category.color
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-center text-gray-500 py-8">Nenhum dado disponível</p>
            )}
          </div>
        </div>
      </div>

      {/* Tempo Médio */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-gray-800 rounded-lg p-6 border border-gray-200 dark:border-gray-700">
          <div className="flex items-center gap-3 mb-2">
            <Clock className="w-6 h-6 text-blue-500" />
            <h3 className="font-semibold">Tempo Médio de Aprovação</h3>
          </div>
          <div className="text-3xl font-bold">
            {stats.summary?.avgApprovalTime ? `${stats.summary.avgApprovalTime}h` : (
              <span className="text-gray-400 text-xl">Sem dados</span>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-lg p-6 border border-gray-200 dark:border-gray-700">
          <div className="flex items-center gap-3 mb-2">
            <Calendar className="w-6 h-6 text-green-500" />
            <h3 className="font-semibold">Tempo Médio de Resolução</h3>
          </div>
          <div className="text-3xl font-bold">
            {stats.summary?.avgResolutionTime ? (
              stats.summary.avgResolutionTime >= 24
                ? `${Math.round(stats.summary.avgResolutionTime / 24)} dias`
                : `${stats.summary.avgResolutionTime}h`
            ) : (
              <span className="text-gray-400 text-xl">Sem dados</span>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-lg p-6 border border-gray-200 dark:border-gray-700">
          <div className="flex items-center gap-3 mb-2">
            <CheckCircle className="w-6 h-6 text-purple-500" />
            <h3 className="font-semibold">Taxa de Conclusão</h3>
          </div>
          <div className="text-3xl font-bold">
            {stats.summary?.completionRate !== undefined ? `${stats.summary.completionRate}%` : (
              <span className="text-gray-400 text-xl">0%</span>
            )}
          </div>
        </div>
      </div>

      {/* Usuários Mais Ativos */}
      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
        <div className="p-6 border-b border-gray-200 dark:border-gray-700">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Users className="w-5 h-5" />
            Usuários Mais Ativos
          </h2>
        </div>
        <div className="p-6">
          {stats.topRequesters && stats.topRequesters.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {stats.topRequesters.map((user, index) => (
                <div
                  key={user.id || index}
                  className="flex items-center gap-4 p-4 bg-gray-50 dark:bg-gray-900/50 rounded-lg"
                >
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary-400 to-primary-600 flex items-center justify-center text-white font-bold">
                    {index + 1}
                  </div>
                  <div className="flex-1">
                    <div className="font-medium">{user.name}</div>
                    <div className="text-sm text-gray-500">{user.email}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xl font-bold">{user.requestCount}</div>
                    <div className="text-xs text-gray-500">solicitações</div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-center text-gray-500 py-8">Nenhum dado disponível</p>
          )}
        </div>
      </div>

      {/* Rejeições */}
      {(() => {
        const rejectedTotal = Number(stats.requestsByStatus?.rejected ?? stats.rejectedRequests ?? 0);
        const totalAll = Number(stats.summary?.totalRequests ?? stats.totalRequests ?? 0);
        const rejectionRate = totalAll > 0 ? ((rejectedTotal / totalAll) * 100).toFixed(1) : '0.0';
        return rejectedTotal > 0 ? (
          <div className="bg-red-50 dark:bg-red-900/20 rounded-lg border border-red-200 dark:border-red-800 p-6">
            <h2 className="text-lg font-semibold flex items-center gap-2 mb-4">
              <XCircle className="w-5 h-5 text-red-600" />
              Análise de Rejeições
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <div className="text-sm text-gray-600 dark:text-gray-400">Total Rejeitadas</div>
                <div className="text-2xl font-bold text-red-600">{rejectedTotal}</div>
              </div>
              <div>
                <div className="text-sm text-gray-600 dark:text-gray-400">Taxa de Rejeição</div>
                <div className="text-2xl font-bold text-red-600">{rejectionRate}%</div>
              </div>
              <div>
                <div className="text-sm text-gray-600 dark:text-gray-400">Motivo Principal</div>
                <div className="font-medium text-red-600">
                  {stats.topRejectionReason || 'N/A'}
                </div>
              </div>
            </div>
          </div>
        ) : null;
      })()}
    </div>
  );
};

export default CatalogAnalytics;
