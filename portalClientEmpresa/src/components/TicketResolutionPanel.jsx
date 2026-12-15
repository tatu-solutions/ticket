import { useState, useEffect } from 'react';
import { CheckCircle2, RotateCcw, Star } from 'lucide-react';
import toast from 'react-hot-toast';
import Swal from 'sweetalert2';
import api from '../services/api';

const TicketResolutionPanel = ({ ticket, onUpdated }) => {
  const existingCsat = ticket?.metadata?.csat || null;
  const [rating, setRating] = useState(existingCsat?.rating || 0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState(existingCsat?.comment || '');
  const [savingCsat, setSavingCsat] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Sincronizar estado local ao mudar de ticket ou após atualização
  useEffect(() => {
    const csat = ticket?.metadata?.csat || null;
    setRating(csat?.rating || 0);
    setComment(csat?.comment || '');
    setHoverRating(0);
  }, [ticket?.id, ticket?.metadata?.csat?.rating, ticket?.metadata?.csat?.comment]);

  const isRejectedOrCancelled =
    ticket?.approvalStatus === 'rejected' ||
    ticket?.approvalStatus === 'cancelled' ||
    Boolean(ticket?.metadata?.cancelledByClient);

  if (!ticket || !['resolvido', 'fechado'].includes(ticket.status) || isRejectedOrCancelled) {
    return null;
  }

  const handleConfirmResolution = async () => {
    try {
      setUpdatingStatus(true);
      await api.post(`/tickets/${ticket.id}/client-action`, { action: 'confirm_resolution' });
      toast.success('Resolução confirmada! Ticket encerrado.');
      if (onUpdated) await onUpdated();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Não foi possível confirmar a resolução.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleReopenTicket = async () => {
    const isDark = document.documentElement.classList.contains('dark');
    const result = await Swal.fire({
      title: 'Reabrir Ticket?',
      text: 'Indique brevemente o motivo da reabertura (opcional):',
      input: 'textarea',
      inputPlaceholder: 'Ex: O problema voltou a ocorrer após a intervenção...',
      showCancelButton: true,
      confirmButtonText: 'Sim, reabrir',
      cancelButtonText: 'Cancelar',
      reverseButtons: true,
      confirmButtonColor: '#0284c7',
      cancelButtonColor: '#6b7280',
      background: isDark ? '#1f2937' : '#ffffff',
      color: isDark ? '#f3f4f6' : '#111827',
    });

    if (!result.isConfirmed) return;

    try {
      setUpdatingStatus(true);
      await api.post(`/tickets/${ticket.id}/client-action`, {
        action: 'reopen',
        reason: typeof result.value === 'string' ? result.value.trim() : ''
      });
      toast.success('Ticket reaberto com sucesso.');
      if (onUpdated) await onUpdated();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Não foi possível reabrir o ticket.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleSubmitCsat = async (e) => {
    e.preventDefault();
    if (!rating) {
      toast.error('Selecione de 1 a 5 estrelas para avaliar.');
      return;
    }
    try {
      setSavingCsat(true);
      await api.post(`/tickets/${ticket.id}/csat`, { rating, comment });
      toast.success('Avaliação enviada! Obrigado pelo seu feedback.');
      if (onUpdated) await onUpdated();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao enviar avaliação.');
    } finally {
      setSavingCsat(false);
    }
  };

  return (
    <div className="bg-gradient-to-br from-emerald-50 to-sky-50 dark:from-emerald-950/30 dark:to-sky-950/30 rounded-xl p-6 border border-emerald-200 dark:border-emerald-800 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
            {ticket.status === 'resolvido'
              ? 'Este ticket foi marcado como resolvido'
              : 'Ticket encerrado'}
          </h2>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            {ticket.status === 'resolvido'
              ? 'Pode confirmar o fecho definitivo, reabrir caso o problema persista ou avaliar o atendimento.'
              : 'Avalie a qualidade do atendimento recebido ou reabra o ticket se precisar de seguimento.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {ticket.status === 'resolvido' && (
            <button
              type="button"
              disabled={updatingStatus}
              onClick={handleConfirmResolution}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium transition-colors disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              Confirmar Resolução
            </button>
          )}
          <button
            type="button"
            disabled={updatingStatus}
            onClick={handleReopenTicket}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 text-sm font-medium transition-colors disabled:opacity-50"
          >
            <RotateCcw className="w-4 h-4" />
            Reabrir Ticket
          </button>
        </div>
      </div>

      {/* Avaliação CSAT */}
      <form onSubmit={handleSubmitCsat} className="pt-4 border-t border-emerald-200/70 dark:border-emerald-800/70 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-medium text-gray-800 dark:text-gray-200">
            {existingCsat?.rating
              ? `A sua avaliação registada (${existingCsat.rating}/5★)`
              : 'Como avalia este atendimento?'}
          </span>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((star) => {
              const active = (hoverRating || rating) >= star;
              return (
                <button
                  key={star}
                  type="button"
                  onMouseEnter={() => setHoverRating(star)}
                  onMouseLeave={() => setHoverRating(0)}
                  onClick={() => setRating(star)}
                  className="p-1 focus:outline-none transition-transform hover:scale-110"
                  title={`${star} estrela${star > 1 ? 's' : ''}`}
                >
                  <Star
                    className={`w-6 h-6 ${
                      active
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-gray-300 dark:text-gray-600'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Deixe um comentário opcional sobre o atendimento..."
            maxLength={1000}
            className="flex-1 px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
          />
          <button
            type="submit"
            disabled={savingCsat || !rating}
            className="px-4 py-2 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-sm font-medium transition-colors disabled:opacity-50"
          >
            {savingCsat ? 'A guardar...' : existingCsat?.rating ? 'Atualizar Avaliação' : 'Enviar Avaliação'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default TicketResolutionPanel;
