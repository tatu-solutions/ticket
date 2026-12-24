/**
 * Helper puro para gestão de pausas reais de SLA e normalização de prioridades.
 *
 * Estados que pausam a contagem ativa de SLA:
 * - aguardando_aprovacao (aguarda decisão formal antes de iniciar atendimento)
 * - aguardando_cliente   (aguarda informação/resposta do solicitante)
 */

export const SLA_PAUSED_STATUSES = ['aguardando_aprovacao', 'aguardando_cliente'];
export const SLA_TERMINAL_STATUSES = ['resolvido', 'fechado'];

const PRIORITY_ALIAS_MAP = {
  baixa: 'baixa',
  low: 'baixa',
  media: 'media',
  medium: 'media',
  normal: 'media',
  alta: 'alta',
  high: 'alta',
  urgente: 'urgente',
  urgent: 'urgente',
  critica: 'critica',
  critical: 'critica',
};

/**
 * Normaliza texto de prioridade removendo acentos e padronizando para minúsculas.
 */
export const normalizePriorityKey = (value) => {
  if (!value || typeof value !== 'string') return null;
  const cleaned = value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return PRIORITY_ALIAS_MAP[cleaned] || cleaned || null;
};

/**
 * Devolve variantes equivalentes de prioridade para queries em BD (compatibilidade com dados legados acentuados).
 */
export const getPriorityVariants = (value) => {
  const key = normalizePriorityKey(value);
  if (!key) return [];
  const map = {
    baixa: ['baixa', 'Baixa', 'BAIXA'],
    media: ['media', 'média', 'Media', 'Média', 'MEDIA', 'MÉDIA'],
    alta: ['alta', 'Alta', 'ALTA'],
    urgente: ['urgente', 'Urgente', 'URGENTE'],
    critica: ['critica', 'crítica', 'Critica', 'Crítica', 'CRITICA', 'CRÍTICA', 'urgente', 'Urgente'],
  };
  return map[key] || [value.trim(), key];
};

/**
 * Inicializa estado de SLA no metadata quando um ticket nasce já pausado (ex.: aguardando_aprovacao).
 */
export const initSlaStateForStatus = (status, now = new Date()) => {
  const isPaused = SLA_PAUSED_STATUSES.includes(status);
  return {
    isPaused,
    pausedAt: isPaused ? now.toISOString() : null,
    pauseReason: isPaused ? status : null,
    totalPausedMinutes: 0,
    pauseIntervals: [],
  };
};

/**
 * Atualiza metadata.slaState ao transitar entre estados (iniciando ou encerrando pausa de SLA).
 * Devolve um novo objeto metadata pronto para persistir no Ticket.
 */
export const applySlaPauseTransition = (currentMetadata, previousStatus, nextStatus, now = new Date()) => {
  const prevMeta = currentMetadata && typeof currentMetadata === 'object' ? currentMetadata : {};
  const prevState = prevMeta.slaState && typeof prevMeta.slaState === 'object' ? prevMeta.slaState : {};

  if (!nextStatus || previousStatus === nextStatus) {
    return prevMeta;
  }

  const wasPaused = SLA_PAUSED_STATUSES.includes(previousStatus) || Boolean(prevState.isPaused && prevState.pausedAt);
  const willPause = SLA_PAUSED_STATUSES.includes(nextStatus);
  const existingIntervals = Array.isArray(prevState.pauseIntervals) ? [...prevState.pauseIntervals] : [];
  let totalPausedMinutes = Number(prevState.totalPausedMinutes) || 0;

  // Fechar intervalo de pausa ativo se saiu de pausa (ou se trocou de motivo de pausa)
  if (wasPaused && prevState.pausedAt) {
    const startMs = new Date(prevState.pausedAt).getTime();
    const endMs = now.getTime();
    if (Number.isFinite(startMs) && endMs > startMs) {
      const deltaMinutes = Math.round(((endMs - startMs) / 60000) * 100) / 100;
      totalPausedMinutes = Math.round((totalPausedMinutes + deltaMinutes) * 100) / 100;
      existingIntervals.push({
        start: prevState.pausedAt,
        end: now.toISOString(),
        reason: prevState.pauseReason || previousStatus || 'paused',
        durationMinutes: deltaMinutes,
      });
    }
  }

  // Manter no máximo os últimos 50 intervalos de pausa para não inflar o JSONB
  const boundedIntervals = existingIntervals.slice(-50);

  const nextSlaState = {
    ...prevState,
    isPaused: willPause,
    pausedAt: willPause ? now.toISOString() : null,
    pauseReason: willPause ? nextStatus : null,
    totalPausedMinutes,
    pauseIntervals: boundedIntervals,
  };

  return {
    ...prevMeta,
    slaState: nextSlaState,
  };
};

/**
 * Calcula horas úteis efetivamente decorridas descontando todos os intervalos em pausa de SLA.
 */
export const computeEffectiveBusinessHours = (
  createdAt,
  now,
  slaState,
  calculateBusinessHoursFn,
  orgBusinessHours = null
) => {
  const start = new Date(createdAt);
  const end = new Date(now);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) {
    return 0;
  }

  const grossHours = Number(calculateBusinessHoursFn(start, end, orgBusinessHours)) || 0;
  if (!slaState || typeof slaState !== 'object') {
    return Math.max(0, grossHours);
  }

  let pausedBusinessHours = 0;
  const intervals = Array.isArray(slaState.pauseIntervals) ? slaState.pauseIntervals : [];

  if (intervals.length > 0) {
    for (const interval of intervals) {
      if (!interval?.start || !interval?.end) continue;
      const iStart = new Date(interval.start);
      const iEnd = new Date(interval.end);
      if (Number.isFinite(iStart.getTime()) && Number.isFinite(iEnd.getTime()) && iEnd > iStart) {
        const clampedStart = iStart < start ? start : iStart;
        const clampedEnd = iEnd > end ? end : iEnd;
        if (clampedEnd > clampedStart) {
          pausedBusinessHours += Number(calculateBusinessHoursFn(clampedStart, clampedEnd, orgBusinessHours)) || 0;
        }
      }
    }
  } else if (Number(slaState.totalPausedMinutes) > 0) {
    pausedBusinessHours += Number(slaState.totalPausedMinutes) / 60;
  }

  // Se ainda estiver pausado neste momento, descontar também a pausa aberta até `now`
  if (slaState.isPaused && slaState.pausedAt) {
    const pStart = new Date(slaState.pausedAt);
    if (Number.isFinite(pStart.getTime()) && end > pStart) {
      const clampedStart = pStart < start ? start : pStart;
      pausedBusinessHours += Number(calculateBusinessHoursFn(clampedStart, end, orgBusinessHours)) || 0;
    }
  }

  return Math.max(0, Math.round((grossHours - pausedBusinessHours) * 1000) / 1000);
};
