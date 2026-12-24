/**
 * Utilitários partilhados de visualização de Tickets, SLA, customFields,
 * aprovações cliente e cores de categorias no Portal do Cliente.
 */

export const TICKET_STATUS_CONFIG = {
  novo: {
    label: 'Novo',
    color: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
    iconColor: 'text-blue-600 dark:text-blue-400',
  },
  aguardando_aprovacao: {
    label: 'Aguardando Aprovação',
    color: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
    iconColor: 'text-amber-600 dark:text-amber-400',
  },
  em_progresso: {
    label: 'Em Progresso',
    color: 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300',
    iconColor: 'text-purple-600 dark:text-purple-400',
  },
  aguardando_cliente: {
    label: 'Aguardando Você',
    color: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300',
    iconColor: 'text-orange-600 dark:text-orange-400',
  },
  resolvido: {
    label: 'Resolvido',
    color: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300',
    iconColor: 'text-emerald-600 dark:text-emerald-400',
  },
  fechado: {
    label: 'Fechado',
    color: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300',
    iconColor: 'text-gray-600 dark:text-gray-400',
  },
  rejeitado: {
    label: 'Rejeitado',
    color: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
    iconColor: 'text-red-600 dark:text-red-400',
  },
  cancelado: {
    label: 'Cancelado',
    color: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300',
    iconColor: 'text-slate-600 dark:text-slate-400',
  },
  pending: {
    label: 'Processando',
    color: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
    iconColor: 'text-gray-500 dark:text-gray-400',
  },
}

export const getEffectiveStatusKey = (item) => {
  if (item?.metadata?.cancelledByClient || item?.approvalStatus === 'cancelled') {
    return 'cancelado'
  }
  if (item?.approvalStatus === 'rejected') {
    return 'rejeitado'
  }
  return item?.status || 'novo'
}

export const formatSlaDuration = (minutes) => {
  const mins = Math.max(0, Math.round(Number(minutes) || 0))
  if (mins === 0) return '0min'
  const days = Math.floor(mins / 1440)
  const remAfterDays = mins % 1440
  const hours = Math.floor(remAfterDays / 60)
  const remMins = remAfterDays % 60
  const parts = []
  if (days > 0) parts.push(`${days}d`)
  if (hours > 0) parts.push(`${hours}h`)
  if (remMins > 0 && days === 0) parts.push(`${remMins}m`)
  return parts.join(' ') || '0min'
}

export const formatCustomFieldValue = (val) => {
  if (val === null || val === undefined || val === '') return '—'
  if (typeof val === 'boolean') return val ? 'Sim' : 'Não'
  if (Array.isArray(val)) {
    const cleaned = val
      .map((entry) => {
        if (entry === null || entry === undefined) return ''
        if (typeof entry === 'object') return entry.label || entry.name || entry.value || JSON.stringify(entry)
        return String(entry)
      })
      .filter(Boolean)
    return cleaned.length > 0 ? cleaned.join(', ') : '—'
  }
  if (typeof val === 'object') {
    if ('label' in val && val.label) return String(val.label)
    if ('name' in val && val.name) return String(val.name)
    if ('value' in val) return formatCustomFieldValue(val.value)
    try {
      return JSON.stringify(val)
    } catch {
      return String(val)
    }
  }
  return String(val)
}

const humanizeFieldKey = (key = '') =>
  String(key)
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim()
    .replace(/^./, (c) => c.toUpperCase())

/**
 * Extrai de forma segura todos os campos de formulário do ticket
 * (suporta objeto estruturado { label, value }, primitivos, arrays, booleans e fallback para formData).
 */
