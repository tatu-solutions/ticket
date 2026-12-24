import { useState, useEffect } from 'react';
import { Flag, AlertTriangle } from 'lucide-react';
import api from '../services/api';
import toast from 'react-hot-toast';
import { getTicketPriorityMeta } from '../utils/ticketDisplay';

const InternalPriorityManager = ({ ticketId, clientPriority, internalPriority, catalogItemPriority, onUpdate }) => {
  const [priority, setPriority] = useState(internalPriority || '');
  const [priorities, setPriorities] = useState([]);
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [showReason, setShowReason] = useState(false);

  useEffect(() => {
    setPriority(internalPriority || '');
  }, [internalPriority]);

  useEffect(() => {
    loadPriorities();
  }, []);

  const loadPriorities = async () => {
    try {
      const { data } = await api.get('/priorities');
      setPriorities(data.priorities || []);
    } catch (error) {
      console.error('Erro ao carregar prioridades:', error);
    }
  };

  const handleUpdate = async () => {
    if (priority === (internalPriority || '') && !reason.trim()) {
      toast.error('Nenhuma alteração detectada');
      return;
    }

    if (priority !== (internalPriority || '') && !reason.trim()) {
      toast.error('Por favor, informe o motivo da alteração');
      setShowReason(true);
      return;
    }

    setLoading(true);
    try {
      await api.patch(`/tickets/${ticketId}/internal-priority`, {
        internalPriority: priority,
        reason: reason.trim()
      });

      toast.success('Prioridade interna atualizada');
      onUpdate?.();
      setReason('');
      setShowReason(false);
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao atualizar prioridade');
    } finally {
      setLoading(false);
    }
  };

  const clientMeta = getTicketPriorityMeta(clientPriority, priorities);
  const catalogMeta = catalogItemPriority ? getTicketPriorityMeta(catalogItemPriority, priorities) : null;
  const internalMeta = internalPriority ? getTicketPriorityMeta(internalPriority, priorities) : null;
  const isDirty = priority !== (internalPriority || '') || Boolean(reason.trim());

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Flag className="w-4 h-4 text-primary-600" />
          <h3 className="font-semibold text-sm sm:text-base text-gray-900 dark:text-white">Prioridade</h3>
        </div>
        <span className={`px-2 py-0.5 text-xs font-semibold rounded-full ${internalMeta ? internalMeta.badgeClass : clientMeta.badgeClass}`}>
          {internalMeta ? `${internalMeta.label} (Interna)` : clientMeta.label}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="p-2 rounded-lg bg-gray-50 dark:bg-gray-900/40 border border-gray-200 dark:border-gray-700">
          <span className="text-gray-500 dark:text-gray-400 block">Cliente</span>
          <span className="font-medium text-gray-900 dark:text-gray-100">{clientMeta.label}</span>
        </div>
        {catalogMeta ? (
          <div className="p-2 rounded-lg bg-gray-50 dark:bg-gray-900/40 border border-gray-200 dark:border-gray-700">
            <span className="text-gray-500 dark:text-gray-400 block">Serviço</span>
            <span className="font-medium text-gray-900 dark:text-gray-100">{catalogMeta.label}</span>
          </div>
        ) : (
          <div className="p-2 rounded-lg bg-gray-50 dark:bg-gray-900/40 border border-gray-200 dark:border-gray-700">
            <span className="text-gray-500 dark:text-gray-400 block">Interna</span>
            <span className="font-medium text-gray-900 dark:text-gray-100">
              {internalMeta ? internalMeta.label : 'Padrão'}
            </span>
          </div>
        )}
      </div>

      {/* Internal Priority selector */}
      <div className="space-y-2">
        <label className="block text-xs font-medium text-gray-600 dark:text-gray-400">
          Ajustar Prioridade Interna
        </label>
        <select
          value={priority}
          onChange={(e) => {
            setPriority(e.target.value);
            if (e.target.value !== (internalPriority || '')) {
              setShowReason(true);
            }
          }}
          className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
        >
          <option value="">Usar prioridade do cliente</option>
          {priorities.map((p) => (
            <option key={p.id} value={p.name}>
              {p.name}
            </option>
          ))}
        </select>

        {priority && priority !== clientPriority && (
          <div className="p-2 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg flex items-start gap-2 text-xs text-yellow-800 dark:text-yellow-300">
            <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
            <span>Divergente da prioridade do cliente — indique o motivo abaixo.</span>
          </div>
        )}

        {showReason && (
          <div>
            <label className="block text-xs font-medium mb-1 text-gray-700 dark:text-gray-300">
              Motivo da Alteração {priority !== (internalPriority || '') && <span className="text-red-500">*</span>}
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              required={priority !== (internalPriority || '')}
              placeholder="Explique o motivo do ajuste interno..."
              className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            />
          </div>
        )}

        {isDirty && (
          <button
            type="button"
            onClick={handleUpdate}
            disabled={loading}
            className="w-full px-3 py-2 text-sm bg-primary-600 hover:bg-primary-700 text-white rounded-lg disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-colors"
          >
            <Flag className="w-4 h-4" />
            {loading ? 'A atualizar...' : 'Atualizar Prioridade'}
          </button>
        )}
      </div>
    </div>
  );
};

export default InternalPriorityManager;
