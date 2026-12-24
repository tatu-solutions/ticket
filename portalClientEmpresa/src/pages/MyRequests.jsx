import { useState, useEffect, useRef } from 'react';
import {
  ShoppingCart,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  Eye,
  Calendar,
  Loader2,
  Filter,
  Box,
  Printer,
  Monitor,
  Wifi,
  Database,
  Server,
  HardDrive,
  Cpu,
  Laptop,
  Smartphone,
  Package,
  FileText,
  Settings,
  Wrench,
  Users,
  UserPlus,
  Key,
  Lock,
  Shield,
  Mail,
  MessageSquare,
  Headphones,
  HelpCircle,
  Clipboard,
  Search,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  X,
  ThumbsUp,
  ThumbsDown,
  User as UserIcon,
  Building2
} from 'lucide-react';
import api, { ticketService } from '../services/api';
import toast from 'react-hot-toast';
import Swal from 'sweetalert2';
import { useNavigate, useLocation } from 'react-router-dom';
import { usePermissions } from '../hooks/usePermissions';
import {
  TICKET_STATUS_CONFIG,
  getEffectiveStatusKey,
  canClientUserApprove
} from '../utils/ticketDisplay';

const iconMap = {
  Box, Printer, Monitor, Wifi, Database, Server, HardDrive, Cpu,
  Laptop, Smartphone, Package, FileText, Settings, Wrench,
  Users, UserPlus, Key, Lock, Shield, Mail, MessageSquare,
  Headphones, HelpCircle, Clipboard, ShoppingCart, Clock, CheckCircle,
  XCircle, AlertCircle, Eye, Calendar
};

const getIconComponent = (iconName) => {
  if (!iconName) return null;
  return iconMap[iconName] || Package;
};

const STATUS_ICON_MAP = {
  novo: AlertCircle,
  aguardando_aprovacao: Clock,
  em_progresso: Clock,
  aguardando_cliente: AlertCircle,
  resolvido: CheckCircle,
  fechado: CheckCircle,
  rejeitado: XCircle,
  cancelado: XCircle,
  pending: Clock
};

const COMPOSITE_STATUS_LABELS = {
  'novo,em_progresso,aguardando_cliente': 'Em Atendimento',
  'resolvido,fechado': 'Resolvidos e Fechados'
};

