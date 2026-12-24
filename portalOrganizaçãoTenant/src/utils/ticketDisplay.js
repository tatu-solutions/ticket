/**
 * Helpers partilhados de visualização de Tickets, SLA com pausas reais
 * e extração segura de campos customizados (Portal Organização — Onda Q).
 */

export const SLA_PAUSED_STATUSES = ['aguardando_aprovacao', 'aguardando_cliente']
export const TERMINAL_TICKET_STATUSES = ['fechado', 'resolvido', 'cancelado', 'concluido']

export const TICKET_STATUS_META = {
  novo: {
    label: 'Novo',
    badgeClass: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
    dotClass: 'bg-blue-500'
  },
  aguardando_aprovacao: {
    label: 'Aguardando Aprovação',
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
    dotClass: 'bg-amber-500'
  },
  em_progresso: {
    label: 'Em Progresso',
    badgeClass: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300',
    dotClass: 'bg-yellow-500'
  },
  aguardando_cliente: {
    label: 'Aguardando Cliente',
    badgeClass: 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300',
    dotClass: 'bg-purple-500'
  },
  resolvido: {
    label: 'Resolvido',
    badgeClass: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
    dotClass: 'bg-green-500'
  },
  fechado: {
    label: 'Fechado',
    badgeClass: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300',
    dotClass: 'bg-gray-500'
  },
  cancelado: {
    label: 'Cancelado',
    badgeClass: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
    dotClass: 'bg-red-500'
  }
}

const LEGACY_STATUS_ALIASES = {
  aberto: 'novo',
  'em-progresso': 'em_progresso',
  concluido: 'fechado'
}

export const getTicketStatusMeta = (status) => {
  const key = LEGACY_STATUS_ALIASES[status] || status
  return TICKET_STATUS_META[key] || {
    label: status || 'Desconhecido',
    badgeClass: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300',
    dotClass: 'bg-gray-400'
  }
}

