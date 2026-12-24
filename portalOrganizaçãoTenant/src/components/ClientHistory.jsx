import { useState, useEffect } from 'react';
import { Clock, ChevronRight, AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { format } from 'date-fns';
import { pt } from 'date-fns/locale';
import { getTicketPriorityMeta, getTicketStatusMeta } from '../utils/ticketDisplay';

const ClientHistory = ({ userId, currentTicketId }) => {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    if (userId) {
      loadHistory();
    } else {
      setLoading(false);
    }
  }, [userId, currentTicketId]);

  const loadHistory = async () => {
    try {
      const { data } = await api.get(`/users/${userId}/tickets/history`, {
        params: {
          limit: 5,
          excludeTicketId: currentTicketId
        }
      });
      setTickets(data.tickets || []);
    } catch (error) {
      console.error('Erro ao carregar histórico do solicitante:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
        <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
          <Clock className="w-4 h-4 text-primary-600" />
          Outros Tickets do Solicitante
        </h3>
        <p className="text-xs text-gray-500 text-center py-3">A carregar...</p>
      </div>
    );
  }

  if (tickets.length === 0) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
        <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
          <Clock className="w-4 h-4 text-primary-600" />
          Outros Tickets do Solicitante
        </h3>
        <p className="text-xs text-gray-500 dark:text-gray-400 text-center py-3">
          Sem tickets anteriores deste solicitante
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
      <h3 className="font-semibold text-sm mb-3 flex items-center gap-2 text-gray-900 dark:text-white">
        <Clock className="w-4 h-4 text-primary-600" />
        Outros Tickets do Solicitante ({tickets.length})
      </h3>

      <div className="space-y-2">
        {tickets.map((ticket) => {
          const statusMeta = getTicketStatusMeta(ticket.status);
          const priorityMeta = getTicketPriorityMeta(ticket.priority);
          const catName = ticket.catalogCategory?.name || ticket.category?.name;
          return (
            <button
              key={ticket.id}
              type="button"
              onClick={() => navigate(`/tickets/${ticket.id}`)}
              className="w-full text-left p-3 bg-gray-50 dark:bg-gray-700/50 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors group"
            >
              <div className="flex items-start justify-between gap-2 mb-1">
                <span className="text-xs font-semibold text-primary-600 dark:text-primary-400">
                  {ticket.ticketNumber}
                </span>
                <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-primary-600 transition-colors" />
              </div>

              <p className="text-xs sm:text-sm text-gray-700 dark:text-gray-300 mb-2 line-clamp-2">
                {ticket.subject}
              </p>

              <div className="flex items-center gap-2 text-xs">
                <span className={`px-2 py-0.5 rounded-full font-medium ${statusMeta.badgeClass}`}>
                  {statusMeta.label}
                </span>

                <AlertCircle className={`w-3 h-3 ${priorityMeta.textClass}`} />

                <span className="text-gray-500 dark:text-gray-400">
                  {format(new Date(ticket.createdAt), 'dd/MM/yy', { locale: pt })}
                </span>
              </div>

              {catName && (
                <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">
                  {catName}
                </p>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default ClientHistory;
