import { useState, useEffect } from 'react';
import { 
  Clock, 
  Users, 
  Briefcase, 
  Activity,
  AlertCircle,
  CheckCircle,
  Calendar,
  Target,
  Zap
} from 'lucide-react';
import * as reportsService from '../services/reportsService';
import BarChartComponent from '../components/charts/BarChartComponent';
import PieChartComponent from '../components/charts/PieChartComponent';
import LineChartComponent from '../components/charts/LineChartComponent';
import { showError } from '../utils/alerts';

const CARD_COLOR_STYLES = {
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
  orange: {
    wrap: 'bg-orange-100 dark:bg-orange-900/30',
    icon: 'text-orange-600 dark:text-orange-400',
  },
  indigo: {
    wrap: 'bg-indigo-100 dark:bg-indigo-900/30',
    icon: 'text-indigo-600 dark:text-indigo-400',
  },
  pink: {
    wrap: 'bg-pink-100 dark:bg-pink-900/30',
    icon: 'text-pink-600 dark:text-pink-400',
  },
};

const ReportsDashboard = () => {
  const [loading, setLoading] = useState(true);
  const [dashboardData, setDashboardData] = useState({
    overview: null,
    topTickets: null,
    topUsers: null,
    clientDistribution: null,
    dailyTrend: null
  });

  const [period, setPeriod] = useState('30'); // dias

  useEffect(() => {
    loadDashboardData();
  }, [period]);

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      const endDate = new Date().toISOString().split('T')[0];
      const startDate = new Date(Date.now() - Number(period) * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      
      const filters = { startDate, endDate };

      const [ticketsData, usersData, clientsData, dailyData] = await Promise.all([
        reportsService.getHoursByTicket(filters),
        reportsService.getHoursByUser(filters),
        reportsService.getHoursByClient(filters),
        reportsService.getDailyReport(filters)
      ]);

      const totalHours = Number(ticketsData?.summary?.totalHours) || 0;
      const totalTickets = Number(ticketsData?.summary?.totalTickets) || 0;
      const totalUsers = Number(usersData?.summary?.totalUsers) || 0;
      const totalClients = Number(clientsData?.summary?.totalClients) || 0;

      setDashboardData({
        overview: {
          totalHours: totalHours.toFixed(1),
          totalTickets,
          totalUsers,
          totalClients,
          avgHoursPerTicket: totalTickets > 0 ? (totalHours / totalTickets).toFixed(1) : '0.0',
          avgHoursPerUser: totalUsers > 0 ? (totalHours / totalUsers).toFixed(1) : '0.0'
        },
        topTickets: (ticketsData?.data || []).slice(0, 5),
        topUsers: (usersData?.data || []).slice(0, 5),
        clientDistribution: (clientsData?.data || []).slice(0, 6),
        dailyTrend: dailyData?.data || []
      });
    } catch (error) {
      showError('Erro ao carregar dashboard');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const renderOverviewCards = () => {
    if (!dashboardData.overview) return null;

    const cards = [
      {
        title: 'Total de Horas',
        value: `${dashboardData.overview.totalHours}h`,
        icon: Clock,
        color: 'blue',
      },
      {
        title: 'Tickets Trabalhados',
        value: dashboardData.overview.totalTickets,
        icon: Briefcase,
        color: 'green',
      },
      {
        title: 'Utilizadores Ativos',
        value: dashboardData.overview.totalUsers,
        icon: Users,
        color: 'purple',
      },
      {
        title: 'Clientes Atendidos',
        value: dashboardData.overview.totalClients,
        icon: Target,
        color: 'orange',
      },
      {
        title: 'Média por Ticket',
        value: `${dashboardData.overview.avgHoursPerTicket}h`,
        icon: Activity,
        color: 'indigo',
      },
      {
        title: 'Média por Utilizador',
        value: `${dashboardData.overview.avgHoursPerUser}h`,
        icon: Zap,
        color: 'pink',
      }
    ];

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-6">
        {cards.map((card, index) => {
          const Icon = card.icon;
          const colorStyle = CARD_COLOR_STYLES[card.color] || CARD_COLOR_STYLES.blue;
          
          return (
            <div key={index} className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-sm p-6 hover:shadow-md transition-shadow">
              <div className="flex items-center justify-between mb-4">
                <div className={`p-3 rounded-full ${colorStyle.wrap}`}>
                  <Icon className={`w-6 h-6 ${colorStyle.icon}`} />
                </div>
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  Últimos {period} dias
                </span>
              </div>
              <h3 className="text-sm text-gray-600 dark:text-gray-400 mb-1">{card.title}</h3>
              <p className="text-3xl font-bold text-gray-900 dark:text-white">{card.value}</p>
            </div>
          );
        })}
      </div>
    );
  };

  const renderTopTickets = () => {
    if (!dashboardData.topTickets) return null;

    return (
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-sm p-6">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center">
          <Briefcase className="w-5 h-5 mr-2" />
          Top 5 Tickets por Horas
        </h3>
        {dashboardData.topTickets.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-gray-400 py-6 text-center">Nenhum registo de horas neste período</p>
        ) : (
          <div className="space-y-3">
            {dashboardData.topTickets.map((ticket, index) => (
              <div key={index} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">
                <div className="flex items-center flex-1 min-w-0">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-bold mr-3 shrink-0 ${
                    index === 0 ? 'bg-yellow-500' :
                    index === 1 ? 'bg-gray-400' :
                    index === 2 ? 'bg-orange-600' :
                    'bg-gray-500'
                  }`}>
                    {index + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-gray-900 dark:text-white">#{ticket.ticket?.ticketNumber}</p>
                    <p className="text-sm text-gray-600 dark:text-gray-400 truncate">{ticket.ticket?.subject}</p>
                  </div>
                </div>
                <div className="text-right ml-4 shrink-0">
                  <p className="font-bold text-gray-900 dark:text-white">{ticket.formattedTime}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">{ticket.totalUsers} utilizadores</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderTopUsers = () => {
    if (!dashboardData.topUsers) return null;

    return (
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-sm p-6">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center">
          <Users className="w-5 h-5 mr-2" />
          Top 5 Utilizadores Mais Produtivos
        </h3>
        {dashboardData.topUsers.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-gray-400 py-6 text-center">Nenhum registo de produtividade neste período</p>
        ) : (
          <div className="space-y-3">
            {dashboardData.topUsers.map((user, index) => (
              <div key={index} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">
                <div className="flex items-center flex-1 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-blue-500 flex items-center justify-center text-white font-medium mr-3 shrink-0">
                    {user.user?.name?.charAt(0) || 'U'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-gray-900 dark:text-white truncate">{user.user?.name || 'N/A'}</p>
                    <p className="text-sm text-gray-600 dark:text-gray-400">{user.totalTickets} tickets</p>
                  </div>
                </div>
                <div className="text-right ml-4 shrink-0">
                  <p className="font-bold text-gray-900 dark:text-white">{user.formattedTime}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">{user.totalSessions} sessões</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const prepareChartData = () => {
    if (!dashboardData.topUsers) return null;

    return dashboardData.topUsers.map(user => ({
      name: user.user?.name?.split(' ')[0] || 'N/A',
      horas: user.totalHours,
      tickets: user.totalTickets
    }));
  };

  const prepareClientChartData = () => {
    if (!dashboardData.clientDistribution) return null;

    return dashboardData.clientDistribution.map(client => ({
      name: client.client?.name || 'N/A',
      horas: client.totalHours
    }));
  };

  const prepareDailyChartData = () => {
    if (!dashboardData.dailyTrend) return null;

    return dashboardData.dailyTrend.slice(-14).map(day => ({
      name: new Date(day.date).toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit' }),
      horas: day.totalHours,
      tickets: day.totalTickets
    }));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const topClient = dashboardData.clientDistribution?.[0];
  const topAgent = dashboardData.topUsers?.[0];

  return (
    <div className="p-4 sm:p-6">
      {/* Header */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-1">Dashboard de Relatórios</h1>
          <p className="text-gray-600 dark:text-gray-400">Visão geral do desempenho e produtividade</p>
        </div>
        
        {/* Period Selector */}
        <div className="flex items-center gap-2">
          <Calendar className="w-5 h-5 text-gray-500 dark:text-gray-400" />
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500"
          >
            <option value="7">Últimos 7 dias</option>
            <option value="30">Últimos 30 dias</option>
            <option value="60">Últimos 60 dias</option>
            <option value="90">Últimos 90 dias</option>
          </select>
        </div>
      </div>

      {/* Overview Cards */}
      {renderOverviewCards()}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <BarChartComponent
          data={prepareChartData()}
          dataKey="horas"
          xAxisKey="name"
          title="Produtividade por Utilizador"
          color="#3b82f6"
        />

        <PieChartComponent
          data={prepareClientChartData()}
          dataKey="horas"
          nameKey="name"
          title="Distribuição de Horas por Cliente"
        />
      </div>

      {/* Daily Trend Chart */}
      <div className="mb-6">
        <LineChartComponent
          data={prepareDailyChartData()}
          dataKey="horas"
          xAxisKey="name"
          title="Evolução de Horas - Últimos 14 Dias"
          color="#10b981"
        />
      </div>

      {/* Top Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {renderTopTickets()}
        {renderTopUsers()}
      </div>

      {/* Resumo Real do Período */}
      {dashboardData.overview && (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl p-4">
            <div className="flex items-center mb-2">
              <CheckCircle className="w-5 h-5 text-green-600 dark:text-green-400 mr-2" />
              <h4 className="font-semibold text-green-900 dark:text-green-200">Destaque de Produtividade</h4>
            </div>
            <p className="text-sm text-green-700 dark:text-green-300">
              {topAgent
                ? `${topAgent.user?.name || 'Técnico'} lidera com ${topAgent.formattedTime} registadas em ${topAgent.totalTickets} ticket(s).`
                : 'Sem horas registadas neste período.'}
            </p>
          </div>

          <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl p-4">
            <div className="flex items-center mb-2">
              <Activity className="w-5 h-5 text-blue-600 dark:text-blue-400 mr-2" />
              <h4 className="font-semibold text-blue-900 dark:text-blue-200">Eficiência Média</h4>
            </div>
            <p className="text-sm text-blue-700 dark:text-blue-300">
              Média de {dashboardData.overview.avgHoursPerTicket}h por ticket nos últimos {period} dias.
            </p>
          </div>

          <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl p-4">
            <div className="flex items-center mb-2">
              <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 mr-2" />
              <h4 className="font-semibold text-amber-900 dark:text-amber-200">Maior Consumo por Cliente</h4>
            </div>
            <p className="text-sm text-amber-700 dark:text-amber-300">
              {topClient
                ? `${topClient.client?.name || 'Cliente'} concentra ${topClient.formattedTime || `${topClient.totalHours}h`} de atendimento.`
                : 'Nenhum cliente com horas faturadas no período.'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default ReportsDashboard;