export const normalizePriorityKey = (value) => {
  if (!value) return ''
  return String(value)
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

export const TICKET_PRIORITY_META = {
  baixa: {
    label: 'Baixa',
    color: '#10B981',
    badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300',
    textClass: 'text-emerald-600 dark:text-emerald-400'
  },
  low: {
    label: 'Baixa',
    color: '#10B981',
    badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300',
    textClass: 'text-emerald-600 dark:text-emerald-400'
  },
  media: {
    label: 'Média',
    color: '#3B82F6',
    badgeClass: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
    textClass: 'text-blue-600 dark:text-blue-400'
  },
  medium: {
    label: 'Média',
    color: '#3B82F6',
    badgeClass: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
    textClass: 'text-blue-600 dark:text-blue-400'
  },
  alta: {
    label: 'Alta',
    color: '#F59E0B',
    badgeClass: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300',
    textClass: 'text-orange-600 dark:text-orange-400'
  },
  high: {
    label: 'Alta',
    color: '#F59E0B',
    badgeClass: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300',
    textClass: 'text-orange-600 dark:text-orange-400'
  },
  urgente: {
    label: 'Urgente',
    color: '#EF4444',
    badgeClass: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
    textClass: 'text-red-600 dark:text-red-400'
  },
  urgent: {
    label: 'Urgente',
    color: '#EF4444',
    badgeClass: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
    textClass: 'text-red-600 dark:text-red-400'
  },
  critica: {
    label: 'Crítica',
    color: '#DC2626',
    badgeClass: 'bg-red-100 text-red-900 dark:bg-red-900/40 dark:text-red-200',
    textClass: 'text-red-700 dark:text-red-400'
  },
  critical: {
    label: 'Crítica',
    color: '#DC2626',
    badgeClass: 'bg-red-100 text-red-900 dark:bg-red-900/40 dark:text-red-200',
    textClass: 'text-red-700 dark:text-red-400'
  }
}

export const getTicketPriorityMeta = (priority, dynamicPriorities = []) => {
  const normalized = normalizePriorityKey(priority)
  const dynamic = (dynamicPriorities || []).find((p) => normalizePriorityKey(p.name) === normalized)
  const fallback = TICKET_PRIORITY_META[normalized] || {
    label: priority || 'Não definida',
    color: '#6B7280',
    badgeClass: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300',
    textClass: 'text-gray-600 dark:text-gray-400'
  }

  return {
    ...fallback,
    label: dynamic?.name || fallback.label,
    color: dynamic?.color || fallback.color
  }
}

export const TICKET_SOURCE_LABELS = {
  portal: 'Portal Web',
  email: 'Email',
  telefone: 'Telefone',
  phone: 'Telefone',
  whatsapp: 'WhatsApp',
  chat: 'Chat',
  in_person: 'Presencial',
  api: 'API'
}

export const getTicketSourceLabel = (source) => {
  if (!source) return 'Portal Web'
  return TICKET_SOURCE_LABELS[String(source).toLowerCase()] || source
}

export const formatDurationMinutes = (minutes) => {
  const abs = Math.abs(Math.round(Number(minutes) || 0))
  if (abs < 60) return `${abs}m`
  const days = Math.floor(abs / 1440)
  const hours = Math.floor((abs % 1440) / 60)
  const mins = abs % 60
  if (days > 0) {
    return hours > 0 ? `${days}d ${hours}h` : `${days}d`
  }
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`
}

/**
 * Calcula o estado de SLA de um ticket respeitando pausas acumuladas e pausa ativa
 * em `ticket.metadata.slaState` (alinhado com `backend/src/utils/slaPauseHelper.js`).
 */
export const computeTicketSlaSnapshot = (ticket, sla, nowInput = new Date()) => {
  if (!ticket || !sla) return null

  const now = nowInput instanceof Date ? nowInput : new Date(nowInput)
  const createdAt = ticket.createdAt ? new Date(ticket.createdAt) : now
  const slaState = ticket.metadata?.slaState || {}

  const isStatusPaused = SLA_PAUSED_STATUSES.includes(ticket.status)
  const isTerminal = TERMINAL_TICKET_STATUSES.includes(ticket.status)
  const isPaused = !isTerminal && (Boolean(slaState.pausedAt) || isStatusPaused)
  const pauseReason = isPaused
    ? ticket.status === 'aguardando_aprovacao'
      ? 'Aguardando aprovação'
      : 'Aguardando cliente'
    : null

  const accumulatedPausedMinutes = Math.max(0, Number(slaState.totalPausedMinutes) || 0)

  const computePausedUpTo = (endDate) => {
    let totalPaused = accumulatedPausedMinutes
    if (slaState.pausedAt) {
      const pauseStart = new Date(slaState.pausedAt)
      if (!Number.isNaN(pauseStart.getTime()) && endDate > pauseStart) {
        totalPaused += Math.max(0, (endDate.getTime() - pauseStart.getTime()) / 60000)
      }
    } else if (isStatusPaused && !isTerminal) {
      // Fallback para tickets antigos sem metadata.slaState: assume pausa desde última atualização
      const updatedAt = ticket.updatedAt ? new Date(ticket.updatedAt) : createdAt
      if (endDate > updatedAt) {
        totalPaused += Math.max(0, (endDate.getTime() - updatedAt.getTime()) / 60000)
      }
    }
    return totalPaused
  }

  const buildMetric = (targetMinutesRaw, completedAtRaw) => {
    const targetMinutes = Math.max(0, Number(targetMinutesRaw) || 0)
    const completedAt = completedAtRaw ? new Date(completedAtRaw) : null
    const isCompleted = Boolean(completedAt && !Number.isNaN(completedAt.getTime()))
    const effectiveEnd = isCompleted
      ? completedAt
      : ticket.closedAt && isTerminal
        ? new Date(ticket.closedAt)
        : now

    const rawElapsed = Math.max(0, (effectiveEnd.getTime() - createdAt.getTime()) / 60000)
    const pausedMinutes = computePausedUpTo(effectiveEnd)
    const elapsedMinutes = Math.max(0, Math.round(rawElapsed - pausedMinutes))
    const remainingMinutes = targetMinutes > 0 ? Math.round(targetMinutes - elapsedMinutes) : 0
    const progress = targetMinutes > 0
      ? Math.min(100, Math.max(0, Math.round((elapsedMinutes / targetMinutes) * 100)))
      : 0
    const breached = targetMinutes > 0 && remainingMinutes < 0

    return {
      targetMinutes,
      elapsedMinutes,
      remainingMinutes,
      pausedMinutes: Math.round(pausedMinutes),
      progress,
      breached,
      completed: isCompleted,
      completedAt
    }
  }

  const response = buildMetric(sla.responseTimeMinutes, ticket.firstResponseAt)
  const resolution = buildMetric(
    sla.resolutionTimeMinutes,
    ticket.resolvedAt || (ticket.status === 'fechado' ? ticket.closedAt : null)
  )

  // Resumo compacto para header e listagens
  let summaryTone = 'ok'
  let summaryLabel = ''

  if (ticket.status === 'cancelado') {
    summaryTone = 'neutral'
    summaryLabel = 'Cancelado'
  } else if (resolution.completed) {
    summaryTone = resolution.breached ? 'breached' : 'completed'
    summaryLabel = resolution.breached
      ? `Resolvido fora do SLA (+${formatDurationMinutes(resolution.remainingMinutes)})`
      : 'SLA cumprido'
  } else if (isPaused) {
    summaryTone = 'paused'
    summaryLabel = `SLA Pausado (${formatDurationMinutes(resolution.remainingMinutes)} rest.)`
  } else if (resolution.breached || (!response.completed && response.breached)) {
    const overdue = resolution.breached ? resolution.remainingMinutes : response.remainingMinutes
    summaryTone = 'breached'
    summaryLabel = `Atrasado ${formatDurationMinutes(overdue)}`
  } else if (resolution.progress >= 75 || (!response.completed && response.progress >= 75)) {
    const rem = !response.completed && response.progress >= 75 ? response.remainingMinutes : resolution.remainingMinutes
    summaryTone = 'warning'
    summaryLabel = `${formatDurationMinutes(rem)} restantes`
  } else {
    summaryTone = 'ok'
    summaryLabel = resolution.targetMinutes > 0
      ? `${formatDurationMinutes(resolution.remainingMinutes)} restantes`
      : 'Sem meta'
  }

  return {
    slaName: sla.name || 'SLA',
    isPaused,
    pauseReason,
    totalPausedMinutes: resolution.pausedMinutes,
    response,
    resolution,
    summaryTone,
    summaryLabel
  }
}

const INTERNAL_FORM_KEYS = new Set([
  'additionalDetails',
  'attachments',
  'watchers',
  'userPriority',
  'expectedResolutionTime',
  'catalogItemId',
  'categoryId'
])

const humanizeFieldKey = (key) => {
  return String(key || '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (ch) => ch.toUpperCase())
}

/**
 * Formata qualquer valor de customField para exibição segura (sem crash React em objetos/arrays/booleans).
 */
export const formatCustomFieldValue = (value) => {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não'
  if (Array.isArray(value)) {
    if (value.length === 0) return '—'
    return value
      .map((item) => {
        if (item === null || item === undefined) return ''
        if (typeof item === 'object') {
          return item.label || item.name || item.value || JSON.stringify(item)
        }
        return String(item)
      })
      .filter(Boolean)
      .join(', ')
  }
  if (typeof value === 'object') {
    if (value.label) return String(value.label)
    if (value.name) return String(value.name)
    if (value.value !== undefined) return formatCustomFieldValue(value.value)
    const pairs = Object.entries(value)
      .filter(([, v]) => v !== null && v !== undefined && v !== '')
      .map(([k, v]) => `${humanizeFieldKey(k)}: ${formatCustomFieldValue(v)}`)
    return pairs.length > 0 ? pairs.join(' • ') : '—'
  }
  return String(value)
}

/**
 * Extrai e normaliza todos os campos preenchidos do formulário do catálogo a partir
 * de `ticket.customFields`, `ticket.formData` e `ticket.metadata.clientRequest.formData`.
 */
export const extractTicketCustomFields = (ticket) => {
  if (!ticket) return []

  const fieldDefinitions = Array.isArray(ticket.catalogItem?.customFields)
    ? ticket.catalogItem.customFields
    : []
  const labelMap = new Map()
  fieldDefinitions.forEach((def) => {
    if (def?.name) {
      labelMap.set(def.name, def.label || humanizeFieldKey(def.name))
    }
  })

  const sources = [
    ticket.customFields,
    ticket.formData,
    ticket.metadata?.clientRequest?.formData
  ]

  const merged = new Map()
  sources.forEach((src) => {
    if (!src || typeof src !== 'object' || Array.isArray(src)) return
    Object.entries(src).forEach(([key, rawVal]) => {
      if (INTERNAL_FORM_KEYS.has(key)) return
      if (rawVal === undefined || rawVal === null || rawVal === '') return
      if (!merged.has(key)) {
        merged.set(key, rawVal)
      }
    })
  })

  return Array.from(merged.entries()).map(([key, rawValue]) => ({
    key,
    label: labelMap.get(key) || humanizeFieldKey(key),
    rawValue,
    displayValue: formatCustomFieldValue(rawValue)
  }))
}

export const formatEstimatedDelivery = (hours) => {
  const num = Number(hours)
  if (!num || Number.isNaN(num) || num <= 0) return null
  if (num < 24) return `${num}h`
  const days = Math.floor(num / 24)
  const remHours = num % 24
  return remHours > 0 ? `${days}d ${remHours}h` : `${days} ${days === 1 ? 'dia' : 'dias'}`
}
