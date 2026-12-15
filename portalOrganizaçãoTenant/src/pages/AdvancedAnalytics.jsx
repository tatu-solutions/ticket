import { useState, useEffect } from 'react';
import { 
  TrendingUp, 
  TrendingDown,
  Calendar,
  Users,
  Clock,
  Briefcase,
  Target,
  AlertTriangle,
  CheckCircle2,
  ArrowRight
} from 'lucide-react';
import * as reportsService from '../services/reportsService';
import BarChartComponent from '../components/charts/BarChartComponent';
import { showError } from '../utils/alerts';

const AdvancedAnalytics = () => {
  const [loading, setLoading] = useState(true);
  const [currentPeriod, setCurrentPeriod] = useState(null);
  const [previousPeriod, setPreviousPeriod] = useState(null);
  const [comparison, setComparison] = useState(null);
  const [periodDays, setPeriodDays] = useState('30');

  useEffect(() => {
    loadComparisonData();
  }, [periodDays]);

  const calculatePercentageChange = (current, previous) => {
    const cur = Number(current) || 0;
    const prev = Number(previous) || 0;
    if (prev === 0) return '0.0';
    return (((cur - prev) / prev) * 100).toFixed(1);
  };

  const loadComparisonData = async () => {
    setLoading(true);
    try {
      const days = parseInt(periodDays, 10);
      
      const currentEnd = new Date();
      const currentStart = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      
      const previousEnd = new Date(currentStart.getTime() - 24 * 60 * 60 * 1000);
      const previousStart = new Date(previousEnd.getTime() - days * 24 * 60 * 60 * 1000);

      const currentFilters = {
        startDate: currentStart.toISOString().split('T')[0],
        endDate: currentEnd.toISOString().split('T')[0]
      };

      const previousFilters = {
        startDate: previousStart.toISOString().split('T')[0],
        endDate: previousEnd.toISOString().split('T')[0]
      };

      const [currentTickets, previousTickets, currentUsers, previousUsers] = await Promise.all([
        reportsService.getHoursByTicket(currentFilters),
        reportsService.getHoursByTicket(previousFilters),
        reportsService.getHoursByUser(currentFilters),
        reportsService.getHoursByUser(previousFilters)
      ]);

      setCurrentPeriod({
        tickets: currentTickets,
        users: currentUsers
      });

      setPreviousPeriod({
        tickets: previousTickets,
        users: previousUsers
      });

      const curHours = Number(currentTickets?.summary?.totalHours) || 0;
      const prevHours = Number(previousTickets?.summary?.totalHours) || 0;
      const curTickets = Number(currentTickets?.summary?.totalTickets) || 0;
      const prevTickets = Number(previousTickets?.summary?.totalTickets) || 0;
      const curUsersCount = Number(currentUsers?.summary?.totalUsers) || 0;
      const prevUsersCount = Number(previousUsers?.summary?.totalUsers) || 0;

      const hoursChange = calculatePercentageChange(curHours, prevHours);
      const ticketsChange = calculatePercentageChange(curTickets, prevTickets);
      const usersChange = calculatePercentageChange(curUsersCount, prevUsersCount);

      const avgHoursPerTicketCurrent = curTickets > 0 ? curHours / curTickets : 0;
      const avgHoursPerTicketPrevious = prevTickets > 0 ? prevHours / prevTickets : 0;
      const efficiencyChange = calculatePercentageChange(avgHoursPerTicketCurrent, avgHoursPerTicketPrevious);

      setComparison({
        hours: hoursChange,
        tickets: ticketsChange,
        users: usersChange,
        efficiency: efficiencyChange,
        avgHoursPerTicketCurrent: avgHoursPerTicketCurrent.toFixed(1),
        avgHoursPerTicketPrevious: avgHoursPerTicketPrevious.toFixed(1)
      });

    } catch (error) {
      showError('Erro ao carregar análises');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const renderComparisonCard = (title, currentValue, previousValue, change, icon, unit = '') => {
    const Icon = icon;
    const numericChange = parseFloat(change) || 0;
    const isPositive = numericChange >= 0;
    const TrendIcon = isPositive ? TrendingUp : TrendingDown;

    return (
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-sm p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center">
            <div className="p-3 rounded-full bg-blue-100 dark:bg-blue-900/30 mr-3">
              <Icon className="w-6 h-6 text-blue-600 dark:text-blue-400" />
            </div>
            <h3 className="text-sm font-medium text-gray-600 dark:text-gray-400">{title}</h3>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Período Atual</p>
            <p className="text-3xl font-bold text-gray-900 dark:text-white">{currentValue}{unit}</p>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-gray-200 dark:border-gray-700">
            <div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Período Anterior</p>
              <p className="text-lg font-semibold text-gray-600 dark:text-gray-300">{previousValue}{unit}</p>
            </div>
            
            <div className={`flex items-center px-3 py-1 rounded-full ${
              isPositive
                ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300'
                : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300'
            }`}>
              <TrendIcon className="w-4 h-4 mr-1" />
              <span className="text-sm font-semibold">{Math.abs(numericChange).toFixed(1)}%</span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const prepareComparisonChartData = () => {
    if (!currentPeriod || !previousPeriod) return null;

    const currentTop5 = (currentPeriod.users?.data || []).slice(0, 5);
    const previousTop5 = (previousPeriod.users?.data || []).slice(0, 5);

    const userMap = new Map();

    currentTop5.forEach(user => {
      userMap.set(user.user?.name, {
        name: user.user?.name?.split(' ')[0] || 'N/A',
        atual: user.totalHours,
        anterior: 0
      });
    });

    previousTop5.forEach(user => {
      const name = user.user?.name;
      if (userMap.has(name)) {
        userMap.get(name).anterior = user.totalHours;
      } else {
        userMap.set(name, {
          name: user.user?.name?.split(' ')[0] || 'N/A',
          atual: 0,
          anterior: user.totalHours
        });
      }
    });

    return Array.from(userMap.values());
  };

  const renderInsights = () => {
    if (!comparison) return null;

    const insights = [];

    if (parseFloat(comparison.hours) > 10) {
      insights.push({
        type: 'success',
        icon: CheckCircle2,
        title: 'Aumento Significativo de Produtividade',
        description: `As horas trabalhadas aumentaram ${comparison.hours}% em relação ao período anterior.`
      });
    } else if (parseFloat(comparison.hours) < -10) {
      insights.push({
        type: 'warning',
        icon: AlertTriangle,
        title: 'Redução na Atividade',
        description: `As horas trabalhadas diminuíram ${Math.abs(parseFloat(comparison.hours)).toFixed(1)}% em relação ao período anterior.`
      });
    }

    if (parseFloat(comparison.efficiency) < 0) {
      insights.push({
        type: 'success',
        icon: Target,
        title: 'Melhoria na Eficiência',
        description: `O tempo médio por ticket reduziu ${Math.abs(parseFloat(comparison.efficiency)).toFixed(1)}%, indicando maior eficiência.`
      });
    }

    if (parseFloat(comparison.users) > 0) {
      insights.push({
        type: 'info',
        icon: Users,
        title: 'Expansão da Equipa',
        description: `${comparison.users}% mais utilizadores ativos neste período.`
      });
    }

    if (insights.length === 0) {
      return (
        <div className="bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-4 text-sm text-gray-600 dark:text-gray-400">
          Os indicadores mantiveram-se estáveis em relação ao período anterior.
        </div>
      );
    }

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {insights.map((insight, index) => {
          const Icon = insight.icon;
          const colors = {
            success: 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800 text-green-700 dark:text-green-300',
            warning: 'bg-yellow-50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800 text-yellow-700 dark:text-yellow-300',
            info: 'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300'
          };

          return (
            <div key={index} className={`border rounded-xl p-4 ${colors[insight.type]}`}>
              <div className="flex items-start">
                <Icon className="w-5 h-5 mr-2 flex-shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-semibold mb-1">{insight.title}</h4>
                  <p className="text-sm opacity-90">{insight.description}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const usersGrowthVal = parseFloat(comparison?.users) || 0;
  const formattedUsersGrowth = `${usersGrowthVal > 0 ? '+' : ''}${usersGrowthVal.toFixed(1)}%`;

  return (
    <div className="p-4 sm:p-6">
      {/* Header */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-1">Análises Avançadas</h1>
          <p className="text-gray-600 dark:text-gray-400">Comparação de períodos e insights de desempenho</p>
        </div>
        
        {/* Period Selector */}
        <div className="flex items-center gap-2">
          <Calendar className="w-5 h-5 text-gray-500 dark:text-gray-400" />
          <select
            value={periodDays}
            onChange={(e) => setPeriodDays(e.target.value)}
            className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500"
          >
            <option value="7">7 dias</option>
            <option value="30">30 dias</option>
            <option value="60">60 dias</option>
            <option value="90">90 dias</option>
          </select>
        </div>
      </div>

      {/* Comparison Cards */}
      {comparison && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
          {renderComparisonCard(
            'Total de Horas',
            currentPeriod.tickets.summary.totalHours,
            previousPeriod.tickets.summary.totalHours,
            comparison.hours,
            Clock,
            'h'
          )}
          
          {renderComparisonCard(
            'Tickets Trabalhados',
            currentPeriod.tickets.summary.totalTickets,
            previousPeriod.tickets.summary.totalTickets,
            comparison.tickets,
            Briefcase
          )}
          
          {renderComparisonCard(
            'Utilizadores Ativos',
            currentPeriod.users.summary.totalUsers,
            previousPeriod.users.summary.totalUsers,
            comparison.users,
            Users
          )}
          
          {renderComparisonCard(
            'Média por Ticket',
            comparison.avgHoursPerTicketCurrent,
            comparison.avgHoursPerTicketPrevious,
            comparison.efficiency,
            Target,
            'h'
          )}
        </div>
      )}

      {/* Comparison Chart */}
      <div className="mb-6">
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-sm p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Comparação de Produtividade</h3>
            <div className="flex items-center gap-4 text-sm">
              <div className="flex items-center">
                <div className="w-3 h-3 bg-blue-500 rounded mr-2"></div>
                <span className="text-gray-600 dark:text-gray-400">Período Atual</span>
              </div>
              <div className="flex items-center">
                <div className="w-3 h-3 bg-gray-400 rounded mr-2"></div>
                <span className="text-gray-600 dark:text-gray-400">Período Anterior</span>
              </div>
            </div>
          </div>
          
          <div className="h-80">
            <BarChartComponent
              data={prepareComparisonChartData()}
              dataKey="atual"
              xAxisKey="name"
              title=""
              color="#3b82f6"
            />
          </div>
        </div>
      </div>

      {/* Insights */}
      <div className="mb-6">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center">
          <ArrowRight className="w-5 h-5 mr-2" />
          Insights e Recomendações
        </h3>
        {renderInsights()}
      </div>

      {/* Performance Indicators */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl shadow p-6 text-white">
          <h4 className="text-sm font-medium opacity-90 mb-2">Índice de Produtividade</h4>
          <p className="text-4xl font-bold mb-2">
            {comparison ? Math.max(0, 100 + (parseFloat(comparison.hours) || 0)).toFixed(0) : '100'}
          </p>
          <p className="text-sm opacity-90">Base: 100 (período anterior)</p>
        </div>

        <div className="bg-gradient-to-br from-green-500 to-green-600 rounded-xl shadow p-6 text-white">
          <h4 className="text-sm font-medium opacity-90 mb-2">Índice de Eficiência</h4>
          <p className="text-4xl font-bold mb-2">
            {comparison ? Math.max(0, 100 - (parseFloat(comparison.efficiency) || 0)).toFixed(0) : '100'}
          </p>
          <p className="text-sm opacity-90">Quanto maior, melhor</p>
        </div>

        <div className="bg-gradient-to-br from-purple-500 to-purple-600 rounded-xl shadow p-6 text-white">
          <h4 className="text-sm font-medium opacity-90 mb-2">Crescimento da Equipa</h4>
          <p className="text-4xl font-bold mb-2">
            {formattedUsersGrowth}
          </p>
          <p className="text-sm opacity-90">Variação de utilizadores ativos</p>
        </div>
      </div>
    </div>
  );
};

export default AdvancedAnalytics;
