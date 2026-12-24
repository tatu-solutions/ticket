import { Clock, PauseCircle, CheckCircle, XCircle, AlertTriangle } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { pt } from 'date-fns/locale';
import { computeTicketSlaSnapshot, formatDurationMinutes } from '../utils/ticketDisplay';

const SLAIndicator = ({ ticket, sla }) => {
  if (!sla || !ticket) return null;

  const snapshot = computeTicketSlaSnapshot(ticket, sla);
  if (!snapshot) return null;

  const { isPaused, pauseReason, totalPausedMinutes, response, resolution } = snapshot;

  const getProgressColor = (metric) => {
    if (metric.completed) return metric.breached ? 'bg-amber-500' : 'bg-green-500';
    if (isPaused) return 'bg-purple-400';
    if (metric.breached) return 'bg-red-500';
    if (metric.progress >= 75) return 'bg-orange-500';
    if (metric.progress >= 50) return 'bg-yellow-500';
    return 'bg-blue-500';
  };

  const getStatusIcon = (metric) => {
    if (metric.completed) return <CheckCircle className="w-4 h-4 text-green-600 dark:text-green-400" />;
    if (isPaused) return <PauseCircle className="w-4 h-4 text-purple-600 dark:text-purple-400" />;
    if (metric.breached) return <XCircle className="w-4 h-4 text-red-600 dark:text-red-400" />;
    if (metric.progress >= 75) return <AlertTriangle className="w-4 h-4 text-orange-500 dark:text-orange-400" />;
    return <Clock className="w-4 h-4 text-gray-500 dark:text-gray-400" />;
  };

  const formatMetricStatus = (metric, completedLabel) => {
    if (metric.completed) {
      return metric.breached
        ? `${completedLabel} (+${formatDurationMinutes(metric.remainingMinutes)})`
        : `✓ ${completedLabel}`;
    }
    if (metric.targetMinutes <= 0) return 'Sem meta';
    if (metric.breached) return `Atrasado ${formatDurationMinutes(metric.remainingMinutes)}`;
    return `${formatDurationMinutes(metric.remainingMinutes)} restantes`;
  };

  const getMetricTextColor = (metric) => {
    if (metric.completed) {
      return metric.breached
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-green-600 dark:text-green-400';
    }
    if (isPaused) return 'text-purple-600 dark:text-purple-400';
    if (metric.breached) return 'text-red-600 dark:text-red-400 font-semibold';
    if (metric.progress >= 75) return 'text-orange-600 dark:text-orange-400 font-medium';
    return 'text-gray-600 dark:text-gray-400';
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <Clock className="w-5 h-5 text-primary-600 shrink-0" />
          <h3 className="font-semibold text-sm sm:text-base text-gray-900 dark:text-white truncate">
            SLA — {sla.name}
          </h3>
        </div>
        {isPaused && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300 shrink-0">
            <PauseCircle className="w-3.5 h-3.5" />
            Pausado
          </span>
        )}
      </div>

      {isPaused && (
        <div className="mb-3 px-3 py-2 rounded-lg bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 text-xs text-purple-800 dark:text-purple-200">
          Relógio SLA em pausa ({pauseReason}). O tempo de espera é descontado automaticamente ao retomar.
        </div>
      )}

      <div className="space-y-4">
        {/* SLA de Resposta */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-1.5">
              {getStatusIcon(response)}
              <span className="text-sm font-medium text-gray-800 dark:text-gray-200">
                1ª Resposta
              </span>
            </div>
            <span className={`text-xs ${getMetricTextColor(response)}`}>
              {formatMetricStatus(response, 'Respondido')}
            </span>
          </div>

          <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${getProgressColor(response)}`}
              style={{ width: `${response.progress}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-gray-500 dark:text-gray-400 mt-1">
            <span>Meta: {formatDurationMinutes(response.targetMinutes)}</span>
            {response.completed && response.completedAt && (
              <span>
                {formatDistanceToNow(response.completedAt, { locale: pt, addSuffix: true })}
              </span>
            )}
          </div>
        </div>

        {/* SLA de Resolução */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-1.5">
              {getStatusIcon(resolution)}
              <span className="text-sm font-medium text-gray-800 dark:text-gray-200">
                Resolução
              </span>
            </div>
            <span className={`text-xs ${getMetricTextColor(resolution)}`}>
              {formatMetricStatus(resolution, 'Resolvido')}
            </span>
          </div>

          <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${getProgressColor(resolution)}`}
              style={{ width: `${resolution.progress}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-gray-500 dark:text-gray-400 mt-1">
            <span>Meta: {formatDurationMinutes(resolution.targetMinutes)}</span>
            {resolution.completed && resolution.completedAt ? (
              <span>
                {formatDistanceToNow(resolution.completedAt, { locale: pt, addSuffix: true })}
              </span>
            ) : totalPausedMinutes > 0 ? (
              <span>Pausado: {formatDurationMinutes(totalPausedMinutes)}</span>
            ) : null}
          </div>
        </div>

        {/* Legenda */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-gray-500 dark:text-gray-400 pt-2 border-t border-gray-200 dark:border-gray-700">
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-blue-500" />
            <span>Normal</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-orange-500" />
            <span>≥75%</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-purple-400" />
            <span>Pausado</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-red-500" />
            <span>Atrasado</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SLAIndicator;
