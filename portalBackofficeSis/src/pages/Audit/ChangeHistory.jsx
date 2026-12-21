import { useState, useEffect } from 'react';
import { Search, Download, History } from 'lucide-react';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';
import Badge from '../../components/common/Badge';
import Loading from '../../components/common/Loading';
import EmptyState from '../../components/common/EmptyState';
import dashboardService from '../../services/dashboardService';
import { showError } from '../../utils/alerts';

const ChangeHistory = () => {
  const [changes, setChanges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [resourceFilter, setResourceFilter] = useState('all');

  useEffect(() => {
    loadChanges();
  }, []);

  const loadChanges = async () => {
    try {
      setLoading(true);
      const data = await dashboardService.getChangeHistory();
      setChanges(Array.isArray(data?.changes) ? data.changes : []);
    } catch {
      showError('Erro ao carregar histórico de alterações');
      setChanges([]);
    } finally {
      setLoading(false);
    }
  };

  const filteredChanges = changes.filter((change) => {
    const query = search.trim().toLowerCase();
    const matchesSearch =
      !query ||
      change.user?.name?.toLowerCase().includes(query) ||
      change.resourceName?.toLowerCase().includes(query) ||
      change.field?.toLowerCase().includes(query);
    const matchesResource = resourceFilter === 'all' || change.resourceType === resourceFilter;
    return matchesSearch && matchesResource;
  });

  const handleExport = () => {
    const dataStr = JSON.stringify(filteredChanges, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `change-history-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (loading) return <Loading />;

  return (
    <div>
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Histórico de Alterações</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1">
            Rastreamento detalhado de mudanças na plataforma
          </p>
        </div>
        <Button
          icon={<Download className="w-4 h-4" />}
          onClick={handleExport}
          disabled={filteredChanges.length === 0}
        >
          Exportar
        </Button>
      </div>

      <Card className="mb-6">
        <div className="mb-4 flex flex-col sm:flex-row gap-3">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Pesquisar alterações..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <select
            value={resourceFilter}
            onChange={(e) => setResourceFilter(e.target.value)}
            className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">Todos os Recursos</option>
            <option value="Organization">Organizações</option>
            <option value="User">Utilizadores</option>
            <option value="Plan">Planos</option>
            <option value="Settings">Configurações</option>
          </select>
        </div>

        {filteredChanges.length === 0 ? (
          <EmptyState
            icon={<History className="w-12 h-12 text-gray-400" />}
            title="Nenhuma alteração registada"
            description={
              changes.length === 0
                ? 'As alterações efetuadas em organizações, utilizadores, planos e configurações aparecerão aqui.'
                : 'Nenhum registo corresponde aos filtros aplicados.'
            }
          />
        ) : (
          <div className="space-y-4">
            {filteredChanges.map((change) => (
              <div
                key={change.id}
                className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 hover:bg-gray-50 dark:hover:bg-gray-700/40 transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="mt-1 flex-shrink-0">
                      <History className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="font-medium text-gray-900 dark:text-white">
                          {change.user?.name || 'Sistema'}
                        </span>
                        <span className="text-gray-500 dark:text-gray-400">alterou</span>
                        <Badge variant="primary">{change.resourceType}</Badge>
                        <span className="font-medium text-gray-900 dark:text-white">
                          {change.resourceName}
                        </span>
                      </div>
                      <div className="text-sm text-gray-600 dark:text-gray-300 mb-2">
                        Campo: <span className="font-medium">{change.field}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <div className="bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300 px-2 py-1 rounded">
                          <span className="line-through">{change.oldValue}</span>
                        </div>
                        <span className="text-gray-400">→</span>
                        <div className="bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-300 px-2 py-1 rounded">
                          {change.newValue}
                        </div>
                      </div>
                      {change.reason && (
                        <div className="mt-2 text-sm text-gray-500 dark:text-gray-400">
                          Motivo: {change.reason}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 sm:text-right flex-shrink-0">
                    {new Date(change.timestamp).toLocaleString('pt-PT')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

export default ChangeHistory;
