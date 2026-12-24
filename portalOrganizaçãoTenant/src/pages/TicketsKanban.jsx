import { useState, useEffect, useMemo } from 'react';
import { DragDropContext, Droppable, Draggable } from 'react-beautiful-dnd';
import {
  AlertCircle,
  Clock,
  CheckCircle2,
  XCircle,
  User,
  UserCheck,
  Calendar,
  Tag,
  MessageSquare,
  Paperclip,
  Filter,
  X,
  Search,
  Lock,
  EyeOff,
  Eye
} from 'lucide-react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ticketService } from '../services/api';
import clientService from '../services/clientService';
import { getUsers } from '../services/userService';
import { useAuthStore } from '../store/authStore';
import { computeTicketSlaSnapshot, getTicketPriorityMeta } from '../utils/ticketDisplay';

const LOCKED_DRAG_STATUSES = ['aguardando_aprovacao', 'resolvido', 'fechado', 'cancelado'];

const TicketsKanban = () => {
  const { user: currentUser } = useAuthStore();
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [claimingId, setClaimingId] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [hideClosed, setHideClosed] = useState(false);

  // Estados de filtros
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({
    clientId: '',
    assigneeId: '',
    myTickets: false
  });
  const [clients, setClients] = useState([]);
  const [users, setUsers] = useState([]);

  const statusConfig = {
    novo: {
      label: 'Novo',
      color: 'bg-blue-100 dark:bg-blue-900/50',
      textColor: 'text-blue-800 dark:text-blue-200',
      borderColor: 'border-blue-300 dark:border-blue-700',
      icon: AlertCircle
    },
    aguardando_aprovacao: {
      label: 'Aguardando Aprovação',
      color: 'bg-amber-100 dark:bg-amber-900/50',
      textColor: 'text-amber-800 dark:text-amber-200',
      borderColor: 'border-amber-300 dark:border-amber-700',
      icon: Clock
    },
    em_progresso: {
      label: 'Em Progresso',
      color: 'bg-yellow-100 dark:bg-yellow-900/50',
      textColor: 'text-yellow-800 dark:text-yellow-200',
      borderColor: 'border-yellow-300 dark:border-yellow-700',
      icon: Clock
    },
    aguardando_cliente: {
      label: 'Aguardando Cliente',
      color: 'bg-purple-100 dark:bg-purple-900/50',
      textColor: 'text-purple-800 dark:text-purple-200',
      borderColor: 'border-purple-300 dark:border-purple-700',
      icon: User
    },
    resolvido: {
      label: 'Resolvido',
      color: 'bg-green-100 dark:bg-green-900/50',
      textColor: 'text-green-800 dark:text-green-200',
      borderColor: 'border-green-300 dark:border-green-700',
      icon: CheckCircle2
    },
    fechado: {
      label: 'Fechado',
      color: 'bg-gray-100 dark:bg-gray-800',
      textColor: 'text-gray-800 dark:text-gray-200',
      borderColor: 'border-gray-300 dark:border-gray-700',
      icon: XCircle
    }
  };

  useEffect(() => {
    loadClients();
    loadUsers();
  }, []);

  useEffect(() => {
    loadTickets();
  }, [filters]);

  const loadTickets = async () => {
    setLoading(true);
    try {
      const params = { limit: 100 };

      if (filters.clientId) params.clientId = filters.clientId;
      if (filters.assigneeId) params.assigneeId = filters.assigneeId;
      if (filters.myTickets && currentUser) params.assigneeId = currentUser.id;

      const response = await ticketService.getTickets(params);
      const ticketsData = response.tickets || [];
      setTickets(ticketsData.filter((t) => t && t.id));
    } catch (error) {
      console.error('Erro ao carregar tickets:', error);
      toast.error('Erro ao carregar tickets');
    } finally {
      setLoading(false);
    }
  };

  const loadClients = async () => {
    try {
      const response = await clientService.getAll();
      setClients(response.clients || []);
    } catch (error) {
      console.error('Erro ao carregar clientes:', error);
    }
  };

  const loadUsers = async () => {
    try {
      const response = await getUsers();
      setUsers(response.users || []);
    } catch (error) {
      console.error('Erro ao carregar usuários:', error);
    }
  };

  const columns = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const visible = q
      ? tickets.filter((t) =>
          String(t.ticketNumber || '').toLowerCase().includes(q) ||
          String(t.subject || '').toLowerCase().includes(q) ||
          String(t.requester?.name || '').toLowerCase().includes(q) ||
          String(t.assignee?.name || '').toLowerCase().includes(q)
        )
      : tickets;

    return {
      novo: visible.filter((t) => t.status === 'novo'),
      aguardando_aprovacao: visible.filter((t) => t.status === 'aguardando_aprovacao'),
      em_progresso: visible.filter((t) => t.status === 'em_progresso'),
      aguardando_cliente: visible.filter((t) => t.status === 'aguardando_cliente'),
      resolvido: visible.filter((t) => t.status === 'resolvido'),
      fechado: visible.filter((t) => t.status === 'fechado')
    };
  }, [tickets, searchTerm]);

  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({
      ...prev,
      [key]: value,
      ...(key === 'myTickets' && value ? { assigneeId: '' } : {}),
      ...(key === 'assigneeId' && value ? { myTickets: false } : {})
    }));
  };

  const clearFilters = () => {
    setFilters({
      clientId: '',
      assigneeId: '',
      myTickets: false
    });
  };

  const hasActiveFilters = filters.clientId || filters.assigneeId || filters.myTickets;

  const handleQuickClaim = async (ticket) => {
    if (claimingId || !currentUser?.id) return;
    setClaimingId(ticket.id);
    try {
      const payload = { assigneeId: currentUser.id };
      if (ticket.status === 'novo') {
        payload.status = 'em_progresso';
      }
      await ticketService.updateTicket(ticket.id, payload);
      toast.success(`Ticket ${ticket.ticketNumber} assumido!`);
      await loadTickets();
    } catch (error) {
      toast.error(error.response?.data?.message || error.response?.data?.error || 'Erro ao assumir ticket');
    } finally {
      setClaimingId(null);
    }
  };

  const onDragEnd = async (result) => {
    const { source, destination, draggableId } = result;

    if (!destination) return;
    if (source.droppableId === destination.droppableId && source.index === destination.index) return;

    const movedTicket = tickets.find((t) => String(t.id) === String(draggableId));
    if (!movedTicket) return;

    // Bloquear transições inválidas
    if (LOCKED_DRAG_STATUSES.includes(movedTicket.status)) {
      toast.error('Este ticket não pode ser movido diretamente no Kanban.');
      return;
    }

    if (destination.droppableId === 'aguardando_aprovacao') {
      toast.error('Não é possível mover tickets manualmente para "Aguardando Aprovação".');
      return;
    }

    // Atualização otimista
    const previousTickets = tickets;
    setTickets((prev) =>
      prev.map((t) => (String(t.id) === String(draggableId) ? { ...t, status: destination.droppableId } : t))
    );

    try {
      const payload = { status: destination.droppableId };
      if (destination.droppableId === 'em_progresso' && !movedTicket.assigneeId && currentUser?.id) {
        payload.assigneeId = currentUser.id;
      }
      await ticketService.updateTicket(draggableId, payload);
      toast.success(`Ticket movido para ${statusConfig[destination.droppableId].label}`);
      if (payload.assigneeId) {
        loadTickets();
      }
    } catch (error) {
      const errorMessage = error.response?.data?.message || error.response?.data?.error || 'Erro ao atualizar status do ticket';
      const errorReason = error.response?.data?.reason;

      if (errorReason === 'ticket_closed') {
        toast.error('Não é possível mover tickets concluídos (resolvido/fechado)');
      } else if (errorReason === 'ticket_not_assigned') {
        toast.error('Ticket deve ser atribuído antes de mudar o status');
      } else {
        toast.error(errorMessage);
      }

      setTickets(previousTickets);
    }
  };

  const visibleStatusEntries = Object.entries(statusConfig).filter(
    ([status]) => !(hideClosed && status === 'fechado')
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Kanban de Tickets</h1>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            Arraste e solte tickets ativos para alterar o estado (tickets em aprovação ou encerrados ficam protegidos)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Pesquisa rápida */}
          <div className="relative flex-1 sm:flex-none sm:w-64">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filtrar no quadro..."
              className="w-full pl-9 pr-8 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Limpar pesquisa"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setHideClosed((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg border transition-colors ${
              hideClosed
                ? 'bg-primary-50 dark:bg-primary-900/30 border-primary-300 dark:border-primary-700 text-primary-700 dark:text-primary-300'
                : 'bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700'
            }`}
          >
            {hideClosed ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            {hideClosed ? 'Mostrar Fechados' : 'Ocultar Fechados'}
          </button>

          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg transition-colors ${
              hasActiveFilters
                ? 'bg-primary-600 text-white hover:bg-primary-700'
                : 'bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700'
            }`}
          >
            <Filter className="w-4 h-4" />
            Filtros
            {hasActiveFilters && (
              <span className="px-1.5 py-0.5 bg-white/20 rounded-full text-xs font-medium">
                {[filters.clientId, filters.assigneeId, filters.myTickets].filter(Boolean).length}
              </span>
            )}
          </button>

          <Link
            to="/tickets"
            className="px-3.5 py-2 text-sm font-medium bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 rounded-lg transition-colors"
          >
            Ver Tabela
          </Link>
        </div>
      </div>

      {/* Filtros */}
      {showFilters && (
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-4 border border-gray-200 dark:border-gray-700">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-gray-900 dark:text-white">Filtros</h3>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-sm text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white flex items-center gap-1"
              >
                <X className="w-4 h-4" />
                Limpar Filtros
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Cliente
              </label>
              <select
                value={filters.clientId}
                onChange={(e) => handleFilterChange('clientId', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-primary-500 dark:bg-gray-700 dark:text-white"
              >
                <option value="">Todos os clientes</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Atribuído a
              </label>
              <select
                value={filters.assigneeId}
                onChange={(e) => handleFilterChange('assigneeId', e.target.value)}
                disabled={filters.myTickets}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-primary-500 dark:bg-gray-700 dark:text-white disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <option value="">Todos os usuários</option>
                {users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Visualização
              </label>
              <label className="flex items-center gap-2 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700/50">
                <input
                  type="checkbox"
                  checked={filters.myTickets}
                  onChange={(e) => handleFilterChange('myTickets', e.target.checked)}
                  className="w-4 h-4 text-primary-600 rounded focus:ring-2 focus:ring-primary-500"
                />
                <span className="text-sm text-gray-900 dark:text-white">
                  Apenas meus tickets
                </span>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Kanban Board */}
      <DragDropContext onDragEnd={onDragEnd}>
        <div className="flex gap-4 overflow-x-auto pb-4" style={{ scrollBehavior: 'smooth' }}>
          {visibleStatusEntries.map(([status, config]) => {
            const Icon = config.icon;
            const columnTickets = columns[status] || [];
            const isDropDisabled = status === 'aguardando_aprovacao';

            return (
              <div key={status} className="flex flex-col w-[320px] flex-shrink-0">
                {/* Column Header */}
                <div className={`${config.color} ${config.textColor} rounded-t-lg p-3.5 border-b-2 ${config.borderColor}`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Icon className="w-4 h-4" />
                      <h3 className="font-semibold text-sm">{config.label}</h3>
                    </div>
                    <span className="px-2 py-0.5 bg-white dark:bg-gray-800 rounded-full text-xs font-semibold">
                      {columnTickets.length}
                    </span>
                  </div>
                </div>

                {/* Droppable Area */}
                <Droppable droppableId={status} isDropDisabled={isDropDisabled}>
                  {(provided, snapshot) => (
                    <div
                      ref={provided.innerRef}
                      {...provided.droppableProps}
                      className={`flex-1 p-2.5 rounded-b-lg min-h-[500px] transition-colors ${
                        snapshot.isDraggingOver
                          ? 'bg-blue-50 dark:bg-blue-900/20'
                          : 'bg-gray-50 dark:bg-gray-800/50'
                      }`}
                    >
                      <div className="space-y-3">
                        {columnTickets.map((ticket, index) => {
                          const isDragDisabled = LOCKED_DRAG_STATUSES.includes(ticket.status);
                          const priorityMeta = getTicketPriorityMeta(ticket.internalPriority || ticket.priority);
                          const slaSnap = ticket.sla ? computeTicketSlaSnapshot(ticket, ticket.sla) : null;
                          const canClaim = !ticket.assigneeId && !isDragDisabled;

                          return (
                            <Draggable
                              key={String(ticket.id)}
                              draggableId={String(ticket.id)}
                              index={index}
                              isDragDisabled={isDragDisabled}
                            >
                              {(provided, snapshot) => (
                                <div
                                  ref={provided.innerRef}
                                  {...provided.draggableProps}
                                  {...provided.dragHandleProps}
                                  className={`bg-white dark:bg-gray-800 rounded-lg p-3.5 shadow-sm border border-gray-200 dark:border-gray-700 hover:shadow-md transition-shadow flex flex-col gap-2.5 ${
                                    isDragDisabled ? 'cursor-default opacity-95' : 'cursor-move'
                                  } ${snapshot.isDragging ? 'shadow-lg ring-2 ring-primary-500' : ''}`}
                                >
                                  {/* Header */}
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex-1 min-w-0">
                                      <Link
                                        to={`/tickets/${ticket.id}`}
                                        className="font-medium text-sm text-gray-900 dark:text-white hover:text-primary-600 dark:hover:text-primary-400 block break-words"
                                        title={ticket.subject}
                                      >
                                        <span className="line-clamp-2">{ticket.subject}</span>
                                      </Link>
                                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                        #{ticket.ticketNumber}
                                      </p>
                                    </div>
                                    {isDragDisabled && (
                                      <span
                                        className="p-1 rounded bg-gray-100 dark:bg-gray-700 text-gray-400 shrink-0"
                                        title="Movimento por arrasto bloqueado neste estado — abra o ticket para agir"
                                      >
                                        <Lock className="w-3.5 h-3.5" />
                                      </span>
                                    )}
                                  </div>

                                  {/* Priority & SLA */}
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-full ${priorityMeta.badgeClass}`}>
                                      <Tag className="w-3 h-3" />
                                      {priorityMeta.label}
                                    </span>
                                    {slaSnap && (
                                      <span
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-full ${
                                          slaSnap.summaryTone === 'breached'
                                            ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                                            : slaSnap.summaryTone === 'paused'
                                              ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300'
                                              : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'
                                        }`}
                                      >
                                        <Clock className="w-3 h-3" />
                                        {slaSnap.summaryLabel}
                                      </span>
                                    )}
                                  </div>

                                  {/* Requester & Assignee */}
                                  <div className="space-y-1.5">
                                    {ticket.requester && (
                                      <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-400 min-w-0">
                                        <User className="w-3.5 h-3.5 flex-shrink-0" />
                                        <span className="truncate" title={ticket.requester.name}>
                                          {ticket.requester.name}
                                        </span>
                                      </div>
                                    )}

                                    {ticket.assignee ? (
                                      <div className="flex items-center gap-2 min-w-0">
                                        <div className="w-5 h-5 bg-primary-100 dark:bg-primary-900 rounded-full flex items-center justify-center flex-shrink-0">
                                          <span className="text-[11px] font-medium text-primary-600 dark:text-primary-400">
                                            {ticket.assignee.name.charAt(0).toUpperCase()}
                                          </span>
                                        </div>
                                        <span className="text-xs text-gray-600 dark:text-gray-400 truncate" title={ticket.assignee.name}>
                                          {ticket.assignee.name}
                                        </span>
                                      </div>
                                    ) : canClaim ? (
                                      <button
                                        type="button"
                                        disabled={claimingId === ticket.id}
                                        onClick={() => handleQuickClaim(ticket)}
                                        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 transition-colors disabled:opacity-50"
                                      >
                                        <UserCheck className="w-3.5 h-3.5" />
                                        {claimingId === ticket.id ? 'A assumir...' : 'Assumir Ticket'}
                                      </button>
                                    ) : null}
                                  </div>

                                  {/* Footer */}
                                  <div className="flex items-center justify-between pt-2 border-t border-gray-200 dark:border-gray-700 mt-auto">
                                    <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400">
                                      {ticket._count?.comments > 0 && (
                                        <div className="flex items-center gap-1">
                                          <MessageSquare className="w-3 h-3" />
                                          <span>{ticket._count.comments}</span>
                                        </div>
                                      )}
                                      {ticket._count?.attachments > 0 && (
                                        <div className="flex items-center gap-1">
                                          <Paperclip className="w-3 h-3" />
                                          <span>{ticket._count.attachments}</span>
                                        </div>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400">
                                      <Calendar className="w-3 h-3" />
                                      <span>
                                        {new Date(ticket.createdAt).toLocaleDateString('pt-PT', {
                                          day: '2-digit',
                                          month: 'short'
                                        })}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </Draggable>
                          );
                        })}
                      </div>
                      {provided.placeholder}

                      {columnTickets.length === 0 && (
                        <div className="text-center py-8 text-gray-400 dark:text-gray-500 text-sm">
                          Nenhum ticket
                        </div>
                      )}
                    </div>
                  )}
                </Droppable>
              </div>
            );
          })}
        </div>
      </DragDropContext>
    </div>
  );
};

export default TicketsKanban;
