import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Clock,
  CheckCircle,
  XCircle,
  X,
  Eye,
  ThumbsUp,
  ThumbsDown,
  Loader2,
  AlertCircle,
  User,
  Calendar,
  FileText,
  MessageSquare,
  AlertTriangle,
  List,
  Package,
  Search,
  ExternalLink,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import api from '../services/api';
import toast from 'react-hot-toast';
import Modal from '../components/Modal';
import {
  extractTicketCustomFields,
  formatEstimatedDelivery,
  getTicketPriorityMeta
} from '../utils/ticketDisplay';

const PAGE_SIZE = 15;

const mapTicketToApprovalRequest = (ticket) => {
  const approvalDecision = ticket.metadata?.approvalDecision || null;
  const approvedBy =
    ticket.approvedByUser ||
    (approvalDecision?.decision === 'approved'
      ? { name: approvalDecision.actorName, actorType: approvalDecision.actorType }
      : null);
  const rejectedBy =
    ticket.rejectedByUser ||
    (approvalDecision?.decision === 'rejected'
      ? { name: approvalDecision.actorName, actorType: approvalDecision.actorType }
      : null);

  return {
    id: ticket.id,
    ticketNumber: ticket.ticketNumber,
    subject: ticket.subject,
    status:
      ticket.approvalStatus === 'approved'
        ? 'approved'
        : ticket.approvalStatus === 'rejected'
          ? 'rejected'
          : 'pending',
    catalogItem: ticket.catalogItem,
    requester:
      ticket.requester ||
      ticket.requesterClientUser ||
      ticket.requesterOrgUser ||
      ticket.requesterUser,
    createdAt: ticket.createdAt,
    approvalComments: ticket.approvalComments,
    rejectionReason: ticket.rejectionReason,
    approvedBy,
    rejectedBy,
    approvalDecision,
    approvedAt: ticket.approvedAt,
    rejectedAt: ticket.rejectedAt,
    finalPriority: ticket.priority,
    rawTicket: ticket,
    customFieldsEntries: extractTicketCustomFields(ticket)
  };
};

