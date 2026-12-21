import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, X } from 'lucide-react';
import Card from '../../components/common/Card';
import Table from '../../components/common/Table';
import Button from '../../components/common/Button';
import Badge from '../../components/common/Badge';
import Loading from '../../components/common/Loading';
import ConfirmModal from '../../components/common/ConfirmModal';
import organizationService from '../../services/organizationService';
import { showSuccess, showError } from '../../utils/alerts';

const OrganizationsList = () => {
  const navigate = useNavigate();
  const [organizations, setOrganizations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [orgToSuspend, setOrgToSuspend] = useState(null);
  const [suspending, setSuspending] = useState(false);

  useEffect(() => {
    loadOrganizations();
  }, []);

  const loadOrganizations = async () => {
    try {
      setLoading(true);
      const data = await organizationService.getAll();
      setOrganizations(data.organizations || []);
    } catch {
      showError('Erro ao carregar organizações');
    } finally {
      setLoading(false);
    }
  };

  const confirmSuspend = async () => {
    if (!orgToSuspend) return;
    try {
      setSuspending(true);
      await organizationService.suspend(orgToSuspend.id, 'Suspensão manual');
      showSuccess('Organização suspensa com sucesso');
      setOrgToSuspend(null);
      loadOrganizations();
    } catch {
      showError('Erro ao suspender organização');
    } finally {
      setSuspending(false);
    }
  };

  const handleActivate = async (id) => {
    try {
      await organizationService.activate(id);
      showSuccess('Organização ativada com sucesso');
      loadOrganizations();
    } catch {
      showError('Erro ao ativar organização');
    }
  };

  const columns = [
    {
      header: 'Nome',
      accessor: 'name',
      render: (org) => (
        <div>
          <div className="font-medium text-gray-900 dark:text-white">{org.name}</div>
          <div className="text-sm text-gray-500 dark:text-gray-400">{org.email}</div>
        </div>
      )
    },
    {
      header: 'Estado',
      accessor: 'isActive',
      render: (org) => (
        <Badge variant={org.isActive ? 'success' : 'danger'}>
          {org.isActive ? 'Ativo' : 'Suspenso'}
        </Badge>
      )
    },
    {
      header: 'Plano',
      accessor: 'subscription',
      render: (org) => (
        <Badge variant="primary">
          {org.subscription?.plan || 'N/A'}
        </Badge>
      )
    },
    {
      header: 'Utilizadores',
      accessor: 'stats',
      render: (org) => org.stats?.totalUsers || 0
    },
    {
      header: 'Criado em',
      accessor: 'createdAt',
      render: (org) => new Date(org.createdAt).toLocaleDateString('pt-PT')
    },
    {
      header: 'Ações',
      render: (org) => (
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => navigate(`/organizations/${org.id}`)}
          >
            Ver
          </Button>
          {org.isActive ? (
            <Button
              size="sm"
              variant="danger"
              onClick={() => setOrgToSuspend(org)}
            >
              Suspender
            </Button>
          ) : (
            <Button
              size="sm"
              variant="success"
              onClick={() => handleActivate(org.id)}
            >
              Ativar
            </Button>
          )}
        </div>
      )
    }
  ];

  const filteredOrganizations = organizations.filter((org) => {
    const query = search.toLowerCase();
    const matchesSearch =
      org.name?.toLowerCase().includes(query) ||
      org.email?.toLowerCase().includes(query);
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'active' && org.isActive) ||
      (statusFilter === 'suspended' && !org.isActive);
    return matchesSearch && matchesStatus;
  });

  return (
    <div>
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Organizações</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1">
            Gerir todas as organizações registadas no sistema
          </p>
        </div>
        <Button
          icon={<Plus className="w-4 h-4" />}
          onClick={() => navigate('/organizations/new')}
        >
          Nova Organização
        </Button>
      </div>

      <Card>
        <div className="mb-4 flex flex-col sm:flex-row gap-3">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Pesquisar organizações..."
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
            <option value="all">Todos os Estados</option>
            <option value="active">Ativos</option>
            <option value="suspended">Suspensos</option>
          </select>
        </div>

        {loading ? (
          <Loading />
        ) : (
          <Table
            columns={columns}
            data={filteredOrganizations}
            emptyMessage="Nenhuma organização encontrada"
          />
        )}
      </Card>

      <ConfirmModal
        isOpen={Boolean(orgToSuspend)}
        onClose={() => setOrgToSuspend(null)}
        onConfirm={confirmSuspend}
        loading={suspending}
        variant="danger"
        title="Suspender organização"
        message={
          <>
            Tem a certeza de que pretende suspender a organização{' '}
            <strong className="text-gray-900 dark:text-white">{orgToSuspend?.name}</strong>?
            Os utilizadores perderão acesso até que a organização seja reativada.
          </>
        }
        confirmLabel="Suspender"
      />
    </div>
  );
};

export default OrganizationsList;