export const extractTicketCustomFields = (ticket) => {
  if (!ticket) return []
  const raw =
    (ticket.customFields && typeof ticket.customFields === 'object' && Object.keys(ticket.customFields).length > 0
      ? ticket.customFields
      : null) ||
    (ticket.formData && typeof ticket.formData === 'object' && Object.keys(ticket.formData).length > 0
      ? ticket.formData
      : null) ||
    (ticket.metadata?.formData && typeof ticket.metadata.formData === 'object' ? ticket.metadata.formData : null)

  if (!raw) return []

  const entries = Array.isArray(raw)
    ? raw.map((item, idx) => [item?.name || `campo_${idx}`, item])
    : Object.entries(raw)

  const normalized = []
  for (const [key, entry] of entries) {
    if (entry === undefined || entry === null) continue
    if (typeof entry === 'object' && !Array.isArray(entry) && ('value' in entry || 'label' in entry)) {
      const label = entry.label ? String(entry.label) : humanizeFieldKey(key)
      const formatted = formatCustomFieldValue(entry.value)
      normalized.push({ key, label, value: formatted })
    } else {
      normalized.push({
        key,
        label: humanizeFieldKey(key),
        value: formatCustomFieldValue(entry),
      })
    }
  }

  return normalized
}

const PAUSED_STATUSES = new Set(['aguardando_aprovacao', 'aguardando_cliente'])
const CLOSED_STATUSES = new Set(['resolvido', 'fechado'])

/**
 * Calcula snapshot de SLA consciente de pausas reais (aguardando_aprovacao / aguardando_cliente).
 */
export const computeClientSlaSnapshot = (ticket, sla, now = new Date()) => {
  if (!ticket || !sla) return null
  const createdMs = ticket.createdAt ? new Date(ticket.createdAt).getTime() : NaN
  if (!Number.isFinite(createdMs)) return null

  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime()
  const isFinal =
    CLOSED_STATUSES.has(ticket.status) ||
    ticket.approvalStatus === 'rejected' ||
    ticket.approvalStatus === 'cancelled' ||
    Boolean(ticket.metadata?.cancelledByClient)

  const endMs = isFinal && (ticket.resolvedAt || ticket.closedAt)
    ? new Date(ticket.resolvedAt || ticket.closedAt).getTime()
    : nowMs

  const slaState = ticket.metadata?.slaState || {}
  const accumulatedPaused = Math.max(0, Number(slaState.totalPausedMinutes) || 0)
  const isPaused = !isFinal && (Boolean(slaState.isPaused) || PAUSED_STATUSES.has(ticket.status))
  let activePauseMins = 0
  if (isPaused && slaState.pausedAt) {
    const pausedMs = new Date(slaState.pausedAt).getTime()
    if (Number.isFinite(pausedMs) && endMs > pausedMs) {
      activePauseMins = Math.floor((endMs - pausedMs) / 60000)
    }
  }

  const totalClockMins = Math.max(0, Math.floor((endMs - createdMs) / 60000))
  const totalPausedMinutes = accumulatedPaused + activePauseMins
  const effectiveElapsedMinutes = Math.max(0, totalClockMins - totalPausedMinutes)

  const responseTarget = Number(sla.responseTimeMinutes) || 0
  const resolutionTarget = Number(sla.resolutionTimeMinutes) || 0

  const responseCompleted = Boolean(ticket.firstResponseAt) || isFinal
  const responseElapsed = ticket.firstResponseAt
    ? Math.max(0, Math.floor((new Date(ticket.firstResponseAt).getTime() - createdMs) / 60000) - totalPausedMinutes)
    : effectiveElapsedMinutes
  const responseRemaining = Math.max(0, responseTarget - responseElapsed)
  const responseBreached = responseTarget > 0 && responseElapsed > responseTarget

  const resolutionRemaining = Math.max(0, resolutionTarget - effectiveElapsedMinutes)
  const resolutionBreached = resolutionTarget > 0 && effectiveElapsedMinutes > resolutionTarget
  const resolutionPct = resolutionTarget > 0 ? Math.min(100, Math.round((effectiveElapsedMinutes / resolutionTarget) * 100)) : 0

  let tone = 'ok'
  if (isFinal) {
    tone = resolutionBreached ? 'breached' : 'completed'
  } else if (isPaused) {
    tone = 'paused'
  } else if (resolutionBreached || (!responseCompleted && responseBreached)) {
    tone = 'breached'
  } else if (resolutionPct >= 80) {
    tone = 'warning'
  }

  return {
    slaName: sla.name || 'SLA',
    isPaused,
    isFinal,
    totalPausedMinutes,
    tone,
    response: {
      targetMinutes: responseTarget,
      elapsedMinutes: responseElapsed,
      remainingMinutes: responseRemaining,
      completed: responseCompleted,
      breached: responseBreached,
    },
    resolution: {
      targetMinutes: resolutionTarget,
      elapsedMinutes: effectiveElapsedMinutes,
      remainingMinutes: resolutionRemaining,
      completed: isFinal,
      breached: resolutionBreached,
      percent: resolutionPct,
    },
  }
}

