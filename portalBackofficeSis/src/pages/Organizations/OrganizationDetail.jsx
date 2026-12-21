import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Edit, Building2, Calendar, Mail, Phone, MapPin } from 'lucide-react';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';
import Badge from '../../components/common/Badge';
import Loading from '../../components/common/Loading';
import Table from '../../components/common/Table';
import EmailConfigForm from '../../components/settings/EmailConfigForm';
import organizationService from '../../services/organizationService';
import { showError } from '../../utils/alerts';

const OrganizationDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [organization, setOrganization] = useState(null);
  const [users, setUsers] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('info');

  useEffect(() => {
    loadOrganization();
  }, [id]);

  const loadOrganization = async () => {
    try {
      setLoading(true);
      const [orgData, usersData, clientsData] = await Promise.all([
        organizationService.getById(id),
        organizationService.getUsers(id),
        organizationService.getClients(id)
      ]);
      setOrganization(orgData);
      setUsers(usersData.users || []);
      setClients(clientsData.clients || []);
    } catch (error) {
      showError('Erro ao carregar organização');
    } finally {
      setLoading(false);
    }
  };

  const userColumns = [
    { header: 'Nome', accessor: 'name' },
    { header: 'Email', accessor: 'email' },
    { 
      header: 'Role', 
      accessor: 'role',
      render: (user) => <Badge variant="primary">{user.role}</Badge>
    },
    { 
      header: 'Status', 
      accessor: 'isActive',
      render: (user) => (
        <Badge variant={user.isActive ? 'success' : 'danger'}>
          {user.isActive ? 'Ativo' : 'Inativo'}
        </Badge>
      )
    }
  ];

  const clientColumns = [
    { header: 'Nome', accessor: 'name' },
    { header: 'Email', accessor: 'email' },
    { header: 'Telefone', accessor: 'phone' },
    { 
      header: 'Status', 
      accessor: 'isActive',
      render: (client) => (
        <Badge variant={client.isActive ? 'success' : 'danger'}>
          {client.isActive ? 'Ativo' : 'Inativo'}
        </Badge>
      )
    }
  ];

  const loadEmailConfig = useCallback(() => organizationService.getEmailSettings(id), [id]);
  const saveEmailConfig = useCallback((data) => organizationService.updateEmailSettings(id, data), [id]);
  const testOrgEmail = useCallback((email) => organizationService.testEmail(id, email), [id]);
  const testOrgImap = useCallback((payload) => organizationService.testImap(id, payload), [id]);
  const checkOrgDns = useCallback((domain) => organizationService.checkEmailDns(id, domain), [id]);
  const loadOrgLogs = useCallback((params) => organizationService.getEmailLogs(id, params), [id]);
  const retryOrgLog = useCallback((logId) => organizationService.retryEmailLog(id, logId), [id]);
  const loadOrgTemplates = useCallback(() => organizationService.getEmailTemplates(id), [id]);
  const saveOrgTemplates = useCallback((templates) => organizationService.updateEmailTemplates(id, templates), [id]);

  if (loading) return <Loading />;
  if (!organization) return <div>Organização não encontrada</div>;

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            icon={<ArrowLeft className="w-4 h-4" />}
            onClick={() => navigate('/organizations')}
          >
            Voltar
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{organization.name}</h1>
            <p className="text-gray-600 mt-1">{organization.email}</p>
          </div>
        </div>
        <Button
          icon={<Edit className="w-4 h-4" />}
          onClick={() => navigate(`/organizations/${id}/edit`)}
        >
          Editar
        </Button>
      </div>

      {/* Tabs */}
      <div className="mb-6 border-b border-gray-200 dark:border-gray-700 overflow-x-auto">
        <nav className="flex gap-6 sm:gap-8 min-w-max">
          <button
            onClick={() => setActiveTab('info')}
            className={`pb-4 px-1 border-b-2 font-medium text-sm whitespace-nowrap transition-colors ${
              activeTab === 'info'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
            }`}
          >
            Informações
          </button>
          <button
            onClick={() => setActiveTab('users')}
            className={`pb-4 px-1 border-b-2 font-medium text-sm whitespace-nowrap transition-colors ${
              activeTab === 'users'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
            }`}
          >
            Usuários ({users.length})
          </button>
          <button
            onClick={() => setActiveTab('clients')}
            className={`pb-4 px-1 border-b-2 font-medium text-sm whitespace-nowrap transition-colors ${
              activeTab === 'clients'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
            }`}
          >
            Clientes ({clients.length})
          </button>
          <button
            onClick={() => setActiveTab('email')}
            className={`pb-4 px-1 border-b-2 font-medium text-sm whitespace-nowrap transition-colors ${
              activeTab === 'email'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
            }`}
          >
            Email (SMTP / API)
          </button>
        </nav>
      </div>

      {/* Tab Content */}
      {activeTab === 'info' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2">
            <h2 className="text-lg font-semibold mb-4">Detalhes da Organização</h2>
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <Building2 className="w-5 h-5 text-gray-400 mt-0.5" />
                <div>
                  <p className="text-sm text-gray-500">Nome</p>
                  <p className="font-medium">{organization.name}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Mail className="w-5 h-5 text-gray-400 mt-0.5" />
                <div>
                  <p className="text-sm text-gray-500">Email</p>
                  <p className="font-medium">{organization.email}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Phone className="w-5 h-5 text-gray-400 mt-0.5" />
                <div>
                  <p className="text-sm text-gray-500">Telefone</p>
                  <p className="font-medium">{organization.phone || 'N/A'}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-gray-400 mt-0.5" />
                <div>
                  <p className="text-sm text-gray-500">Endereço</p>
                  <p className="font-medium">{organization.address || 'N/A'}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Calendar className="w-5 h-5 text-gray-400 mt-0.5" />
                <div>
                  <p className="text-sm text-gray-500">Criado em</p>
                  <p className="font-medium">
                    {new Date(organization.createdAt).toLocaleDateString('pt-BR')}
                  </p>
                </div>
              </div>
            </div>
          </Card>

          <div className="space-y-6">
            <Card>
              <h2 className="text-lg font-semibold mb-4">Status</h2>
              <Badge variant={organization.isActive ? 'success' : 'danger'} className="text-base">
                {organization.isActive ? 'Ativo' : 'Suspenso'}
              </Badge>
            </Card>

            <Card>
              <h2 className="text-lg font-semibold mb-4">Plano</h2>
              <Badge variant="primary" className="text-base">
                {organization.subscription?.plan || 'N/A'}
              </Badge>
            </Card>

            <Card>
              <h2 className="text-lg font-semibold mb-4">Estatísticas</h2>
              <div className="space-y-3">
                <div className="flex justify-between">
                  <span className="text-gray-600">Usuários</span>
                  <span className="font-semibold">{organization.stats?.totalUsers || 0}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Clientes</span>
                  <span className="font-semibold">{organization.stats?.totalClients || 0}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Tickets</span>
                  <span className="font-semibold">{organization.stats?.totalTickets || 0}</span>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {activeTab === 'users' && (
        <Card>
          <Table
            columns={userColumns}
            data={users}
            emptyMessage="Nenhum usuário encontrado"
          />
        </Card>
      )}

      {activeTab === 'clients' && (
        <Card>
          <Table
            columns={clientColumns}
            data={clients}
            emptyMessage="Nenhum cliente encontrado"
          />
        </Card>
      )}

      {activeTab === 'email' && (
        <EmailConfigForm
          isProvider={false}
          loadConfig={loadEmailConfig}
          saveConfig={saveEmailConfig}
          sendTestEmail={testOrgEmail}
          testImapConnection={testOrgImap}
          checkDns={checkOrgDns}
          loadLogs={loadOrgLogs}
          retryLog={retryOrgLog}
          loadTemplates={loadOrgTemplates}
          saveTemplates={saveOrgTemplates}
        />
      )}
    </div>
  );
};

export default OrganizationDetail;
