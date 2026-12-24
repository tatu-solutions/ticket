import { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../services/api'
import {
  ShoppingBag, Clock, CheckCircle, Plus, AlertCircle, XCircle,
  Box, Printer, Monitor, Wifi, Database, Server, HardDrive, Cpu,
  Laptop, Smartphone, Package, FileText, Settings, Wrench,
  Users, UserPlus, Key, Lock, Shield, Mail, MessageSquare,
  Headphones, HelpCircle, Clipboard, Eye, RefreshCw, Ticket, BookOpen, ThumbsUp
} from 'lucide-react'
import { format } from 'date-fns'
import { pt } from 'date-fns/locale'
import { usePermissions } from '../hooks/usePermissions'
import { TICKET_STATUS_CONFIG, getEffectiveStatusKey } from '../utils/ticketDisplay'

// Icon mapping for catalog items
const iconMap = {
  Box, Printer, Monitor, Wifi, Database, Server, HardDrive, Cpu,
  Laptop, Smartphone, Package, FileText, Settings, Wrench,
  Users, UserPlus, Key, Lock, Shield, Mail, MessageSquare,
  Headphones, HelpCircle, Clipboard, ShoppingBag, Clock, CheckCircle,
  XCircle, AlertCircle, Eye
}

const getIconComponent = (iconName) => {
  if (!iconName) return Ticket
  return iconMap[iconName] || Package
}

const Dashboard = () => {
  const navigate = useNavigate()
  const { isClientApprover } = usePermissions()
  const [recentTickets, setRecentTickets] = useState([])
  const [scopeCounts, setScopeCounts] = useState({
    mine: 0,
    team: 0,
    watching: 0,
    pendingApprovals: 0,
  })
  const [counts, setCounts] = useState({
    all: 0,
    novo: 0,
    aguardando_aprovacao: 0,
    em_progresso: 0,
    aguardando_cliente: 0,
    resolvido: 0,
    fechado: 0,
    rejeitado: 0,
    cancelado: 0,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const loadDashboard = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const response = await api.get('/tickets/my-tickets', {
        params: { page: 1, limit: 5 }
      })
      const list = response.data?.data || response.data?.tickets || []
      setRecentTickets(Array.isArray(list) ? list : [])
      if (response.data?.counts) {
        setCounts((prev) => ({ ...prev, ...response.data.counts }))
      } else {
        setCounts((prev) => ({
          ...prev,
          all: response.data?.pagination?.total ?? list.length,
        }))
      }
      if (response.data?.scopeCounts) {
        setScopeCounts((prev) => ({ ...prev, ...response.data.scopeCounts }))
      }
    } catch (err) {
      console.error('Erro ao carregar solicitações:', err)
      setError('Não foi possível carregar o resumo das suas solicitações.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  const activeCount = (counts.novo || 0) + (counts.em_progresso || 0) + (counts.aguardando_cliente || 0)
  const resolvedCount = (counts.resolvido || 0) + (counts.fechado || 0)

  const statCards = [
    {
      title: 'Total de Solicitações',
      value: counts.all || 0,
      icon: ShoppingBag,
      bgColor: 'bg-blue-50 dark:bg-blue-900/20',
      iconColor: 'text-blue-600 dark:text-blue-400',
      to: '/my-requests',
    },
    {
      title: 'Em Atendimento',
      value: activeCount,
      icon: Clock,
      bgColor: 'bg-purple-50 dark:bg-purple-900/20',
      iconColor: 'text-purple-600 dark:text-purple-400',
      to: '/my-requests?status=novo,em_progresso,aguardando_cliente',
    },
    {
      title: 'Aguardando Aprovação',
      value: counts.aguardando_aprovacao || 0,
      icon: AlertCircle,
      bgColor: 'bg-amber-50 dark:bg-amber-900/20',
      iconColor: 'text-amber-600 dark:text-amber-400',
      to: '/my-requests?status=aguardando_aprovacao',
    },
    {
      title: 'Resolvidos',
      value: resolvedCount,
      icon: CheckCircle,
      bgColor: 'bg-emerald-50 dark:bg-emerald-900/20',
      iconColor: 'text-emerald-600 dark:text-emerald-400',
      to: '/my-requests?status=resolvido,fechado',
    },
  ]

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div>
          <div className="h-8 w-44 bg-gray-200 dark:bg-gray-700 rounded-lg mb-2" />
          <div className="h-4 w-72 bg-gray-200 dark:bg-gray-700 rounded" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 h-28" />
          ))}
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 h-36" />
        <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 h-64" />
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
            Visão geral de todos os seus tickets e solicitações
          </p>
        </div>
        <button
          type="button"
          onClick={loadDashboard}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 text-sm font-medium transition-colors self-start sm:self-auto"
        >
          <RefreshCw className="w-4 h-4" />
          Atualizar
        </button>
      </div>

      {/* Alerta Rápido de Aprovações Pendentes para Aprovadores Cliente */}
      {isClientApprover && scopeCounts.pendingApprovals > 0 && (
        <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 shrink-0">
              <ThumbsUp className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-semibold text-amber-900 dark:text-amber-200">
                {scopeCounts.pendingApprovals === 1
                  ? '1 solicitação da sua empresa aguarda a sua aprovação'
                  : `${scopeCounts.pendingApprovals} solicitações da sua empresa aguardam a sua aprovação`}
              </h2>
              <p className="text-sm text-amber-800 dark:text-amber-300 mt-0.5">
                Reveja e aprove ou rejeite pedidos pendentes diretamente no Portal Cliente.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/my-requests?scope=approvals')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-sm font-medium transition-colors shrink-0"
          >
            <ThumbsUp className="w-4 h-4" />
            Rever Aprovações
          </button>
        </div>
      )}

      {/* Clickable Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card) => (
          <button
            key={card.title}
            type="button"
            onClick={() => navigate(card.to)}
            className="text-left bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 hover:border-primary-400 dark:hover:border-primary-500 hover:shadow-md transition-all"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm text-gray-600 dark:text-gray-400 font-medium truncate">
                  {card.title}
                </p>
                <p className="text-3xl font-bold text-gray-900 dark:text-white mt-2">
                  {card.value}
                </p>
              </div>
              <div className={`p-3 rounded-lg flex-shrink-0 ${card.bgColor}`}>
                <card.icon className={`w-6 h-6 ${card.iconColor}`} />
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Quick Actions */}
      <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-4">Ações Rápidas</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => navigate('/service-catalog')}
            className="p-5 text-left border-2 border-primary-300 dark:border-primary-700 rounded-xl hover:bg-primary-50 dark:hover:bg-primary-900/10 transition-colors group"
          >
            <Plus className="w-7 h-7 text-primary-600 dark:text-primary-400 mb-2.5 group-hover:scale-110 transition-transform" />
            <p className="font-semibold text-base text-gray-900 dark:text-white">Nova Solicitação</p>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              Abrir um pedido através do catálogo de serviços
            </p>
          </button>

          <button
            type="button"
            onClick={() => navigate('/knowledge')}
            className="p-5 text-left border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-xl hover:border-primary-500 hover:bg-gray-50 dark:hover:bg-gray-700/30 transition-colors"
          >
            <BookOpen className="w-7 h-7 text-gray-400 dark:text-gray-500 mb-2.5" />
            <p className="font-semibold text-base text-gray-900 dark:text-white">Base de Conhecimento</p>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              Encontre respostas rápidas para dúvidas frequentes
            </p>
          </button>
        </div>
      </div>

      {/* Recent Requests & Tickets */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
        <div className="p-5 sm:p-6 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">Solicitações Recentes</h2>
          <button
            type="button"
            onClick={() => navigate('/my-requests')}
            className="text-sm font-medium text-primary-600 dark:text-primary-400 hover:underline"
          >
            Ver todas
          </button>
        </div>

        {recentTickets.length === 0 ? (
          <div className="p-10 sm:p-12 text-center">
            <ShoppingBag className="w-14 h-14 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
            <p className="text-gray-500 dark:text-gray-400 mb-4">
              Ainda não tem nenhuma solicitação registada.
            </p>
            <button
              type="button"
              onClick={() => navigate('/service-catalog')}
              className="bg-primary-600 hover:bg-primary-700 text-white px-6 py-2.5 rounded-lg font-medium transition-colors"
            >
              Fazer Primeira Solicitação
            </button>
          </div>
        ) : (
          <div className="divide-y divide-gray-200 dark:divide-gray-700">
            {recentTickets.map((item) => {
              const statusKey = getEffectiveStatusKey(item)
              const status = TICKET_STATUS_CONFIG[statusKey] || TICKET_STATUS_CONFIG.novo
              const ItemIcon = getIconComponent(item.catalogItem?.icon)

              const handleClick = () => {
                if (item.ticketId) {
                  navigate(`/tickets/${item.ticketId}`)
                } else if (item.id) {
                  navigate(`/tickets/${item.id}`)
                }
              }

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={handleClick}
                  className="w-full p-4 sm:p-5 text-left hover:bg-gray-50 dark:hover:bg-gray-700/30 transition-colors"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <div className="p-2 rounded-lg bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400 flex-shrink-0 mt-0.5">
                        <ItemIcon className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          {item.ticketNumber && (
                            <span className="text-xs font-mono font-semibold text-primary-600 dark:text-primary-400">
                              {item.ticketNumber}
                            </span>
                          )}
                          <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${status.color}`}>
                            {status.label}
                          </span>
                        </div>
                        <h3 className="font-semibold text-gray-900 dark:text-white truncate">
                          {item.subject || item.catalogItem?.name || 'Solicitação'}
                        </h3>
                        {statusKey === 'rejeitado' && item.rejectionReason && (
                          <p className="text-xs text-red-600 dark:text-red-400 truncate mt-1">
                            Motivo: {item.rejectionReason}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="text-xs text-gray-500 dark:text-gray-400 flex-shrink-0 whitespace-nowrap">
                      {item.createdAt
                        ? format(new Date(item.createdAt), "dd MMM, HH:mm", { locale: pt })
                        : '-'}
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

export default Dashboard