const MyRequests = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isClientAdmin, isClientApprover } = usePermissions();

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [scope, setScope] = useState(() => {
    const params = new URLSearchParams(location.search);
    return params.get('scope') || 'all';
  });
  const [filterStatus, setFilterStatus] = useState(() => {
    const params = new URLSearchParams(location.search);
    return params.get('status') || 'all';
  });

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const statusParam = params.get('status');
    const scopeParam = params.get('scope');
    if (statusParam !== null) {
      setFilterStatus(statusParam || 'all');
    } else if (scopeParam !== null) {
      setFilterStatus('all');
    }
    if (scopeParam !== null) {
      setScope(scopeParam || 'all');
    }
  }, [location.search]);

  // Advanced filters
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // Server-side pagination & counts
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [statusCounts, setStatusCounts] = useState({ all: 0 });
  const [scopeCounts, setScopeCounts] = useState({
    mine: 0,
    team: 0,
    watching: 0,
    pendingApprovals: 0
  });
  const activeRequestId = useRef(0);

  // Debounce da pesquisa (350ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Resetar página ao alterar filtros ou escopo
  useEffect(() => {
    setCurrentPage(1);
  }, [scope, filterStatus, debouncedSearch, dateFrom, dateTo]);

  // Carregar tickets com paginação, escopo, pesquisa e filtros server-side reais
  useEffect(() => {
    const requestId = ++activeRequestId.current;
    const loadRequests = async () => {
      setLoading(true);
      try {
        const params = {
          page: currentPage,
          limit: itemsPerPage,
          scope
        };
        if (filterStatus && filterStatus !== 'all') {
          params.status = filterStatus;
        }
        if (debouncedSearch) {
          params.search = debouncedSearch;
        }
        if (dateFrom) {
          params.dateFrom = dateFrom;
        }
        if (dateTo) {
          params.dateTo = dateTo;
        }

        const response = await api.get('/tickets/my-tickets', { params });
        if (requestId !== activeRequestId.current) return;

        const data = response.data?.data || [];
        const pagination = response.data?.pagination || {};
        setRequests(data);
        setTotalItems(pagination.total ?? data.length);
        setTotalPages(
          Math.max(1, pagination.pages ?? Math.ceil((pagination.total ?? data.length) / itemsPerPage))
        );
        if (response.data?.counts) {
          setStatusCounts(response.data.counts);
        }
        if (response.data?.scopeCounts) {
          setScopeCounts((prev) => ({ ...prev, ...response.data.scopeCounts }));
        }
      } catch (error) {
        if (requestId !== activeRequestId.current) return;
        console.error('Erro ao carregar tickets:', error);
        toast.error('Erro ao carregar seus tickets');
      } finally {
        if (requestId === activeRequestId.current) {
          setLoading(false);
        }
      }
    };

    loadRequests();
  }, [currentPage, itemsPerPage, scope, filterStatus, debouncedSearch, dateFrom, dateTo, reloadTick]);

  const handleQuickApprove = async (request) => {
    const isDark = document.documentElement.classList.contains('dark');
    const result = await Swal.fire({
      title: `Aprovar #${request.ticketNumber}?`,
      text: 'Adicione um comentário opcional de aprovação:',
      input: 'textarea',
      inputPlaceholder: 'Ex: Aprovado pela gestão da empresa...',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Aprovar Solicitação',
      cancelButtonText: 'Cancelar',
      reverseButtons: true,
      confirmButtonColor: '#059669',
      cancelButtonColor: '#6b7280',
      background: isDark ? '#1f2937' : '#ffffff',
      color: isDark ? '#f3f4f6' : '#111827'
    });
    if (!result.isConfirmed) return;

    setProcessingId(request.id);
    try {
      await ticketService.approve(request.id, typeof result.value === 'string' ? result.value.trim() : '');
      toast.success('Solicitação aprovada com sucesso!');
      setReloadTick((t) => t + 1);
    } catch (error) {
      toast.error(error.response?.data?.message || error.response?.data?.error || 'Erro ao aprovar solicitação');
    } finally {
      setProcessingId(null);
    }
  };

  const handleQuickReject = async (request) => {
    const isDark = document.documentElement.classList.contains('dark');
    const result = await Swal.fire({
      title: `Rejeitar #${request.ticketNumber}?`,
      text: 'Informe o motivo da rejeição (obrigatório):',
      input: 'textarea',
      inputPlaceholder: 'Descreva o motivo pelo qual esta solicitação foi rejeitada...',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Rejeitar Solicitação',
      cancelButtonText: 'Cancelar',
      reverseButtons: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#6b7280',
      background: isDark ? '#1f2937' : '#ffffff',
      color: isDark ? '#f3f4f6' : '#111827',
      preConfirm: (val) => {
        if (!val || !val.trim()) {
          Swal.showValidationMessage('Por favor, indique o motivo da rejeição.');
          return false;
        }
        return val.trim();
      }
    });
    if (!result.isConfirmed) return;

    setProcessingId(request.id);
    try {
      await ticketService.reject(request.id, result.value);
      toast.success('Solicitação rejeitada.');
      setReloadTick((t) => t + 1);
    } catch (error) {
      toast.error(error.response?.data?.message || error.response?.data?.error || 'Erro ao rejeitar solicitação');
    } finally {
      setProcessingId(null);
    }
  };

  const formatDate = (date) => {
    return new Date(date).toLocaleDateString('pt-PT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const indexOfFirstItem = totalItems === 0 ? 0 : (currentPage - 1) * itemsPerPage;
  const indexOfLastItem = Math.min(currentPage * itemsPerPage, totalItems);

  const handlePageChange = (pageNumber) => {
    setCurrentPage(pageNumber);
  };

  const handleItemsPerPageChange = (newItemsPerPage) => {
    setItemsPerPage(newItemsPerPage);
    setCurrentPage(1);
  };

  const clearFilters = () => {
    setSearchTerm('');
    setDebouncedSearch('');
    setDateFrom('');
    setDateTo('');
    setFilterStatus('all');
    setCurrentPage(1);
    setShowAdvancedFilters(false);
  };

  const showTeamScope = Boolean(
    isClientAdmin || user?.directionId || (scopeCounts.team > scopeCounts.mine)
  );

  const scopeTabs = [
    {
      id: 'all',
      label: showTeamScope ? (isClientAdmin ? 'Toda a Empresa' : 'Equipa & Meus') : 'Todas',
      icon: Building2,
      count: scopeCounts.team || statusCounts.all || 0,
      visible: showTeamScope
    },
    {
      id: 'mine',
      label: 'Meus Pedidos',
      icon: UserIcon,
      count: scopeCounts.mine,
      visible: true
    },
    {
      id: 'watching',
      label: 'A Observar',
      icon: Eye,
      count: scopeCounts.watching,
      visible: true
    },
    {
      id: 'approvals',
      label: 'Aprovações Pendentes',
      icon: ThumbsUp,
      count: scopeCounts.pendingApprovals,
      highlight: scopeCounts.pendingApprovals > 0,
      visible: isClientApprover
    }
  ].filter((t) => t.visible);

  const isCompositeStatus = Boolean(COMPOSITE_STATUS_LABELS[filterStatus]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white">
            {scope === 'approvals' ? 'Aprovações Pendentes' : 'Minhas Solicitações'}
          </h1>
          <p className="text-gray-500 dark:text-gray-400 mt-1 text-sm sm:text-base">
            {scope === 'approvals'
              ? 'Aprove ou rejeite solicitações de serviço pendentes da sua empresa'
              : 'Acompanhe o estado das suas solicitações, pedidos da equipa e tickets observados'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/service-catalog')}
          className="px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg flex items-center justify-center gap-2 transition-colors font-medium self-start sm:self-auto"
        >
          <ShoppingCart className="w-5 h-5" />
          Nova Solicitação
        </button>
      </div>

      {/* Scope Tabs (Meus Pedidos / Equipa-Empresa / A Observar / Aprovações) */}
      <div className="border-b border-gray-200 dark:border-gray-700 overflow-x-auto">
        <nav className="flex gap-2 min-w-max pb-px" aria-label="Escopo das solicitações">
          {scopeTabs.map((tab) => {
            const TabIcon = tab.icon;
            const active = scope === tab.id || (tab.id === 'all' && scope === 'team');
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setScope(tab.id);
                  if (tab.id === 'approvals') setFilterStatus('all');
                }}
                className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
                  active
                    ? 'border-primary-600 text-primary-600 dark:text-primary-400'
                    : 'border-transparent text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 hover:border-gray-300'
                }`}
              >
                <TabIcon className="w-4 h-4" />
                <span>{tab.label}</span>
                <span
                  className={`px-2 py-0.5 text-xs rounded-full font-semibold ${
                    tab.highlight
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                      : active
                        ? 'bg-primary-100 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300'
                        : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'
                  }`}
                >
                  {tab.count ?? 0}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Search and Advanced Filters */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
        <div className="flex flex-col lg:flex-row gap-3">
          {/* Search */}
          <div className="flex-1">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                placeholder="Pesquisar por nome do serviço, ID da solicitação ou ticket..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-10 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-primary-500 dark:bg-gray-700"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  aria-label="Limpar pesquisa"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
            className={`px-4 py-2 rounded-lg flex items-center justify-center gap-2 transition-colors ${
              showAdvancedFilters || dateFrom || dateTo
                ? 'bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300'
                : 'bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600'
            }`}
          >
            <Filter className="w-4 h-4" />
            Filtros Avançados
          </button>

          {(searchTerm || dateFrom || dateTo || filterStatus !== 'all') && (
            <button
              type="button"
              onClick={clearFilters}
              className="px-4 py-2 bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 rounded-lg flex items-center justify-center gap-2 hover:bg-red-200 dark:hover:bg-red-900/50 transition-colors"
            >
              <X className="w-4 h-4" />
              Limpar
            </button>
          )}
        </div>

        {showAdvancedFilters && (
          <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Data Inicial
                </label>
                <div className="relative">
                  <CalendarDays className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-primary-500 dark:bg-gray-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Data Final
                </label>
                <div className="relative">
                  <CalendarDays className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-primary-500 dark:bg-gray-700"
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Status Filters */}
      {scope !== 'approvals' && (
        <div className="flex gap-2.5 overflow-x-auto pb-2">
          <button
            type="button"
            onClick={() => setFilterStatus('all')}
            className={`px-3.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
              filterStatus === 'all'
                ? 'bg-primary-600 text-white'
                : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
            }`}
          >
            Todas ({statusCounts.all ?? totalItems})
          </button>

          {isCompositeStatus && (
            <button
              type="button"
              onClick={() => setFilterStatus('all')}
              className="px-3.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap bg-primary-100 dark:bg-primary-900/30 text-primary-800 dark:text-primary-200 flex items-center gap-1.5"
            >
              <span>{COMPOSITE_STATUS_LABELS[filterStatus]} ({totalItems})</span>
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {Object.entries(TICKET_STATUS_CONFIG)
            .filter(([st]) => st !== 'pending')
            .map(([statusKey, config]) => {
              const count = statusCounts[statusKey] ?? 0;
              if (count === 0 && filterStatus !== statusKey) return null;
              const IconComp = STATUS_ICON_MAP[statusKey] || Clock;
              return (
                <button
                  key={statusKey}
                  type="button"
                  onClick={() => setFilterStatus(statusKey)}
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors flex items-center gap-2 ${
                    filterStatus === statusKey
                      ? config.color
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                  }`}
                >
                  <IconComp className="w-4 h-4" />
                  {config.label}
                  <span className="opacity-70">({count})</span>
                </button>
              );
            })}
        </div>
      )}

      {/* Requests List */}
      {loading ? (
        <div className="flex items-center justify-center h-64 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
          <Loader2 className="w-8 h-8 animate-spin text-primary-500" />
        </div>
      ) : requests.length === 0 ? (
        <div className="text-center py-12 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 px-4">
          <ShoppingCart className="w-16 h-16 mx-auto text-gray-300 dark:text-gray-600 mb-4" />
          <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
            {scope === 'approvals' ? 'Sem aprovações pendentes' : 'Nenhuma solicitação encontrada'}
          </h3>
          <p className="text-gray-500 dark:text-gray-400 mb-4">
            {scope === 'approvals'
              ? 'Todas as solicitações da sua empresa que requerem aprovação já foram tratadas.'
              : searchTerm || dateFrom || dateTo || filterStatus !== 'all'
                ? 'Nenhuma solicitação corresponde aos filtros aplicados.'
                : scope === 'watching'
                  ? 'Ainda não está a observar nenhum ticket.'
                  : 'Ainda não existem solicitações registadas neste separador.'}
          </p>
          {scope !== 'approvals' && !searchTerm && !dateFrom && !dateTo && filterStatus === 'all' && (
            <button
              type="button"
              onClick={() => navigate('/service-catalog')}
              className="px-6 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg inline-flex items-center gap-2 font-medium"
            >
              <ShoppingCart className="w-5 h-5" />
              Fazer Primeira Solicitação
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {requests.map((request) => {
            const effectiveStatus = getEffectiveStatusKey(request);
            const config = TICKET_STATUS_CONFIG[effectiveStatus] || TICKET_STATUS_CONFIG.pending;
            const StatusIcon = STATUS_ICON_MAP[effectiveStatus] || Clock;
            const CatalogIcon = getIconComponent(request.catalogItem?.icon);
            const showApproveActions = canClientUserApprove(user, request);
            const isBusy = processingId === request.id;

            return (
              <div
                key={request.id}
                className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 hover:shadow-lg transition-all hover:border-primary-300 dark:hover:border-primary-700 flex flex-col"
              >
                {/* Header */}
                <div className="p-4 border-b border-gray-100 dark:border-gray-700">
                  <div className="flex items-start gap-3 mb-3">
                    <div className="w-12 h-12 rounded-xl bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center flex-shrink-0">
                      {CatalogIcon ? (
                        <CatalogIcon className="w-6 h-6 text-primary-600 dark:text-primary-400" />
                      ) : (
                        <Package className="w-6 h-6 text-primary-600 dark:text-primary-400" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-base line-clamp-2 mb-1 text-gray-900 dark:text-white">
                        {request.catalogItem?.name || request.subject}
                      </h3>
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        {request.source === 'email' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-100 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 text-xs rounded-full">
                            <Mail className="w-3 h-3" />
                            Email
                          </span>
                        )}
                        {request.source === 'portal' && request.catalogItemId && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-purple-100 dark:bg-purple-900/20 text-purple-700 dark:text-purple-300 text-xs rounded-full">
                            <ShoppingCart className="w-3 h-3" />
                            Catálogo
                          </span>
                        )}
                        {request.source === 'portal' && !request.catalogItemId && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 text-xs rounded-full">
                            <FileText className="w-3 h-3" />
                            Manual
                          </span>
                        )}
                      </div>
                      {request.ticketNumber ? (
                        <div className="flex items-center gap-1.5 text-sm">
                          <CheckCircle className="w-4 h-4 text-primary-500" />
                          <span className="font-mono font-semibold text-primary-600 dark:text-primary-400">
                            #{request.ticketNumber}
                          </span>
                        </div>
                      ) : (
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          Aguardando processamento
                        </p>
                      )}
                    </div>
                  </div>

                  <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold ${config.color}`}>
                    <StatusIcon className="w-3.5 h-3.5" />
                    <span>{config.label}</span>
                  </div>
                </div>

                {/* Body */}
                <div className="p-4 flex-1 space-y-3">
                  <div className="flex items-center gap-2 text-sm">
                    <Users className="w-4 h-4 text-gray-400 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <span className="text-gray-500 dark:text-gray-400 text-xs">Solicitante:</span>
                      <p className="font-medium text-gray-700 dark:text-gray-300 truncate">
                        {(() => {
                          const requester = request.requesterClientUser || request.requesterOrgUser || request.requester;
                          return requester?.name || requester?.email || 'Não informado';
                        })()}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-sm">
                    <Calendar className="w-4 h-4 text-gray-400 flex-shrink-0" />
                    <div className="flex-1">
                      <span className="text-gray-500 dark:text-gray-400 text-xs">Criado em:</span>
                      <p className="font-medium text-gray-700 dark:text-gray-300">
                        {formatDate(request.createdAt)}
                      </p>
                    </div>
                  </div>

                  {request.approvalStatus === 'approved' && request.approvalComments && (
                    <div className="p-3 bg-emerald-50 dark:bg-emerald-900/20 rounded-lg">
                      <div className="text-xs font-medium text-emerald-800 dark:text-emerald-300 mb-1">
                        ✓ Aprovado
                      </div>
                      <p className="text-xs text-emerald-700 dark:text-emerald-400 line-clamp-2">
                        {request.approvalComments}
                      </p>
                    </div>
                  )}

                  {request.approvalStatus === 'rejected' && request.rejectionReason && (
                    <div className="p-3 bg-red-50 dark:bg-red-900/20 rounded-lg">
                      <div className="text-xs font-medium text-red-800 dark:text-red-300 mb-1">
                        ✗ Rejeitado
                      </div>
                      <p className="text-xs text-red-700 dark:text-red-400 line-clamp-2">
                        {request.rejectionReason}
                      </p>
                    </div>
                  )}
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-gray-100 dark:border-gray-700 space-y-2">
                  {showApproveActions && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleQuickApprove(request)}
                        className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                        Aprovar
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleQuickReject(request)}
                        className="px-3 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                      >
                        <ThumbsDown className="w-3.5 h-3.5" />
                        Rejeitar
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate(`/tickets/${request.id}`)}
                    className="w-full px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg flex items-center justify-center gap-2 transition-colors font-medium text-sm"
                  >
                    <Eye className="w-4 h-4" />
                    Ver Ticket
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalItems > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 px-4 py-3">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-sm">
              <span className="text-gray-600 dark:text-gray-400">Mostrar:</span>
              <select
                value={itemsPerPage}
                onChange={(e) => handleItemsPerPageChange(Number(e.target.value))}
                className="border border-gray-300 dark:border-gray-600 rounded-lg px-2 py-1 text-sm bg-white dark:bg-gray-700 focus:ring-2 focus:ring-primary-500"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
              <span className="text-gray-600 dark:text-gray-400">por página</span>
            </div>

            <div className="text-sm text-gray-600 dark:text-gray-400">
              A mostrar {indexOfFirstItem + 1} a {indexOfLastItem} de {totalItems} solicitações
            </div>

            {/* Desktop pagination only (avoids duplicate controls on mobile) */}
            {totalPages > 1 && (
              <div className="hidden sm:flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePageChange(1)}
                  disabled={currentPage === 1}
                  className="px-2 py-1 text-sm rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  title="Primeira página"
                >
                  ««
                </button>
                <button
                  type="button"
                  onClick={() => handlePageChange(currentPage - 1)}
                  disabled={currentPage === 1}
                  className="px-2 py-1 text-sm rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  title="Página anterior"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-1">
                  {[...Array(totalPages)].map((_, index) => {
                    const pageNumber = index + 1;
                    if (
                      pageNumber === 1 ||
                      pageNumber === totalPages ||
                      (pageNumber >= currentPage - 1 && pageNumber <= currentPage + 1)
                    ) {
                      return (
                        <button
                          key={pageNumber}
                          type="button"
                          onClick={() => handlePageChange(pageNumber)}
                          className={`px-3 py-1 rounded-lg text-sm min-w-[32px] ${
                            currentPage === pageNumber
                              ? 'bg-primary-600 text-white'
                              : 'border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700'
                          }`}
                        >
                          {pageNumber}
                        </button>
                      );
                    } else if (
                      pageNumber === currentPage - 2 ||
                      pageNumber === currentPage + 2
                    ) {
                      return <span key={pageNumber} className="px-2 text-gray-400">...</span>;
                    }
                    return null;
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => handlePageChange(currentPage + 1)}
                  disabled={currentPage === totalPages}
                  className="px-2 py-1 text-sm rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  title="Próxima página"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handlePageChange(totalPages)}
                  disabled={currentPage === totalPages}
                  className="px-2 py-1 text-sm rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  title="Última página"
                >
                  »»
                </button>
              </div>
            )}
          </div>

          {/* Mobile pagination - single clean control */}
          {totalPages > 1 && (
            <div className="sm:hidden mt-3 pt-3 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between">
              <button
                type="button"
                onClick={() => handlePageChange(currentPage - 1)}
                disabled={currentPage === 1}
                className="flex items-center gap-1.5 px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" />
                Anterior
              </button>

              <span className="text-sm text-gray-600 dark:text-gray-400">
                Página {currentPage} de {totalPages}
              </span>

              <button
                type="button"
                onClick={() => handlePageChange(currentPage + 1)}
                disabled={currentPage === totalPages}
                className="flex items-center gap-1.5 px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Próxima
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default MyRequests;
