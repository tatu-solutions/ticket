import { useState, useEffect } from 'react';
import { GitMerge, X, AlertTriangle, CheckCircle, Search } from 'lucide-react';
import api from '../services/api';
import toast from 'react-hot-toast';
import { confirmAction } from '../utils/alerts';
import { getTicketStatusMeta } from '../utils/ticketDisplay';

const BLOCKED_MERGE_STATUSES = ['fechado', 'resolvido', 'cancelado', 'aguardando_aprovacao'];

const MergeTicketsModal = ({ ticketId, ticketClientId = null, onClose, onSuccess }) => {
  const [duplicates, setDuplicates] = useState([]);
  const [selectedTickets, setSelectedTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [merging, setMerging] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    loadDuplicates();
  }, [ticketId]);

  const isEligibleForMerge = (candidate) => {
    if (!candidate || candidate.id === ticketId) return false;
    if (BLOCKED_MERGE_STATUSES.includes(candidate.status)) return false;
    // Isolamento B2B: impedir mesclar tickets de empresas clientes diferentes
    if (ticketClientId && candidate.clientId && candidate.clientId !== ticketClientId) {
      return false;
    }
    return true;
  };

  const loadDuplicates = async () => {
    try {
      const { data } = await api.get(`/tickets/${ticketId}/duplicates`);
      const eligible = (data.possibleDuplicates || []).filter(isEligibleForMerge);
      setDuplicates(eligible);
    } catch (error) {
      console.error('Erro ao carregar duplicatas:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;

    setSearching(true);
    try {
      const params = { search: searchQuery.trim(), limit: 15 };
      if (ticketClientId) {
        params.clientId = ticketClientId;
      }
      const { data } = await api.get('/tickets', { params });
      const filtered = (data.tickets || []).filter(
        (t) => isEligibleForMerge(t) && !selectedTickets.includes(t.id)
      );
      setSearchResults(filtered);
    } catch (error) {
      toast.error('Erro ao buscar tickets');
    } finally {
      setSearching(false);
    }
  };

  const toggleTicket = (id) => {
    setSelectedTickets((prev) =>
      prev.includes(id)
        ? prev.filter((tid) => tid !== id)
        : [...prev, id]
    );
  };

  const handleMerge = async () => {
    if (selectedTickets.length === 0) {
      toast.error('Selecione pelo menos um ticket para mesclar');
      return;
    }

    const confirmed = await confirmAction(
      'Mesclar tickets?',
      `Tem certeza que deseja mesclar ${selectedTickets.length} ticket(s)? Esta ação não pode ser desfeita.`,
      'Sim, mesclar!',
      'Cancelar'
    );

    if (!confirmed) return;

    setMerging(true);
    try {
      const { data } = await api.post('/tickets/merge', {
        targetTicketId: ticketId,
        sourceTicketIds: selectedTickets
      });

      toast.success(data.message || 'Tickets mesclados com sucesso');
      onSuccess?.();
      onClose();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao mesclar tickets');
    } finally {
      setMerging(false);
    }
  };

  const allTickets = [...duplicates, ...searchResults].reduce((acc, ticket) => {
    if (!acc.find((t) => t.id === ticket.id)) {
      acc.push(ticket);
    }
    return acc;
  }, []);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="bg-white dark:bg-gray-800 rounded-xl p-6 max-w-3xl w-full max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-purple-100 dark:bg-purple-900/40 rounded-lg">
              <GitMerge className="w-6 h-6 text-purple-600 dark:text-purple-300" />
            </div>
            <div>
              <h2 className="text-xl font-bold">Mesclar Tickets</h2>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Selecione tickets elegíveis (ativos e do mesmo cliente) para mesclar neste ticket
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Warning */}
        <div className="bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800 rounded-lg p-4 mb-6">
          <div className="flex gap-3">
            <AlertTriangle className="w-5 h-5 text-orange-600 dark:text-orange-400 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-orange-900 dark:text-orange-200 mb-1">
                Atenção! Ação Irreversível
              </h3>
              <p className="text-sm text-orange-700 dark:text-orange-300">
                Os tickets selecionados serão fechados, os seus cronómetros ativos serão parados e todo o conteúdo
                (comentários, anexos, tags, tempo rastreado) será movido para este ticket.
              </p>
            </div>
          </div>
        </div>

        {/* Search */}
        <div className="mb-6">
          <label className="block text-sm font-medium mb-2">Buscar Tickets</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSearch();
                }
              }}
              placeholder="Pesquisar por número ou assunto..."
              className="flex-1 px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            />
            <button
              type="button"
              onClick={handleSearch}
              disabled={searching || !searchQuery.trim()}
              className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg disabled:opacity-50 flex items-center gap-2"
            >
              <Search className="w-4 h-4" />
              Buscar
            </button>
          </div>
        </div>

        {/* Duplicates Section */}
        {duplicates.length > 0 && (
          <div className="mb-4">
            <h3 className="font-semibold mb-1 flex items-center gap-2 text-sm">
              <AlertTriangle className="w-4 h-4 text-yellow-600" />
              Possíveis Duplicatas ({duplicates.length})
            </h3>
            <p className="text-xs text-gray-600 dark:text-gray-400">
              Tickets similares do mesmo cliente criados em período próximo
            </p>
          </div>
        )}

        {/* Tickets List */}
        <div className="space-y-2 mb-6">
          {loading ? (
            <p className="text-center py-8 text-gray-500">A carregar...</p>
          ) : allTickets.length === 0 ? (
            <p className="text-center py-8 text-gray-500 dark:text-gray-400">
              {searchQuery ? 'Nenhum ticket elegível encontrado' : 'Pesquise tickets ativos para mesclar'}
            </p>
          ) : (
            allTickets.map((ticket) => {
              const statusMeta = getTicketStatusMeta(ticket.status);
              return (
                <label
                  key={ticket.id}
                  className="flex items-start gap-3 p-4 bg-gray-50 dark:bg-gray-700/50 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg cursor-pointer transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={selectedTickets.includes(ticket.id)}
                    onChange={() => toggleTicket(ticket.id)}
                    className="mt-1 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="text-sm font-medium text-primary-600 dark:text-primary-400">
                        {ticket.ticketNumber}
                      </span>
                      <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${statusMeta.badgeClass}`}>
                        {statusMeta.label}
                      </span>
                    </div>
                    <p className="text-sm text-gray-800 dark:text-gray-200 mb-1">
                      {ticket.subject}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {ticket.requester?.name || 'Solicitante'} • {new Date(ticket.createdAt).toLocaleDateString('pt-PT')}
                    </p>
                  </div>
                </label>
              );
            })
          )}
        </div>

        {/* Selected Count */}
        {selectedTickets.length > 0 && (
          <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg p-3 mb-6">
            <div className="flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-green-600 dark:text-green-400" />
              <span className="text-sm font-medium text-green-900 dark:text-green-200">
                {selectedTickets.length} ticket(s) selecionado(s) para mesclar
              </span>
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleMerge}
            disabled={merging || selectedTickets.length === 0}
            className="flex-1 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {merging ? (
              <>A mesclar...</>
            ) : (
              <>
                <GitMerge className="w-4 h-4" />
                Mesclar {selectedTickets.length > 0 && `(${selectedTickets.length})`}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default MergeTicketsModal;
