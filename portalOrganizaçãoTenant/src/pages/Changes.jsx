import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  GitPullRequest,
  Plus,
  Search,
  Calendar,
  Download,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Play,
  RotateCcw,
  Edit2,
  Trash2,
  X,
  Link2,
  Eye
} from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../services/api'
import { confirmDelete } from '../utils/alerts'

const CHANGE_TYPES = {
  standard: { label: 'Padrão', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300' },
  normal: { label: 'Normal (CAB)', cls: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300' },
  emergency: { label: 'Emergência (eCAB)', cls: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300' }
}

const STATUS_META = {
  draft: { label: 'Rascunho', cls: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300' },
  submitted: { label: 'Submetida', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-900/30 dark:text-sky-300' },
  cab_review: { label: 'Em Revisão CAB', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300' },
  approved: { label: 'Aprovada (CAB)', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300' },
  scheduled: { label: 'Agendada', cls: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-300' },
  in_progress: { label: 'Em Execução', cls: 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300' },
  completed: { label: 'Concluída', cls: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300' },
  rolled_back: { label: 'Rollback Executado', cls: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300' },
  rejected: { label: 'Rejeitada', cls: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300' },
  cancelled: { label: 'Cancelada', cls: 'bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-400' }
}

const RISK_META = {
  low: { label: 'Baixo', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300' },
  medium: { label: 'Médio', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300' },
  high: { label: 'Alto', cls: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300' },
  critical: { label: 'Crítico', cls: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300' }
}

const INITIAL_FORM = {
  title: '',
  description: '',
  changeType: 'normal',
  priority: 'medium',
  impact: 'medium',
  category: '',
  affectedServices: '',
  justification: '',
  implementationPlan: '',
  rollbackPlan: '',
  rollbackTested: false,
  hasDowntime: false,
  expectedDowntimeMinutes: 0,
  plannedStartAt: '',
  plannedEndAt: '',
  cabApprovalsRequired: 1,
  problemId: ''
}

const toLocalDatetimeInput = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const formatDateTimePt = (iso) => {
  if (!iso) return 'Não agendada'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' })
}

const Changes = () => {
  const location = useLocation()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [changes, setChanges] = useState([])
  const [summary, setSummary] = useState({})
  const [viewMode, setViewMode] = useState('list') // 'list' | 'fsc'
  const [statusFilter, setStatusFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [search, setSearch] = useState('')

  const [showFormModal, setShowFormModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(INITIAL_FORM)
  const [saving, setSaving] = useState(false)

  const [selectedChange, setSelectedChange] = useState(null)
  const [cabComment, setCabComment] = useState('')
  const [pirText, setPirText] = useState('')
  const [actionBusy, setActionBusy] = useState(false)
  const [recentTickets, setRecentTickets] = useState([])
  const [linkTicketId, setLinkTicketId] = useState('')

  const loadChanges = async () => {
    setLoading(true)
    try {
      const params = {}
      if (statusFilter) params.status = statusFilter
      if (typeFilter) params.changeType = typeFilter
      if (search.trim()) params.search = search.trim()
      const { data } = await api.get('/itsm/changes', { params })
      setChanges(data.changes || [])
      setSummary(data.summary || {})
      if (selectedChange) {
        const updated = (data.changes || []).find((c) => c.id === selectedChange.id)
        if (updated) setSelectedChange(updated)
      }
    } catch {
      toast.error('Erro ao carregar Gestão de Mudanças (RFC)')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadChanges()
  }, [statusFilter, typeFilter])

  // Suporte a criação rápida de RFC a partir de um Problema ITIL (via navigation state)
  useEffect(() => {
    const fromProblem = location.state?.fromProblem
    if (fromProblem) {
      setEditing(null)
      setForm({
        ...INITIAL_FORM,
        title: `Correção Permanente: ${fromProblem.title}`,
        description: fromProblem.description || '',
        justification: `Solução definitiva para o Problema ${fromProblem.problemNumber}${fromProblem.rootCause ? ` — Causa Raiz: ${fromProblem.rootCause}` : ''}`,
        implementationPlan: fromProblem.permanentFix || '',
        rollbackPlan: fromProblem.workaround || '',
        category: fromProblem.category || '',
        problemId: fromProblem.id
      })
      setShowFormModal(true)
      navigate('/changes', { replace: true, state: {} })
    }
  }, [location.state, navigate])

  const openCreate = () => {
    setEditing(null)
    setForm(INITIAL_FORM)
    setShowFormModal(true)
  }

  const openEdit = (ch) => {
    setEditing(ch)
    setForm({
      title: ch.title || '',
      description: ch.description || '',
      changeType: ch.changeType || 'normal',
      priority: ch.priority || 'medium',
      impact: ch.impact || 'medium',
      category: ch.category || '',
      affectedServices: ch.affectedServices || '',
      justification: ch.justification || '',
      implementationPlan: ch.implementationPlan || '',
      rollbackPlan: ch.rollbackPlan || '',
      rollbackTested: Boolean(ch.rollbackTested),
      hasDowntime: Boolean(ch.hasDowntime),
      expectedDowntimeMinutes: ch.expectedDowntimeMinutes || 0,
      plannedStartAt: toLocalDatetimeInput(ch.plannedStartAt),
      plannedEndAt: toLocalDatetimeInput(ch.plannedEndAt),
      cabApprovalsRequired: ch.cabApprovalsRequired ?? 1,
      problemId: ''
    })
    setShowFormModal(true)
  }

  const openDetail = async (ch) => {
    setSelectedChange(ch)
    setCabComment('')
    setPirText(ch.postImplementationReview || '')
    try {
      const { data } = await api.get('/tickets', { params: { limit: 40 } })
      setRecentTickets(data.tickets || [])
    } catch {
      setRecentTickets([])
    }
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (form.title.trim().length < 3) {
      toast.error('Informe o título da mudança (mín. 3 caracteres)')
      return
    }
    setSaving(true)
    try {
      const payload = {
        ...form,
        expectedDowntimeMinutes: Number(form.expectedDowntimeMinutes) || 0,
        cabApprovalsRequired: Number(form.cabApprovalsRequired) || 1,
        plannedStartAt: form.plannedStartAt ? new Date(form.plannedStartAt).toISOString() : null,
        plannedEndAt: form.plannedEndAt ? new Date(form.plannedEndAt).toISOString() : null
      }
      if (editing) {
        await api.put(`/itsm/changes/${editing.id}`, payload)
        toast.success(`RFC ${editing.changeNumber} atualizada`)
      } else {
        const { data } = await api.post('/itsm/changes', payload)
        toast.success(`RFC ${data.change?.changeNumber || ''} criada com sucesso`)
      }
      setShowFormModal(false)
      loadChanges()
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao gravar mudança')
    } finally {
      setSaving(false)
    }
  }

  const handleTransition = async (changeId, targetStatus) => {
    setActionBusy(true)
    try {
      const { data } = await api.post(`/itsm/changes/${changeId}/transition`, {
        targetStatus,
        postImplementationReview: pirText || undefined
      })
      toast.success(`RFC atualizada para: ${STATUS_META[targetStatus]?.label || targetStatus}`)
      if (data.change) setSelectedChange(data.change)
      loadChanges()
    } catch (error) {
      toast.error(error.response?.data?.error || 'Não foi possível transitar o estado da RFC')
    } finally {
      setActionBusy(false)
    }
  }

  const handleCabVote = async (changeId, decision) => {
    setActionBusy(true)
    try {
      const { data } = await api.post(`/itsm/changes/${changeId}/cab/vote`, {
        decision,
        comments: cabComment
      })
      toast.success(decision === 'approved' ? 'Voto CAB: Aprovado registado!' : 'Voto CAB: Rejeição registada')
      setCabComment('')
      if (data.change) setSelectedChange(data.change)
      loadChanges()
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao registar decisão CAB')
    } finally {
      setActionBusy(false)
    }
  }

  const handleLinkTicket = async () => {
    if (!selectedChange || !linkTicketId) return
    try {
      await api.post(`/itsm/changes/${selectedChange.id}/links`, {
        targetType: 'ticket',
        ticketId: linkTicketId
      })
      toast.success('Ticket associado à RFC')
      setLinkTicketId('')
      loadChanges()
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao associar ticket')
    }
  }

  const handleDelete = async (id) => {
    const confirmed = await confirmDelete('Remover RFC?', 'Esta Requisição de Mudança será eliminada permanentemente.')
    if (!confirmed) return
    try {
      await api.delete(`/itsm/changes/${id}`)
      toast.success('RFC removida')
      if (selectedChange?.id === id) setSelectedChange(null)
      loadChanges()
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao remover RFC')
    }
  }

  const handleExportFsc = async () => {
    try {
      const response = await api.get('/itsm/changes/fsc.ics', { responseType: 'blob' })
      const blob = new Blob([response.data], { type: 'text/calendar;charset=utf-8' })
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', 'tdesk-fsc-mudancas.ics')
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
      toast.success('Calendário FSC (.ics) exportado!')
    } catch {
      toast.error('Erro ao exportar Calendário FSC')
    }
  }

  const fscChanges = changes
    .filter((c) => c.plannedStartAt)
    .sort((a, b) => new Date(a.plannedStartAt) - new Date(b.plannedStartAt))

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold flex items-center gap-2">
            <GitPullRequest className="w-7 h-7 text-indigo-600" />
            Gestão de Mudanças / RFC (ITIL v4)
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            Controlo de alterações com avaliação de risco, aprovação CAB, plano de rollback obrigatório e janelas de manutenção (FSC).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-gray-100 dark:bg-gray-700 p-1">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                viewMode === 'list' ? 'bg-white dark:bg-gray-800 shadow text-primary-600' : 'text-gray-600 dark:text-gray-300'
              }`}
            >
              Lista de RFCs
            </button>
            <button
              type="button"
              onClick={() => setViewMode('fsc')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1 ${
                viewMode === 'fsc' ? 'bg-white dark:bg-gray-800 shadow text-primary-600' : 'text-gray-600 dark:text-gray-300'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" /> Calendário FSC
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportFsc}
            className="flex items-center gap-1.5 px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 rounded-lg font-medium"
          >
            <Download className="w-4 h-4" /> Exportar FSC (.ics)
          </button>

          <button
            type="button"
            onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium"
          >
            <Plus className="w-4 h-4" /> Nova Mudança (RFC)
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700">
          <p className="text-xs text-gray-500">Total RFCs</p>
          <p className="text-2xl font-bold mt-1">{summary.total || 0}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700">
          <p className="text-xs text-amber-600">Aguardando CAB</p>
          <p className="text-2xl font-bold text-amber-600 mt-1">{summary.awaitingCab || 0}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700">
          <p className="text-xs text-indigo-600">Aprovadas / Agendadas</p>
          <p className="text-2xl font-bold text-indigo-600 mt-1">{summary.scheduled || 0}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700">
          <p className="text-xs text-emerald-600">Concluídas</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{summary.completed || 0}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700">
          <p className="text-xs text-orange-600">Rollbacks</p>
          <p className="text-2xl font-bold text-orange-600 mt-1">{summary.rolledBack || 0}</p>
        </div>
      </div>

      {/* Filtros */}
      <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700 flex flex-col sm:flex-row gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            loadChanges()
          }}
          className="flex-1 relative"
        >
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar por código CHG-, título ou serviço afetado..."
            className="w-full pl-9 pr-4 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
          />
        </form>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
        >
          <option value="">Todos os Tipos</option>
          {Object.entries(CHANGE_TYPES).map(([k, v]) => (
            <option key={k} value={k}>{v.label}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
        >
          <option value="">Todos os Estados</option>
          {Object.entries(STATUS_META).map(([k, v]) => (
            <option key={k} value={k}>{v.label}</option>
          ))}
        </select>
      </div>

      {/* Conteúdo Principal */}
      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-600" />
        </div>
      ) : viewMode === 'fsc' ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5 space-y-4">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <Calendar className="w-5 h-5 text-indigo-600" />
            Forward Schedule of Changes (FSC) — Janelas de Manutenção ({fscChanges.length})
          </h2>
          {fscChanges.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-8">Nenhuma mudança com janela de manutenção definida.</p>
          ) : (
            <div className="space-y-3">
              {fscChanges.map((ch) => {
                const st = STATUS_META[ch.status] || STATUS_META.draft
                const tp = CHANGE_TYPES[ch.changeType] || CHANGE_TYPES.normal
                return (
                  <div
                    key={ch.id}
                    onClick={() => openDetail(ch)}
                    className="p-4 rounded-xl border border-gray-200 dark:border-gray-700 hover:border-primary-400 cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="text-xs font-bold text-indigo-600">{ch.changeNumber}</span>
                        <span className={`px-2 py-0.5 text-xs rounded-full ${tp.cls}`}>{tp.label}</span>
                        <span className={`px-2 py-0.5 text-xs rounded-full ${st.cls}`}>{st.label}</span>
                        {ch.windowConflicts?.length > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded-full bg-red-100 text-red-700">
                            <AlertTriangle className="w-3 h-3" /> Conflito de Janela ({ch.windowConflicts.length})
                          </span>
                        )}
                      </div>
                      <h3 className="font-semibold">{ch.title}</h3>
                      {ch.affectedServices && (
                        <p className="text-xs text-gray-500 mt-0.5">Serviços: {ch.affectedServices}</p>
                      )}
                    </div>
                    <div className="text-xs text-gray-600 dark:text-gray-300 shrink-0 text-left md:text-right">
                      <div className="font-semibold flex items-center gap-1 md:justify-end">
                        <Clock className="w-3.5 h-3.5 text-indigo-500" />
                        {formatDateTimePt(ch.plannedStartAt)} → {formatDateTimePt(ch.plannedEndAt)}
                      </div>
                      <div className="text-gray-500 mt-0.5">
                        {ch.hasDowntime ? `Downtime previsto: ${ch.expectedDowntimeMinutes} min` : 'Sem downtime previsto'}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
          {changes.length === 0 ? (
            <div className="p-12 text-center text-gray-500">
              <GitPullRequest className="w-10 h-10 mx-auto mb-2 opacity-50" />
              <p>Nenhuma Requisição de Mudança (RFC) registada.</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-200 dark:divide-gray-700">
              {changes.map((ch) => {
                const st = STATUS_META[ch.status] || STATUS_META.draft
                const tp = CHANGE_TYPES[ch.changeType] || CHANGE_TYPES.normal
                const rk = RISK_META[ch.riskLevel] || RISK_META.medium
                const cab = ch.cabSummary || { approvedCount: 0, required: ch.cabApprovalsRequired || 1 }

                return (
                  <div key={ch.id} className="p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4 hover:bg-gray-50/70 dark:hover:bg-gray-700/30">
                    <div className="space-y-2 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">{ch.changeNumber}</span>
                        <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${tp.cls}`}>{tp.label}</span>
                        <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${st.cls}`}>{st.label}</span>
                        <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${rk.cls}`}>
                          Risco {rk.label} ({ch.riskScore}/100)
                        </span>
                        {ch.changeType !== 'standard' && (
                          <span className="px-2 py-0.5 text-xs rounded-full bg-gray-100 dark:bg-gray-700">
                            CAB: {cab.approvedCount}/{cab.required}
                          </span>
                        )}
                        {ch.windowConflicts?.length > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded-full bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300">
                            <AlertTriangle className="w-3 h-3" /> Conflito Janela
                          </span>
                        )}
                      </div>

                      <h3 className="text-base font-semibold cursor-pointer hover:text-primary-600" onClick={() => openDetail(ch)}>
                        {ch.title}
                      </h3>
                      {ch.description && <p className="text-sm text-gray-600 dark:text-gray-400 line-clamp-2">{ch.description}</p>}

                      <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500 dark:text-gray-400">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          Janela: {formatDateTimePt(ch.plannedStartAt)}
                        </span>
                        <span>Rollback: {ch.rollbackPlan ? (ch.rollbackTested ? 'Testado ✓' : 'Documentado') : 'Ausente ⚠'}</span>
                        {ch.links?.length > 0 && <span>{ch.links.length} item(ns) ITIL ligado(s)</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openDetail(ch)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 hover:bg-primary-100"
                      >
                        <Eye className="w-3.5 h-3.5" /> CAB & Fluxo
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(ch)}
                        className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"
                        title="Editar"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(ch.id)}
                        className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 text-red-600"
                        title="Remover"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal Criar / Editar RFC */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-3xl max-h-[92vh] overflow-y-auto border border-gray-200 dark:border-gray-700 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">
                {editing ? `Editar ${editing.changeNumber}` : 'Nova Requisição de Mudança (RFC)'}
              </h3>
              <button onClick={() => setShowFormModal(false)} className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Título da Mudança *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Ex: Atualização PostgreSQL 15 -> 16 no cluster de produção"
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Tipo ITIL v4</label>
                  <select
                    value={form.changeType}
                    onChange={(e) => setForm({ ...form, changeType: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                  >
                    <option value="standard">Padrão (Pré-aprovada)</option>
                    <option value="normal">Normal (Aprovação CAB)</option>
                    <option value="emergency">Emergência (eCAB)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Impacto</label>
                  <select
                    value={form.impact}
                    onChange={(e) => setForm({ ...form, impact: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                  >
                    <option value="low">Baixo</option>
                    <option value="medium">Médio</option>
                    <option value="high">Alto</option>
                    <option value="enterprise">Crítico (Empresa)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Prioridade</label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                  >
                    <option value="low">Baixa</option>
                    <option value="medium">Média</option>
                    <option value="high">Alta</option>
                    <option value="critical">Crítica</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Aprovações CAB</label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={form.cabApprovalsRequired}
                    onChange={(e) => setForm({ ...form, cabApprovalsRequired: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Início Janela de Manutenção</label>
                  <input
                    type="datetime-local"
                    value={form.plannedStartAt}
                    onChange={(e) => setForm({ ...form, plannedStartAt: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Fim Janela de Manutenção</label>
                  <input
                    type="datetime-local"
                    value={form.plannedEndAt}
                    onChange={(e) => setForm({ ...form, plannedEndAt: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Serviços / Sistemas Afetados</label>
                  <input
                    type="text"
                    value={form.affectedServices}
                    onChange={(e) => setForm({ ...form, affectedServices: e.target.value })}
                    placeholder="Ex: Portal Cliente, API Billing, BD Principal"
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                  />
                </div>
                <div className="flex items-center gap-4 pt-5">
                  <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.hasDowntime}
                      onChange={(e) => setForm({ ...form, hasDowntime: e.target.checked })}
                    />
                    Prevê Downtime
                  </label>
                  {form.hasDowntime && (
                    <input
                      type="number"
                      min={0}
                      value={form.expectedDowntimeMinutes}
                      onChange={(e) => setForm({ ...form, expectedDowntimeMinutes: e.target.value })}
                      placeholder="Min"
                      className="w-24 px-2 py-1 text-xs border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700"
                    />
                  )}
                  <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.rollbackTested}
                      onChange={(e) => setForm({ ...form, rollbackTested: e.target.checked })}
                    />
                    Rollback Testado
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Justificação de Negócio</label>
                <textarea
                  rows={2}
                  value={form.justification}
                  onChange={(e) => setForm({ ...form, justification: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Plano de Implementação (Passo a passo)</label>
                <textarea
                  rows={3}
                  value={form.implementationPlan}
                  onChange={(e) => setForm({ ...form, implementationPlan: e.target.value })}
                  placeholder="1. Backup snapshot; 2. Aplicar migração; 3. Validar smoke tests..."
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Plano de Rollback (Contingência)</label>
                <textarea
                  rows={3}
                  value={form.rollbackPlan}
                  onChange={(e) => setForm({ ...form, rollbackPlan: e.target.value })}
                  placeholder="Procedimento exato para reverter ao estado anterior em caso de falha..."
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowFormModal(false)} className="px-4 py-2 text-sm border rounded-lg">
                  Cancelar
                </button>
                <button type="submit" disabled={saving} className="px-4 py-2 text-sm bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-medium">
                  {saving ? 'A guardar...' : 'Guardar RFC'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Detalhe: CAB, Transições, PIR & Ligações */}
      {selectedChange && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-3xl max-h-[92vh] overflow-y-auto border border-gray-200 dark:border-gray-700 p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="text-sm font-bold text-indigo-600">{selectedChange.changeNumber}</span>
                  <span className={`px-2 py-0.5 text-xs rounded-full ${(CHANGE_TYPES[selectedChange.changeType] || CHANGE_TYPES.normal).cls}`}>
                    {(CHANGE_TYPES[selectedChange.changeType] || CHANGE_TYPES.normal).label}
                  </span>
                  <span className={`px-2 py-0.5 text-xs rounded-full ${(STATUS_META[selectedChange.status] || STATUS_META.draft).cls}`}>
                    {(STATUS_META[selectedChange.status] || STATUS_META.draft).label}
                  </span>
                </div>
                <h3 className="text-xl font-bold">{selectedChange.title}</h3>
              </div>
              <button onClick={() => setSelectedChange(null)} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {selectedChange.windowConflicts?.length > 0 && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <strong>Conflito de Janela de Manutenção detetado:</strong> sobrepõe-se com{' '}
                  {selectedChange.windowConflicts.map((c) => `${c.changeNumber} (${c.title})`).join(', ')}.
                </div>
              </div>
            )}

            {/* Planos */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/40">
                <strong className="block mb-1">Plano de Implementação</strong>
                <p className="whitespace-pre-wrap text-gray-700 dark:text-gray-300">
                  {selectedChange.implementationPlan || 'Não preenchido'}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-amber-50/70 dark:bg-amber-900/15 border border-amber-200/70 dark:border-amber-800">
                <strong className="block mb-1">
                  Plano de Rollback {selectedChange.rollbackTested ? '(Testado ✓)' : '(Não testado)'}
                </strong>
                <p className="whitespace-pre-wrap text-gray-700 dark:text-gray-300">
                  {selectedChange.rollbackPlan || 'Não preenchido'}
                </p>
              </div>
            </div>

            {/* Aprovação CAB */}
            {selectedChange.changeType !== 'standard' && (
              <div className="p-4 rounded-xl border border-gray-200 dark:border-gray-700 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-semibold text-sm flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-600" />
                    Comité CAB — Aprovações ({selectedChange.cabSummary?.approvedCount || 0}/{selectedChange.cabApprovalsRequired || 1})
                  </h4>
                </div>

                {selectedChange.approvals?.length > 0 && (
                  <div className="space-y-1.5 text-xs">
                    {selectedChange.approvals.map((ap) => (
                      <div key={ap.id} className="flex items-center justify-between p-2 rounded bg-gray-50 dark:bg-gray-700/40">
                        <div>
                          <span className="font-medium">{ap.approver?.name || 'Aprovador CAB'}</span>
                          {ap.comments && <span className="text-gray-500 ml-2">— &quot;{ap.comments}&quot;</span>}
                        </div>
                        <span className={`px-2 py-0.5 rounded-full font-medium ${
                          ap.decision === 'approved' ? 'bg-emerald-100 text-emerald-700' :
                          ap.decision === 'rejected' ? 'bg-red-100 text-red-700' : 'bg-gray-200 text-gray-700'
                        }`}>
                          {ap.decision}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={cabComment}
                    onChange={(e) => setCabComment(e.target.value)}
                    placeholder="Parecer técnico / condições de aprovação CAB..."
                    className="flex-1 px-3 py-1.5 text-xs border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                  />
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleCabVote(selectedChange.id, 'approved')}
                    className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Aprovar CAB
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleCabVote(selectedChange.id, 'rejected')}
                    className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium bg-red-600 hover:bg-red-700 text-white rounded-lg"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Rejeitar
                  </button>
                </div>
              </div>
            )}

            {/* Fluxo de Transição + Revisão Pós-Implementação (PIR) */}
            <div className="p-4 rounded-xl border border-gray-200 dark:border-gray-700 space-y-3">
              <h4 className="font-semibold text-sm">Ciclo de Vida & Execução</h4>
              <textarea
                rows={2}
                value={pirText}
                onChange={(e) => setPirText(e.target.value)}
                placeholder="Revisão Pós-Implementação (PIR): resultados, validação pós-janela ou motivo de rollback..."
                className="w-full px-3 py-2 text-xs border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
              />
              <div className="flex flex-wrap gap-2">
                {selectedChange.status === 'draft' && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleTransition(selectedChange.id, 'cab_review')}
                    className="px-3 py-1.5 text-xs font-medium bg-amber-600 hover:bg-amber-700 text-white rounded-lg"
                  >
                    Submeter ao CAB
                  </button>
                )}
                {['approved', 'cab_review', 'draft'].includes(selectedChange.status) && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleTransition(selectedChange.id, 'scheduled')}
                    className="px-3 py-1.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg"
                  >
                    Agendar Janela
                  </button>
                )}
                {['approved', 'scheduled'].includes(selectedChange.status) && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleTransition(selectedChange.id, 'in_progress')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-purple-600 hover:bg-purple-700 text-white rounded-lg"
                  >
                    <Play className="w-3.5 h-3.5" /> Iniciar Execução
                  </button>
                )}
                {selectedChange.status === 'in_progress' && (
                  <>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleTransition(selectedChange.id, 'completed')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Concluir com Sucesso
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleTransition(selectedChange.id, 'rolled_back')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-orange-600 hover:bg-orange-700 text-white rounded-lg"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Registar Rollback
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Rastreabilidade ITIL (Tickets & Problemas) */}
            <div className="p-4 rounded-xl border border-gray-200 dark:border-gray-700 space-y-3">
              <h4 className="font-semibold text-sm flex items-center gap-2">
                <Link2 className="w-4 h-4 text-primary-600" />
                Incidentes & Problemas Associados ({selectedChange.links?.length || 0})
              </h4>
              <div className="flex flex-wrap gap-2">
                {(selectedChange.links || []).map((lk) => (
                  <span key={lk.id} className="px-2.5 py-1 text-xs rounded-full bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300">
                    {lk.targetType === 'problem'
                      ? `${lk.problem?.problemNumber || 'PRB'} — ${lk.problem?.title || ''}`
                      : `${lk.ticket?.ticketNumber || 'TKT'} — ${lk.ticket?.subject || ''}`}
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <select
                  value={linkTicketId}
                  onChange={(e) => setLinkTicketId(e.target.value)}
                  className="flex-1 px-3 py-1.5 text-xs border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                >
                  <option value="">Associar ticket/incidente...</option>
                  {recentTickets.map((t) => (
                    <option key={t.id} value={t.id}>{t.ticketNumber} — {t.subject}</option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!linkTicketId}
                  onClick={handleLinkTicket}
                  className="px-3 py-1.5 text-xs font-medium bg-primary-600 text-white rounded-lg disabled:opacity-50"
                >
                  Associar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Changes
