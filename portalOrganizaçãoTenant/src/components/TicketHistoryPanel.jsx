import { useState, useEffect } from 'react';
import { History, User as UserIcon, Clock, ChevronDown, ChevronUp } from 'lucide-react';
import api from '../services/api';
import { formatDistanceToNow } from 'date-fns';
import { pt } from 'date-fns/locale';

const ACTION_COLORS = {
  created: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300',
  updated: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  status_changed: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300',
  assigned: 'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300',
  transferred: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300',
  priority_updated: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300',
  resolution_updated: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-300',
  approved: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  rejected: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  cancelled: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  merged: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
  commented: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
  reopened: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
};

const ACTION_LABELS = {
  created: 'Criado',
  updated: 'Atualizado',
  status_changed: 'Estado',
  assigned: 'Atribuído',
  transferred: 'Transferido',
  priority_updated: 'Prioridade',
  resolution_updated: 'Subestado',
  approved: 'Aprovado',
  rejected: 'Rejeitado',
  cancelled: 'Cancelado',
  merged: 'Mesclado',
  commented: 'Comentário',
  reopened: 'Reaberto'
};

const TicketHistoryPanel = ({ ticketId, refreshKey = 0, embedded = false }) => {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    loadHistory();
  }, [ticketId, refreshKey]);

  const loadHistory = async () => {
    try {
      const { data } = await api.get(`/tickets/${ticketId}/history`);
      setHistory(data.history || []);
    } catch (error) {
      console.error('Erro ao carregar auditoria de alterações:', error);
    } finally {
      setLoading(false);
    }
  };

  const getActionColor = (action) =>
    ACTION_COLORS[action] || 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300';

  const getActionLabel = (action) => ACTION_LABELS[action] || action;

  const wrapperClass = embedded
    ? ''
    : 'bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4';

  if (loading) {
    return (
      <div className={wrapperClass}>
        <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
          <History className="w-4 h-4 text-primary-600" />
          Auditoria de Alterações
        </h3>
        <p className="text-xs text-gray-500 dark:text-gray-400">A carregar...</p>
      </div>
    );
  }

  const visibleHistory = expanded ? history : history.slice(0, 6);

  return (
    <div className={wrapperClass}>
      <div className="flex items-center justify-between mb-3 gap-2">
        <h3 className="font-semibold text-sm flex items-center gap-2 text-gray-900 dark:text-white">
          <History className="w-4 h-4 text-primary-600" />
          Auditoria de Alterações ({history.length})
        </h3>
        {history.length > 6 && (
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            className="text-xs text-primary-600 dark:text-primary-400 hover:underline flex items-center gap-1"
          >
            {expanded ? (
              <>
                Menos <ChevronUp className="w-3.5 h-3.5" />
              </>
            ) : (
              <>
                Ver todos <ChevronDown className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        )}
      </div>

      {history.length === 0 ? (
        <p className="text-xs text-gray-500 dark:text-gray-400 text-center py-4">
          Nenhuma alteração registada
        </p>
      ) : (
        <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
          {visibleHistory.map((entry) => (
            <div
              key={entry.id}
              className="flex gap-2.5 p-2.5 bg-gray-50 dark:bg-gray-700/40 rounded-lg border border-gray-200/70 dark:border-gray-700"
            >
              <div className="flex-shrink-0">
                {entry.user?.avatar ? (
                  <img
                    src={entry.user.avatar}
                    alt={entry.user.name}
                    className="w-7 h-7 rounded-full object-cover"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-primary-100 dark:bg-primary-900/60 flex items-center justify-center">
                    <UserIcon className="w-3.5 h-3.5 text-primary-600 dark:text-primary-300" />
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                  <span className="text-xs font-semibold text-gray-900 dark:text-gray-100 truncate">
                    {entry.user?.name || 'Sistema'}
                  </span>
                  <span className={`px-1.5 py-0.5 text-[11px] font-medium rounded-full ${getActionColor(entry.action)}`}>
                    {getActionLabel(entry.action)}
                  </span>
                </div>

                <p className="text-xs text-gray-700 dark:text-gray-300 mb-1 break-words">
                  {entry.description}
                </p>

                <div className="flex items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400">
                  <Clock className="w-3 h-3" />
                  {formatDistanceToNow(new Date(entry.createdAt), {
                    addSuffix: true,
                    locale: pt
                  })}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default TicketHistoryPanel;
