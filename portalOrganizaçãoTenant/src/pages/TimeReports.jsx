import { useState, useEffect } from 'react';
import { 
  Clock, 
  Users, 
  Briefcase, 
  Calendar, 
  TrendingUp, 
  Download,
  Filter,
  BarChart3,
  PieChart,
  Activity,
  TrendingDown,
  FileText
} from 'lucide-react';
import * as reportsService from '../services/reportsService';
import { showSuccess, showError } from '../utils/alerts';
import BarChartComponent from '../components/charts/BarChartComponent';
import PieChartComponent from '../components/charts/PieChartComponent';
import LineChartComponent from '../components/charts/LineChartComponent';

const SUMMARY_CARD_COLORS = {
  blue: {
    wrap: 'bg-blue-100 dark:bg-blue-900/30',
    icon: 'text-blue-600 dark:text-blue-400',
  },
  green: {
    wrap: 'bg-green-100 dark:bg-green-900/30',
    icon: 'text-green-600 dark:text-green-400',
  },
  purple: {
    wrap: 'bg-purple-100 dark:bg-purple-900/30',
    icon: 'text-purple-600 dark:text-purple-400',
  },
};

const TICKET_STATUS_META = {
  novo: { label: 'Novo', cls: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300' },
  aguardando_aprovacao: { label: 'Aguardando Aprovação', cls: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300' },
  em_progresso: { label: 'Em Progresso', cls: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300' },
  em_andamento: { label: 'Em Progresso', cls: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300' },
  aguardando_cliente: { label: 'Aguardando Cliente', cls: 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300' },
  resolvido: { label: 'Resolvido', cls: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300' },
  fechado: { label: 'Fechado', cls: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300' },
};

const ROLE_LABELS = {
  'super-admin': 'Super Admin',
  'org-admin': 'Admin Org',
  'admin': 'Admin Org',
  'org-manager': 'Gestor',
  'org-technician': 'Técnico',
  'supervisor': 'Supervisor',
  'technician': 'Técnico',
  'agent': 'Agente',
  'client-admin': 'Admin Cliente',
  'client-manager': 'Gestor Cliente',
  'client-user': 'Utilizador Cliente',
};

const TimeReports = () => {
  const [activeTab, setActiveTab] = useState('by-ticket');
  const [loading, setLoading] = useState(false);
  const [reportData, setReportData] = useState(null);
  const [showCharts, setShowCharts] = useState(true);
  const [filters, setFilters] = useState({
    startDate: new Date(new Date().setDate(new Date().getDate() - 30)).toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0],
    userId: '',
    clientId: '',
    ticketId: '',
    status: ''
  });

  const tabs = [
    { id: 'by-ticket', label: 'Por Ticket', icon: Briefcase },
    { id: 'by-user', label: 'Por Usuário', icon: Users },
    { id: 'by-client', label: 'Por Cliente', icon: TrendingUp },
    { id: 'daily', label: 'Diário', icon: Calendar },
    { id: 'summary', label: 'Resumo', icon: BarChart3 }
  ];

  useEffect(() => {
    loadReport();
  }, [activeTab]);

  const loadReport = async () => {
    setLoading(true);
    try {
      let data;
      switch (activeTab) {
        case 'by-ticket':
          data = await reportsService.getHoursByTicket(filters);
          break;
        case 'by-user':
          data = await reportsService.getHoursByUser(filters);
          break;
        case 'by-client':
          data = await reportsService.getHoursByClient(filters);
          break;
        case 'daily':
          data = await reportsService.getDailyReport(filters);
          break;
        case 'summary':
          data = await reportsService.getClientSummary(filters.clientId);
          break;
        default:
          data = null;
      }
      setReportData(data);
    } catch (error) {
      showError('Erro ao carregar relatório');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleFilterChange = (field, value) => {
    setFilters(prev => ({ ...prev, [field]: value }));
  };

  const handleExport = () => {
    if (!reportData || !reportData.data || reportData.data.length === 0) {
      showError('Nenhum dado para exportar');
      return;
    }
    const ok = reportsService.exportToCSV(activeTab, filters, reportData.data);
    if (ok) {
      showSuccess('Relatório exportado com sucesso!');
    } else {
      showError('Tipo de relatório não suportado para exportação');
    }
  };

  const handleExportPDF = async () => {
    if (!reportData || !reportData.data) {
      showError('Nenhum dado para exportar');
      return;
    }
    try {
      await reportsService.exportToPDF(activeTab, filters, reportData.data, reportData.summary);
      showSuccess('Relatório PDF exportado com sucesso!');
    } catch (error) {
      showError('Erro ao exportar PDF');
      console.error(error);
    }
  };

  const prepareChartData = () => {
    if (!reportData || !reportData.data) return null;

    switch (activeTab) {
      case 'by-ticket':
        return reportData.data.slice(0, 10).map(item => ({
          name: `#${item.ticket.ticketNumber}`,
          horas: item.totalHours,
          usuarios: item.totalUsers
        }));
      
      case 'by-user':
        return reportData.data.slice(0, 10).map(item => ({
          name: item.user?.name || 'N/A',
          horas: item.totalHours,
          tickets: item.totalTickets
        }));
      
      case 'by-client':
        return reportData.data.slice(0, 8).map(item => ({
          name: item.client?.name || 'N/A',
          horas: item.totalHours
        }));
      
      case 'daily':
        return reportData.data.map(item => ({
          name: new Date(item.date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
          horas: item.totalHours,
          tickets: item.totalTickets
        }));
      
      default:
        return null;
    }
  };

  const renderCharts = () => {
    if (!showCharts || !reportData || !reportData.data || reportData.data.length === 0) {
      return null;
    }

    const chartData = prepareChartData();
    if (!chartData) return null;

    return (
      <div className="mb-6 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Gráfico de Barras */}
          {activeTab === 'by-ticket' && (
            <>
              <BarChartComponent
                data={chartData}
                dataKey="horas"
                xAxisKey="name"
                title="Top 10 Tickets por Horas"
                color="#3b82f6"
              />
              <BarChartComponent
                data={chartData}
                dataKey="usuarios"
                xAxisKey="name"
                title="Usuários Envolvidos por Ticket"
                color="#10b981"
              />
            </>
          )}

          {activeTab === 'by-user' && (
            <>
              <BarChartComponent
                data={chartData}
                dataKey="horas"
                xAxisKey="name"
                title="Top 10 Usuários por Horas"
                color="#3b82f6"
              />
              <PieChartComponent
                data={chartData}
                dataKey="horas"
                nameKey="name"
                title="Distribuição de Horas por Usuário"
              />
            </>
          )}

          {activeTab === 'by-client' && (
            <>
              <BarChartComponent
                data={chartData}
                dataKey="horas"
                xAxisKey="name"
                title="Horas por Cliente"
                color="#f59e0b"
              />
              <PieChartComponent
                data={chartData}
                dataKey="horas"
                nameKey="name"
                title="Distribuição de Horas por Cliente"
              />
            </>
          )}

          {activeTab === 'daily' && (
            <>
              <LineChartComponent
                data={chartData}
                dataKey="horas"
                xAxisKey="name"
                title="Evolução de Horas por Dia"
                color="#3b82f6"
              />
              <LineChartComponent
                data={chartData}
                dataKey="tickets"
                xAxisKey="name"
                title="Tickets Trabalhados por Dia"
                color="#10b981"
              />
            </>
          )}
        </div>
      </div>
    );
  };

  const renderSummaryCards = () => {
    if (!reportData || !reportData.summary) return null;

    const { summary } = reportData;
    const cards = [];

    if (activeTab === 'by-ticket') {
      cards.push(
        { label: 'Total de Tickets', value: summary.totalTickets, icon: Briefcase, color: 'blue' },
        { label: 'Total de Horas', value: summary.totalHours, icon: Clock, color: 'green' },
        { label: 'Usuários Envolvidos', value: summary.totalUsers, icon: Users, color: 'purple' }
      );
    } else if (activeTab === 'by-user') {
      cards.push(
        { label: 'Total de Usuários', value: summary.totalUsers, icon: Users, color: 'blue' },
        { label: 'Total de Horas', value: summary.totalHours, icon: Clock, color: 'green' },
        { label: 'Total de Tickets', value: summary.totalTickets, icon: Briefcase, color: 'purple' }
      );
    } else if (activeTab === 'by-client') {
      cards.push(
        { label: 'Total de Clientes', value: summary.totalClients, icon: TrendingUp, color: 'blue' },
        { label: 'Total de Horas', value: summary.totalHours, icon: Clock, color: 'green' },
        { label: 'Total de Tickets', value: summary.totalTickets, icon: Briefcase, color: 'purple' }
      );
    } else if (activeTab === 'daily') {
      cards.push(
        { label: 'Total de Dias', value: summary.totalDays, icon: Calendar, color: 'blue' },
        { label: 'Total de Horas', value: summary.totalHours, icon: Clock, color: 'green' },
        { label: 'Média por Dia', value: `${summary.averageHoursPerDay}h`, icon: Activity, color: 'purple' }
      );
    }

    return (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
        {cards.map((card, index) => {
          const Icon = card.icon;
          const colorStyle = SUMMARY_CARD_COLORS[card.color] || SUMMARY_CARD_COLORS.blue;
          return (
            <div key={index} className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-sm p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600 dark:text-gray-400 mb-1">{card.label}</p>
                  <p className="text-3xl font-bold text-gray-900 dark:text-white">{card.value}</p>
                </div>
                <div className={`p-3 rounded-full ${colorStyle.wrap}`}>
                  <Icon className={`w-6 h-6 ${colorStyle.icon}`} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderTableByTicket = () => {
    if (!reportData || !reportData.data || reportData.data.length === 0) {
      return <p className="text-center text-gray-500 dark:text-gray-400 py-8">Nenhum dado encontrado</p>;
    }

    return (
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
          <thead className="bg-gray-50 dark:bg-gray-700">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Ticket</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Assunto</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Cliente</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Status</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Utilizadores</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Sessões</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Tempo Total</th>
            </tr>
          </thead>
          <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
            {reportData.data.map((item, index) => {
              const statusMeta = TICKET_STATUS_META[item.ticket?.status] || {
                label: item.ticket?.status || '-',
                cls: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300'
              };
              return (
              <tr key={index} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-blue-600 dark:text-blue-400">
                  #{item.ticket?.ticketNumber}
                </td>
                <td className="px-6 py-4 text-sm text-gray-900 dark:text-gray-100">{item.ticket?.subject}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                  {item.ticket?.client?.name || 'N/A'}
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <span className={`px-2 py-1 text-xs font-medium rounded-full ${statusMeta.cls}`}>
                    {statusMeta.label}
                  </span>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{item.totalUsers}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{item.totalSessions}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">
                  {item.formattedTime}
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  const renderTableByUser = () => {
    if (!reportData || !reportData.data || reportData.data.length === 0) {
      return <p className="text-center text-gray-500 dark:text-gray-400 py-8">Nenhum dado encontrado</p>;
    }

    return (
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
          <thead className="bg-gray-50 dark:bg-gray-700">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Utilizador</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Email</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Perfil</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Tickets</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Sessões</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Tempo Total</th>
            </tr>
          </thead>
          <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
            {reportData.data.map((item, index) => (
              <tr key={index} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                <td className="px-6 py-4 whitespace-nowrap">
                  <div className="flex items-center">
                    <div className="h-10 w-10 flex-shrink-0">
                      <div className="h-10 w-10 rounded-full bg-blue-500 flex items-center justify-center text-white font-medium">
                        {item.user?.name?.charAt(0) || 'U'}
                      </div>
                    </div>
                    <div className="ml-4">
                      <div className="text-sm font-medium text-gray-900 dark:text-white">{item.user?.name || 'N/A'}</div>
                    </div>
                  </div>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{item.user?.email || 'N/A'}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                  {ROLE_LABELS[item.user?.role] || item.user?.role || 'N/A'}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{item.totalTickets}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{item.totalSessions}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">
                  {item.formattedTime}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const renderTableByClient = () => {
    if (!reportData || !reportData.data || reportData.data.length === 0) {
      return <p className="text-center text-gray-500 dark:text-gray-400 py-8">Nenhum dado encontrado</p>;
    }

    return (
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
          <thead className="bg-gray-50 dark:bg-gray-700">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Cliente</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Email</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Tickets</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Utilizadores</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Sessões</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Tempo Total</th>
            </tr>
          </thead>
          <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
            {reportData.data.map((item, index) => (
              <tr key={index} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">
                  {item.client?.name || 'N/A'}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{item.client?.email || 'N/A'}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{item.totalTickets}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{item.totalUsers}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{item.totalSessions}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">
                  {item.formattedTime}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const renderTableDaily = () => {
    if (!reportData || !reportData.data || reportData.data.length === 0) {
      return <p className="text-center text-gray-500 dark:text-gray-400 py-8">Nenhum dado encontrado</p>;
    }

    return (
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
          <thead className="bg-gray-50 dark:bg-gray-700">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Data</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Tickets</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Utilizadores</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Sessões</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Tempo Total</th>
            </tr>
          </thead>
          <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
            {reportData.data.map((item, index) => (
              <tr key={index} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">
                  {new Date(item.date).toLocaleDateString('pt-PT')}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{item.totalTickets}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{item.totalUsers}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{item.totalSessions}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">
                  {item.formattedTime}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const renderTableSummary = () => {
    if (!reportData?.data?.length) {
      return <p className="text-center text-gray-500 py-8">Nenhum resumo disponível</p>;
    }

    return (
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
          <thead className="bg-gray-50 dark:bg-gray-700">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Cliente</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Total Tickets</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Abertos</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Em Progresso</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Fechados</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Equipa</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Tempo Total</th>
            </tr>
          </thead>
          <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
            {reportData.data.map((item, idx) => (
              <tr key={item.client?.id || idx} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                <td className="px-6 py-4 whitespace-nowrap">
                  <div className="text-sm font-medium text-gray-900 dark:text-white">{item.client?.name || 'N/A'}</div>
                  <div className="text-xs text-gray-500 dark:text-gray-400">{item.client?.email || ''}</div>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold">{item.tickets?.total ?? 0}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-blue-600 dark:text-blue-400">{item.tickets?.open ?? 0}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-amber-600 dark:text-amber-400">{item.tickets?.inProgress ?? 0}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-green-600 dark:text-green-400">{item.tickets?.closed ?? 0}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm">{item.timeTracking?.totalUsersInvolved ?? 0}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-primary-600 dark:text-primary-400">
                  {item.timeTracking?.formattedTime || '0h 0m'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'by-ticket':
        return renderTableByTicket();
      case 'by-user':
        return renderTableByUser();
      case 'by-client':
        return renderTableByClient();
      case 'daily':
        return renderTableDaily();
      case 'summary':
        return renderTableSummary();
      default:
        return null;
    }
  };

  return (
    <div className="p-4 sm:p-6">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">Relatórios de Horas</h1>
        <p className="text-gray-600 dark:text-gray-400">Análise detalhada do tempo trabalhado em tickets</p>
      </div>

      {/* Tabs */}
      <div className="mb-6 border-b border-gray-200 dark:border-gray-700 overflow-x-auto">
        <nav className="-mb-px flex space-x-8 min-w-max">
          {tabs.map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`
                  flex items-center py-4 px-1 border-b-2 font-medium text-sm whitespace-nowrap
                  ${activeTab === tab.id
                    ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                    : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:border-gray-300 dark:hover:border-gray-600'
                  }
                `}
              >
                <Icon className="w-5 h-5 mr-2" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-sm p-6 mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 className="text-lg font-medium text-gray-900 dark:text-white flex items-center">
            <Filter className="w-5 h-5 mr-2" />
            Filtros
          </h3>
          <button
            onClick={loadReport}
            disabled={loading}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? 'A carregar...' : 'Aplicar Filtros'}
          </button>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Data Início</label>
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => handleFilterChange('startDate', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500"
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Data Fim</label>
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => handleFilterChange('endDate', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      {renderSummaryCards()}

      {/* Toggle Charts/Table & Export Buttons */}
      <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
        <button
          onClick={() => setShowCharts(!showCharts)}
          className="flex items-center px-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600"
        >
          {showCharts ? (
            <>
              <TrendingDown className="w-5 h-5 mr-2" />
              Ocultar Gráficos
            </>
          ) : (
            <>
              <BarChart3 className="w-5 h-5 mr-2" />
              Mostrar Gráficos
            </>
          )}
        </button>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleExport}
            disabled={!reportData || !reportData.data || reportData.data.length === 0}
            className="flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
          >
            <Download className="w-5 h-5 mr-2" />
            Exportar CSV
          </button>
          
          <button
            onClick={handleExportPDF}
            disabled={!reportData || !reportData.data || reportData.data.length === 0}
            className="flex items-center px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
          >
            <FileText className="w-5 h-5 mr-2" />
            Exportar PDF
          </button>
        </div>
      </div>

      {/* Charts */}
      {renderCharts()}

      {/* Table */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          </div>
        ) : (
          renderContent()
        )}
      </div>
    </div>
  );
};

export default TimeReports;