/**
 * Verifica se o utilizador autenticado no Portal Cliente pode aprovar/rejeitar este ticket
 * (client-admin OU permissão explícita canApprove/canApproveRequests na mesma empresa cliente).
 */
export const canClientUserApprove = (user, ticket) => {
  if (!user || !ticket) return false
  if (!ticket.requiresApproval) return false
  const isCancelled = Boolean(ticket.metadata?.cancelledByClient) || ticket.approvalStatus === 'cancelled'
  const isRejected = ticket.approvalStatus === 'rejected'
  const isApproved = ticket.approvalStatus === 'approved'
  if (isCancelled || isRejected || isApproved) return false
  if (ticket.status !== 'aguardando_aprovacao' && ticket.approvalStatus !== 'pending') return false

  // Segregação estrita por empresa cliente (clientId)
  if (!user.clientId || (ticket.clientId && ticket.clientId !== user.clientId)) {
    return false
  }

  if (user.role === 'client-admin') return true
  if (user.settings?.canApprove === true || user.canApprove === true) return true
  if (user.permissions && typeof user.permissions === 'object' && !Array.isArray(user.permissions)) {
    if (user.permissions.canApproveRequests === true) return true
  }
  return false
}

const NAMED_CATEGORY_GRADIENTS = {
  blue: 'from-blue-500 to-blue-600',
  lightblue: 'from-blue-400 to-blue-500',
  darkblue: 'from-blue-600 to-blue-700',
  cyan: 'from-cyan-500 to-cyan-600',
  sky: 'from-sky-500 to-sky-600',
  green: 'from-green-500 to-green-600',
  purple: 'from-purple-500 to-purple-600',
  orange: 'from-orange-500 to-orange-600',
  red: 'from-red-500 to-red-600',
  indigo: 'from-indigo-500 to-indigo-600',
  pink: 'from-pink-500 to-pink-600',
  teal: 'from-teal-500 to-teal-600',
}

const darkenHex = (hex, factor = 0.78) => {
  const clean = hex.replace('#', '')
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean
  const num = parseInt(full, 16)
  if (Number.isNaN(num)) return hex
  const r = Math.max(0, Math.min(255, Math.round(((num >> 16) & 255) * factor)))
  const g = Math.max(0, Math.min(255, Math.round(((num >> 8) & 255) * factor)))
  const b = Math.max(0, Math.min(255, Math.round((num & 255) * factor)))
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`
}

/**
 * Devolve classe Tailwind OU inline style com gradiente real quando `color` é hexadecimal (#RRGGBB).
 */
export const getCategoryGradientProps = (color) => {
  const raw = String(color || '').trim()
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw)) {
    const darker = darkenHex(raw, 0.75)
    return {
      className: '',
      style: {
        background: `linear-gradient(135deg, ${raw} 0%, ${darker} 100%)`,
      },
      accentHex: raw,
    }
  }
  return {
    className: `bg-gradient-to-br ${NAMED_CATEGORY_GRADIENTS[raw.toLowerCase()] || 'from-blue-500 to-blue-600'}`,
    style: {},
    accentHex: null,
  }
}