const CatalogApprovals = () => {
  const [requests, setRequests] = useState([]);
  const [counts, setCounts] = useState({ pending: 0, approved: 0, rejected: 0 });
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const [selectedRequest, setSelectedRequest] = useState(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [approvalAction, setApprovalAction] = useState('approve');
  const [approvalComments, setApprovalComments] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const renderIcon = (iconValue, className = 'w-6 h-6') => {
    if (iconValue && /\p{Emoji}/u.test(iconValue) && iconValue.length <= 4) {
      return <span className="text-2xl">{iconValue}</span>;
    }
    return <Package className={className} />;
  };

  useEffect(() => {
    loadCounts();
  }, []);

  useEffect(() => {
    loadRequests();
  }, [filterStatus, page, appliedSearch]);

  const loadCounts = async () => {
    try {
      const [pendingRes, approvedRes, rejectedRes] = await Promise.all([
        api.get('/tickets', { params: { requiresApproval: 'true', approvalStatus: 'pending', page: 1, limit: 1 } }),
        api.get('/tickets', { params: { requiresApproval: 'true', approvalStatus: 'approved', page: 1, limit: 1 } }),
        api.get('/tickets', { params: { requiresApproval: 'true', approvalStatus: 'rejected', page: 1, limit: 1 } })
      ]);
      setCounts({
        pending: pendingRes.data.pagination?.total ?? (pendingRes.data.tickets || []).length,
        approved: approvedRes.data.pagination?.total ?? (approvedRes.data.tickets || []).length,
        rejected: rejectedRes.data.pagination?.total ?? (rejectedRes.data.tickets || []).length
      });
    } catch {
      // Silencioso - contadores secundários
    }
  };

  const loadRequests = async () => {
    setLoading(true);
    try {
      const params = {
        requiresApproval: 'true',
        approvalStatus: filterStatus,
        page,
        limit: PAGE_SIZE
      };
      if (appliedSearch.trim()) {
        params.search = appliedSearch.trim();
      }

      const { data } = await api.get('/tickets', { params });
      const mapped = (data.tickets || []).map(mapTicketToApprovalRequest);
      setRequests(mapped);

      const total = data.pagination?.total ?? mapped.length;
      setTotalItems(total);
      setTotalPages(Math.max(1, Math.ceil(total / PAGE_SIZE)));
    } catch (error) {
      console.error('Erro ao carregar solicitações:', error);
      toast.error('Erro ao carregar solicitações de aprovação');
    } finally {
      setLoading(false);
    }
  };

  const loadRequestDetails = async (requestId) => {
    try {
      const response = await api.get(`/tickets/${requestId}`);
      setSelectedRequest(mapTicketToApprovalRequest(response.data.ticket));
      setShowDetailsModal(true);
    } catch (error) {
      toast.error('Erro ao carregar detalhes');
    }
  };

  const handleApprovalClick = (request, action) => {
    setSelectedRequest(request);
    setApprovalAction(action);
    setApprovalComments('');
    setShowApprovalModal(true);
  };

  const handleSubmitApproval = async () => {
    if (submitting) return;
    if (!approvalComments.trim() && approvalAction === 'reject') {
      toast.error('Por favor, forneça um motivo para a rejeição');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint =
        approvalAction === 'approve'
          ? `/tickets/${selectedRequest.id}/approve`
          : `/tickets/${selectedRequest.id}/reject`;

      await api.patch(endpoint, {
        comments: approvalComments.trim(),
        reason: approvalComments.trim()
      });

      toast.success(
        approvalAction === 'approve'
          ? 'Solicitação aprovada com sucesso!'
          : 'Solicitação rejeitada e encerrada.'
      );

      setShowApprovalModal(false);
      setApprovalComments('');
      await Promise.all([loadRequests(), loadCounts()]);
    } catch (error) {
      console.error('Erro ao processar aprovação:', error);
      toast.error(error.response?.data?.message || error.response?.data?.error || 'Erro ao processar aprovação');
    } finally {
      setSubmitting(false);
    }
  };

  const statusConfig = {
    pending: {
      label: 'Aguardando Aprovação',
      icon: Clock,
      color: 'text-amber-700 bg-amber-100 dark:text-amber-300 dark:bg-amber-900/30'
    },
    approved: {
      label: 'Aprovado',
      icon: CheckCircle,
      color: 'text-green-700 bg-green-100 dark:text-green-300 dark:bg-green-900/30'
    },
    rejected: {
      label: 'Rejeitado',
      icon: XCircle,
      color: 'text-red-700 bg-red-100 dark:text-red-300 dark:bg-red-900/30'
    }
  };

  const formatDate = (date) => {
    if (!date) return '—';
    return new Date(date).toLocaleDateString('pt-PT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const totalAll = counts.pending + counts.approved + counts.rejected;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white">Aprovações de Solicitações</h1>
        <p className="text-gray-500 dark:text-gray-400 mt-1 text-sm">
          Acompanhe e decida solicitações de serviço pendentes com paginação server-side
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-gray-800 rounded-xl p-4 border border-gray-200 dark:border-gray-700">
          <div className="text-xs text-gray-500 dark:text-gray-400">Total</div>
          <div className="text-2xl font-bold mt-1 text-gray-900 dark:text-white">{totalAll}</div>
        </div>
        <div className="bg-amber-50 dark:bg-amber-900/20 rounded-xl p-4 border border-amber-200 dark:border-amber-800">
          <div className="text-xs text-amber-700 dark:text-amber-300">Pendentes</div>
          <div className="text-2xl font-bold mt-1 text-amber-700 dark:text-amber-300">{counts.pending}</div>
        </div>
        <div className="bg-green-50 dark:bg-green-900/20 rounded-xl p-4 border border-green-200 dark:border-green-800">
          <div className="text-xs text-green-700 dark:text-green-300">Aprovados</div>
          <div className="text-2xl font-bold mt-1 text-green-700 dark:text-green-300">{counts.approved}</div>
        </div>
        <div className="bg-red-50 dark:bg-red-900/20 rounded-xl p-4 border border-red-200 dark:border-red-800">
          <div className="text-xs text-red-700 dark:text-red-300">Rejeitados</div>
          <div className="text-2xl font-bold mt-1 text-red-700 dark:text-red-300">{counts.rejected}</div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {Object.entries(statusConfig).map(([status, config]) => (
            <button
              key={status}
              type="button"
              onClick={() => {
                setFilterStatus(status);
                setPage(1);
              }}
              className={`px-3.5 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors ${
                filterStatus === status
                  ? config.color
                  : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
              }`}
            >
              <config.icon className="w-4 h-4" />
              {config.label}
              <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-white/60 dark:bg-black/20">
                {counts[status]}
              </span>
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setAppliedSearch(searchQuery);
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1 md:w-64">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Pesquisar #TKT ou assunto..."
              className="w-full pl-9 pr-8 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setAppliedSearch('');
                  setPage(1);
                }}
                aria-label="Limpar pesquisa"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="px-3.5 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium"
          >
            Buscar
          </button>
        </form>
      </div>

      {/* Requests List */}
      {loading ? (
        <div className="flex items-center justify-center h-64">
          <Loader2 className="w-8 h-8 animate-spin text-primary-500" />
        </div>
      ) : requests.length === 0 ? (
        <div className="text-center py-12 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
          <Clock className="w-14 h-14 mx-auto text-gray-300 dark:text-gray-600 mb-3" />
          <h3 className="text-lg font-semibold mb-1 text-gray-900 dark:text-white">Nenhuma solicitação encontrada</h3>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Não há solicitações em &quot;{statusConfig[filterStatus]?.label}&quot;.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {requests.map((request) => {
            const config = statusConfig[request.status] || statusConfig.pending;
            const StatusIcon = config.icon;

            return (
              <div
                key={request.id}
                className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 hover:shadow-md transition-shadow p-5 space-y-3"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-2">
                      <div className="w-11 h-11 bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-300 rounded-lg flex items-center justify-center shrink-0">
                        {renderIcon(request.catalogItem?.icon)}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-semibold text-base text-gray-900 dark:text-white truncate">
                          {request.catalogItem?.name || request.subject}
                        </h3>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {request.ticketNumber} {request.subject && request.catalogItem?.name ? `• ${request.subject}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-gray-600 dark:text-gray-400 mb-2">
                      <span className="inline-flex items-center gap-1">
                        <User className="w-3.5 h-3.5" />
                        {request.requester?.name || 'Desconhecido'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {formatDate(request.createdAt)}
                      </span>
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-medium ${config.color}`}>
                        <StatusIcon className="w-3.5 h-3.5" />
                        {config.label}
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Link
                      to={`/tickets/${request.id}`}
                      className="px-3 py-2 text-xs font-medium border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 rounded-lg inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Abrir Ticket
                    </Link>

                    <button
                      type="button"
                      onClick={() => loadRequestDetails(request.id)}
                      className="px-3 py-2 text-xs font-medium bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-lg inline-flex items-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Detalhes
                    </button>

                    {request.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleApprovalClick(request, 'approve')}
                          className="px-3 py-2 text-xs font-semibold bg-green-600 hover:bg-green-700 text-white rounded-lg inline-flex items-center gap-1.5"
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                          Aprovar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApprovalClick(request, 'reject')}
                          className="px-3 py-2 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-lg inline-flex items-center gap-1.5"
                        >
                          <ThumbsDown className="w-3.5 h-3.5" />
                          Rejeitar
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {request.status === 'approved' && (request.approvedBy?.name || request.approvalComments) && (
                  <div className="p-3 bg-green-50 dark:bg-green-900/20 rounded-lg flex gap-2 text-xs">
                    <CheckCircle className="w-4 h-4 text-green-600 dark:text-green-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-medium text-green-800 dark:text-green-300">
                        Aprovado por {request.approvedBy?.name || 'Aprovador'}
                        {request.approvalDecision?.actorType === 'client' && (
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-green-200 dark:bg-green-800 text-[10px]">
                            Portal Cliente
                          </span>
                        )}
                      </div>
                      {request.approvalComments && (
                        <p className="text-green-700 dark:text-green-400 mt-0.5">{request.approvalComments}</p>
                      )}
                    </div>
                  </div>
                )}

                {request.status === 'rejected' && (request.rejectedBy?.name || request.rejectionReason) && (
                  <div className="p-3 bg-red-50 dark:bg-red-900/20 rounded-lg flex gap-2 text-xs">
                    <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-medium text-red-800 dark:text-red-300">
                        Rejeitado por {request.rejectedBy?.name || 'Aprovador'}
                        {request.approvalDecision?.actorType === 'client' && (
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-red-200 dark:bg-red-800 text-[10px]">
                            Portal Cliente
                          </span>
                        )}
                      </div>
                      {request.rejectionReason && (
                        <p className="text-red-700 dark:text-red-400 mt-0.5">{request.rejectionReason}</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {/* Paginação server-side */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 px-4 py-3 text-sm">
              <span className="text-gray-600 dark:text-gray-400">
                Página {page} de {totalPages} ({totalItems} solicitações)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg border border-gray-300 dark:border-gray-600 disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded-lg border border-gray-300 dark:border-gray-600 disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Approval Modal */}
      <Modal
        isOpen={showApprovalModal}
        onClose={() => {
          if (submitting) return;
          setShowApprovalModal(false);
          setSelectedRequest(null);
          setApprovalComments('');
        }}
      >
        <div className="bg-white dark:bg-gray-800 rounded-xl max-w-xl w-full overflow-hidden">
          {selectedRequest && (
            <>
              <div className={`${approvalAction === 'approve' ? 'bg-green-600' : 'bg-red-600'} px-6 py-4 text-white`}>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-white/20 rounded-lg flex items-center justify-center">
                    {approvalAction === 'approve' ? <CheckCircle className="w-6 h-6" /> : <XCircle className="w-6 h-6" />}
                  </div>
                  <div>
                    <h2 className="text-xl font-bold">
                      {approvalAction === 'approve' ? 'Aprovar Solicitação' : 'Rejeitar Solicitação'}
                    </h2>
                    <p className="text-sm opacity-90">
                      {selectedRequest.ticketNumber} — {selectedRequest.catalogItem?.name || selectedRequest.subject}
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2 text-gray-700 dark:text-gray-300">
                    {approvalAction === 'approve' ? 'Comentários (opcional)' : 'Motivo da Rejeição *'}
                  </label>
                  <textarea
                    value={approvalComments}
                    onChange={(e) => setApprovalComments(e.target.value)}
                    required={approvalAction === 'reject'}
                    rows={4}
                    className="w-full px-3.5 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    placeholder={
                      approvalAction === 'approve'
                        ? 'Adicione observações sobre a aprovação...'
                        : 'Explique claramente o motivo da rejeição...'
                    }
                  />
                </div>

                <div
                  className={`p-3 rounded-lg flex gap-2 border text-xs ${
                    approvalAction === 'approve'
                      ? 'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-200'
                      : 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
                  }`}
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {approvalAction === 'approve'
                      ? 'Ao aprovar, o ticket passa para "Novo" e o relógio de SLA é iniciado/retomado.'
                      : 'Ao rejeitar, o ticket é encerrado e o solicitante é notificado com o motivo.'}
                  </span>
                </div>
              </div>

              <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 flex justify-end gap-3">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setShowApprovalModal(false)}
                  className="px-5 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm font-medium hover:bg-gray-100 dark:hover:bg-gray-700"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSubmitApproval}
                  className={`px-5 py-2 text-white rounded-lg text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50 ${
                    approvalAction === 'approve' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
                  }`}
                >
                  {submitting
                    ? 'A processar...'
                    : approvalAction === 'approve'
                      ? 'Confirmar Aprovação'
                      : 'Confirmar Rejeição'}
                </button>
              </div>
            </>
          )}
        </div>
      </Modal>

      {/* Details Modal */}
      <Modal
        isOpen={showDetailsModal}
        onClose={() => {
          setShowDetailsModal(false);
          setSelectedRequest(null);
        }}
      >
        <div className="bg-white dark:bg-gray-800 rounded-xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
          {selectedRequest && (
            <>
              <div className="bg-blue-600 px-6 py-4 flex items-center justify-between text-white">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 bg-white/20 rounded-lg flex items-center justify-center shrink-0">
                    {renderIcon(selectedRequest.catalogItem?.icon, 'w-6 h-6 text-white')}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold truncate">{selectedRequest.catalogItem?.name || selectedRequest.subject}</h2>
                    <p className="text-xs text-blue-100">{selectedRequest.ticketNumber}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Link
                    to={`/tickets/${selectedRequest.id}`}
                    className="px-3 py-1.5 text-xs font-semibold bg-white/20 hover:bg-white/30 rounded-lg inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Ir para Ticket
                  </Link>
                  <button
                    type="button"
                    onClick={() => setShowDetailsModal(false)}
                    className="p-1.5 hover:bg-white/20 rounded-lg"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-3 bg-gray-50 dark:bg-gray-900/40 rounded-lg border border-gray-200 dark:border-gray-700">
                    <div className="text-xs text-gray-500 dark:text-gray-400 mb-1">Estado</div>
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${statusConfig[selectedRequest.status].color}`}>
                      {React.createElement(statusConfig[selectedRequest.status].icon, { className: 'w-3.5 h-3.5' })}
                      {statusConfig[selectedRequest.status].label}
                    </span>
                  </div>

                  <div className="p-3 bg-gray-50 dark:bg-gray-900/40 rounded-lg border border-gray-200 dark:border-gray-700">
                    <div className="text-xs text-gray-500 dark:text-gray-400 mb-1">Prioridade</div>
                    <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-semibold ${getTicketPriorityMeta(selectedRequest.finalPriority).badgeClass}`}>
                      {getTicketPriorityMeta(selectedRequest.finalPriority).label}
                    </span>
                  </div>

                  <div className="p-3 bg-gray-50 dark:bg-gray-900/40 rounded-lg border border-gray-200 dark:border-gray-700">
                    <div className="text-xs text-gray-500 dark:text-gray-400 mb-1">Solicitado em</div>
                    <div className="text-sm font-medium text-gray-900 dark:text-white">{formatDate(selectedRequest.createdAt)}</div>
                  </div>
                </div>

                {/* Informações do Serviço */}
                {selectedRequest.catalogItem && (
                  <div className="p-4 bg-gray-50 dark:bg-gray-900/40 rounded-xl border border-gray-200 dark:border-gray-700 space-y-3">
                    <h3 className="text-sm font-semibold flex items-center gap-2 text-primary-600 dark:text-primary-400">
                      <FileText className="w-4 h-4" />
                      Informações do Serviço
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                      {selectedRequest.catalogItem.estimatedDeliveryTime && (
                        <div>
                          <div className="text-xs text-gray-500">Prazo Estimado</div>
                          <div className="font-medium">
                            {formatEstimatedDelivery(selectedRequest.catalogItem.estimatedDeliveryTime)}
                          </div>
                        </div>
                      )}
                      {Number(selectedRequest.catalogItem.estimatedCost) > 0 && (
                        <div>
                          <div className="text-xs text-gray-500">Custo Estimado</div>
                          <div className="font-medium">
                            {Number(selectedRequest.catalogItem.estimatedCost).toLocaleString('pt-PT', { minimumFractionDigits: 2 })}{' '}
                            {selectedRequest.catalogItem.costCurrency || 'AOA'}
                          </div>
                        </div>
                      )}
                      <div>
                        <div className="text-xs text-gray-500">Solicitante</div>
                        <div className="font-medium">{selectedRequest.requester?.name || '—'}</div>
                        <div className="text-xs text-gray-500">{selectedRequest.requester?.email}</div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Dados Preenchidos (renderização segura sem [object Object]) */}
                {selectedRequest.customFieldsEntries && selectedRequest.customFieldsEntries.length > 0 && (
                  <div>
                    <h3 className="text-sm font-semibold flex items-center gap-2 text-primary-600 dark:text-primary-400 mb-3">
                      <List className="w-4 h-4" />
                      Dados Preenchidos no Formulário
                    </h3>
                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {selectedRequest.customFieldsEntries.map((entry) => (
                        <div
                          key={entry.key}
                          className="p-3 bg-gray-50 dark:bg-gray-700/40 rounded-lg border border-gray-200 dark:border-gray-700"
                        >
                          <dt className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">
                            {entry.label}
                          </dt>
                          <dd className="text-sm font-medium text-gray-900 dark:text-white break-words">
                            {entry.displayValue}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}

                {/* Decisão registada */}
                {selectedRequest.status === 'approved' && selectedRequest.approvedBy && (
                  <div className="p-4 bg-green-50 dark:bg-green-900/20 rounded-xl border border-green-200 dark:border-green-800 space-y-1 text-sm">
                    <div className="font-semibold text-green-900 dark:text-green-200">
                      Aprovado por {selectedRequest.approvedBy.name} em {formatDate(selectedRequest.approvedAt)}
                    </div>
                    {selectedRequest.approvalComments && (
                      <p className="text-green-800 dark:text-green-300 flex items-start gap-1.5">
                        <MessageSquare className="w-4 h-4 shrink-0 mt-0.5" />
                        {selectedRequest.approvalComments}
                      </p>
                    )}
                  </div>
                )}

                {selectedRequest.status === 'rejected' && selectedRequest.rejectedBy && (
                  <div className="p-4 bg-red-50 dark:bg-red-900/20 rounded-xl border border-red-200 dark:border-red-800 space-y-1 text-sm">
                    <div className="font-semibold text-red-900 dark:text-red-200">
                      Rejeitado por {selectedRequest.rejectedBy.name} em {formatDate(selectedRequest.rejectedAt)}
                    </div>
                    {selectedRequest.rejectionReason && (
                      <p className="text-red-800 dark:text-red-300 flex items-start gap-1.5">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        {selectedRequest.rejectionReason}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
};

export default CatalogApprovals;
