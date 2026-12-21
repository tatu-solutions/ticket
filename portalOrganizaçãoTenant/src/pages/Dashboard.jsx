import { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { ticketService } from '../services/api'
import {
  Ticket,
  Clock,
  CheckCircle,
  TrendingUp,
  ThumbsUp,
  AlertCircle,
  RefreshCw,
  ArrowRight,
  Plus,
  UserCheck
} from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { useThemeStore } from '../store/themeStore'

const STATUS_BADGES = {
  novo: { label: 'Novo', cls: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300' },
  aguardando_aprovacao: { label: 'Aguard. Aprovação', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300' },
  em_progresso: { label: 'Em Progresso', cls: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300' },
  aguardando_cliente: { label: 'Aguard. Cliente', cls: 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300' },
  resolvido: { label: 'Resolvido', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300' },
  fechado: { label: 'Fechado', cls: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300' },
}

const Dashboard = () => {
  const navigate = useNavigate()
  const { theme } = useThemeStore()
  const isDark = theme === 'dark'
  const [stats, setStats] = useState(null)
  const [recentTickets, setRecentTickets] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const loadDashboard = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const [statsRes, ticketsRes] = await Promise.allSettled([
        ticketService.getStatistics(),
        ticketService.getAll({ limit: 5, page: 1 }),
      ])

      if (statsRes.status === 'fulfilled') {
        setStats(statsRes.value.statistics)
      } else {
        throw statsRes.reason
      }

      if (ticketsRes.status === 'fulfilled') {
        const list = ticketsRes.value?.tickets || ticketsRes.value?.data || []
        setRecentTickets(Array.isArray(list) ? list.slice(0, 5) : [])
      }
    } catch (err) {
      console.error('Erro ao carregar estatísticas:', err)
      setError('Não foi possível carregar os indicadores do dashboard.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  const statCards = [
    {
      title: 'Total de Tickets',
      value: stats?.total || 0,
      icon: Ticket,
      bgColor: 'bg-blue-50 dark:bg-blue-900/20',
      iconColor: 'text-blue-600 dark:text-blue-400',
      to: '/tickets',
    },
    {
      title: 'Novos',
      value: stats?.byStatus?.novo || 0,
      icon: TrendingUp,
      bgColor: 'bg-purple-50 dark:bg-purple-900/20',
      iconColor: 'text-purple-600 dark:text-purple-400',
      to: '/tickets?status=novo',
    },
    {
      title: 'Aguard. Aprovação',
      value: stats?.byStatus?.aguardandoAprovacao || 0,
      icon: ThumbsUp,
      bgColor: 'bg-amber-50 dark:bg-amber-900/20',
      iconColor: 'text-amber-600 dark:text-amber-400',
      to: '/tickets?status=aguardando_aprovacao',
    },
    {
      title: 'Em Progresso',
      value: stats?.byStatus?.emProgresso || 0,
      icon: Clock,
      bgColor: 'bg-yellow-50 dark:bg-yellow-900/20',
      iconColor: 'text-yellow-600 dark:text-yellow-400',
      to: '/tickets?status=em_progresso',
    },
    {
      title: 'Resolvidos',
      value: stats?.byStatus?.resolvido || 0,
      icon: CheckCircle,
      bgColor: 'bg-emerald-50 dark:bg-emerald-900/20',
      iconColor: 'text-emerald-600 dark:text-emerald-400',
      to: '/tickets?status=resolvido',
    },
  ]

  const chartData = stats ? [
    { name: 'Novo', valor: stats.byStatus?.novo || 0 },
    { name: 'Aprovação', valor: stats.byStatus?.aguardandoAprovacao || 0 },
    { name: 'Em Progresso', valor: stats.byStatus?.emProgresso || 0 },
    { name: 'Aguard. Cliente', valor: stats.byStatus?.aguardandoCliente || 0 },
    { name: 'Resolvido', valor: stats.byStatus?.resolvido || 0 },
    { name: 'Fechado', valor: stats.byStatus?.fechado || 0 },
  ] : []

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="flex items-center justify-between">
          <div>
            <div className="h-8 w-44 bg-gray-200 dark:bg-gray-700 rounded-lg mb-2" />
            <div className="h-4 w-64 bg-gray-200 dark:bg-gray-700 rounded" />
          </div>
          <div className="h-10 w-32 bg-gray-200 dark:bg-gray-700 rounded-lg" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="bg-white dark:bg-gray-800 rounded-xl p-5 border border-gray-200 dark:border-gray-700 h-28" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 h-80" />
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 h-80" />
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-[45vh] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-6 text-center shadow-sm">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-1">
            Erro ao carregar Dashboard
          </h2>
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-5">{error}</p>
          <button
            type="button"
            onClick={loadDashboard}
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Tentar novamente
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white">Dashboard</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1 text-sm sm:text-base">
            Visão geral operacional do sistema de tickets
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={loadDashboard}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 text-sm font-medium transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Atualizar
          </button>
          <button
            type="button"
            onClick={() => navigate('/tickets/new')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-sm font-medium transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Novo Ticket
          </button>
        </div>
      </div>

      {/* Clickable Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {statCards.map((card) => (
          <button
            key={card.title}
            type="button"
            onClick={() => navigate(card.to)}
            className="text-left bg-white dark:bg-gray-800 rounded-xl p-5 border border-gray-200 dark:border-gray-700 hover:border-primary-400 dark:hover:border-primary-500 hover:shadow-md transition-all"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 font-medium truncate">
                  {card.title}
                </p>
                <p className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white mt-2">
                  {card.value}
                </p>
              </div>
              <div className={`p-2.5 rounded-lg flex-shrink-0 ${card.bgColor}`}>
                <card.icon className={`w-5 h-5 ${card.iconColor}`} />
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Chart + Recent Tickets */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-6">
            Distribuição por Estado
          </h2>
          <ResponsiveContainer width="100%" height={290}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#374151' : '#e5e7eb'} />
              <XAxis
                dataKey="name"
                tick={{ fill: isDark ? '#d1d5db' : '#4b5563', fontSize: 12 }}
              />
              <YAxis tick={{ fill: isDark ? '#d1d5db' : '#4b5563', fontSize: 12 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: isDark ? '#1f2937' : '#ffffff',
                  border: `1px solid ${isDark ? '#374151' : '#e5e7eb'}`,
                  borderRadius: '0.5rem',
                  color: isDark ? '#f3f4f6' : '#111827',
                }}
                itemStyle={{ color: isDark ? '#e5e7eb' : '#111827' }}
                labelStyle={{ color: isDark ? '#f9fafb' : '#111827', fontWeight: 600 }}
              />
              <Bar dataKey="valor" fill="#3b82f6" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Recent Tickets */}
        <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">Tickets Recentes</h2>
            <button
              type="button"
              onClick={() => navigate('/tickets')}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary-600 dark:text-primary-400 hover:underline"
            >
              Ver todos
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentTickets.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
              <Ticket className="w-10 h-10 text-gray-300 dark:text-gray-600 mb-2" />
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Sem tickets recentes para apresentar.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 flex-1">
              {recentTickets.map((ticket) => {
                const badge = STATUS_BADGES[ticket.status] || {
                  label: ticket.status,
                  cls: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300',
                }
                return (
                  <button
                    key={ticket.id}
                    type="button"
                    onClick={() => navigate(`/tickets/${ticket.id}`)}
                    className="w-full text-left p-3 rounded-lg border border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-mono font-semibold text-primary-600 dark:text-primary-400">
                        {ticket.ticketNumber || `#${ticket.id?.slice(0, 6)}`}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                      {ticket.subject}
                    </p>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Quick Actions */}
      <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-4">Ações Rápidas</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => navigate('/tickets?origin=assigned')}
            className="p-4 text-left border border-gray-200 dark:border-gray-700 rounded-lg hover:border-primary-500 hover:bg-primary-50/50 dark:hover:bg-primary-900/10 transition-colors"
          >
            <UserCheck className="w-5 h-5 text-primary-600 dark:text-primary-400 mb-2" />
            <p className="font-medium text-sm text-gray-900 dark:text-white">Atribuídos a Mim</p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Focar nos seus atendimentos</p>
          </button>
          <button
            type="button"
            onClick={() => navigate('/tickets?unassigned=true')}
            className="p-4 text-left border border-gray-200 dark:border-gray-700 rounded-lg hover:border-primary-500 hover:bg-primary-50/50 dark:hover:bg-primary-900/10 transition-colors"
          >
            <CheckCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 mb-2" />
            <p className="font-medium text-sm text-gray-900 dark:text-white">Sem Responsável</p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Tickets por atribuir na fila</p>
          </button>
          <button
            type="button"
            onClick={() => navigate('/catalog/approvals')}
            className="p-4 text-left border border-gray-200 dark:border-gray-700 rounded-lg hover:border-primary-500 hover:bg-primary-50/50 dark:hover:bg-primary-900/10 transition-colors"
          >
            <ThumbsUp className="w-5 h-5 text-emerald-600 dark:text-emerald-400 mb-2" />
            <p className="font-medium text-sm text-gray-900 dark:text-white">Aprovações</p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Gerir pedidos pendentes</p>
          </button>
          <button
            type="button"
            onClick={() => navigate('/reports')}
            className="p-4 text-left border border-gray-200 dark:border-gray-700 rounded-lg hover:border-primary-500 hover:bg-primary-50/50 dark:hover:bg-primary-900/10 transition-colors"
          >
            <TrendingUp className="w-5 h-5 text-purple-600 dark:text-purple-400 mb-2" />
            <p className="font-medium text-sm text-gray-900 dark:text-white">Relatórios</p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Analisar SLA e produtividade</p>
          </button>
        </div>
      </div>
    </div>
  )
}

export default Dashboard
