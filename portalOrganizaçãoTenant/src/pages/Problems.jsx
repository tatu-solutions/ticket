import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Bug,
  Plus,
  Search,
  Edit2,
  Trash2,
  Link2,
  X,
  Wrench,
  CheckCircle2,
  GitPullRequest
} from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../services/api'
import { confirmDelete } from '../utils/alerts'

const PRIORITY_META = {
  low: { label: 'Baixa', cls: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300' },
  medium: { label: 'Média', cls: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300' },
  high: { label: 'Alta', cls: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300' },
  critical: { label: 'Crítica', cls: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300' },
}

const STATUS_META = {
  open: { label: 'Aberto', cls: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300' },
  investigating: { label: 'Em Investigação', cls: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300' },
  known_error: { label: 'Erro Conhecido (KEDB)', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300' },
  resolved: { label: 'Resolvido', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300' },
  closed: { label: 'Encerrado', cls: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300' }
}

const INITIAL_FORM = {
  title: '',
  description: '',
  status: 'open',
  priority: 'medium',
  category: '',
  rootCause: '',
  workaround: '',
  permanentFix: ''
}

const Problems = () => {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [problems, setProblems] = useState([])
  const [summary, setSummary] = useState({})
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(INITIAL_FORM)
  const [saving, setSaving] = useState(false)
  const [linkingProblem, setLinkingProblem] = useState(null)
  const [recentTickets, setRecentTickets] = useState([])
  const [selectedTicketId, setSelectedTicketId] = useState('')

  const loadProblems = async () => {
    setLoading(true)
    try {
      const params = {}
      if (statusFilter) params.status = statusFilter
      if (search.trim()) params.search = search.trim()
      const { data } = await api.get('/itsm/problems', { params })
      setProblems(data.problems || [])
      setSummary(data.summary || {})
    } catch {
      toast.error('Erro ao carregar Gestão de Problemas')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadProblems()
  }, [statusFilter])

  const openCreate = () => {
    setEditing(null)
    setForm(INITIAL_FORM)
    setShowModal(true)
  }

  const openEdit = (p) => {
    setEditing(p)
    setForm({
      title: p.title || '',
      description: p.description || '',
      status: p.status || 'open',
      priority: p.priority || 'medium',
      category: p.category || '',
      rootCause: p.rootCause || '',
      workaround: p.workaround || '',
      permanentFix: p.permanentFix || ''
    })
    setShowModal(true)
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (form.title.trim().length < 3) {
      toast.error('Informe o título do problema')
      return
    }
    setSaving(true)
    try {
      if (editing) {
        await api.put(`/itsm/problems/${editing.id}`, form)
        toast.success('Problema atualizado')
      } else {
        await api.post('/itsm/problems', form)
        toast.success('Problema ITIL registado')
      }
      setShowModal(false)
      loadProblems()
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao gravar problema')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id) => {
    const confirmed = await confirmDelete('Remover problema?', 'Este registo de problema ITIL será eliminado.')
    if (!confirmed) return
    try {
      await api.delete(`/itsm/problems/${id}`)
      toast.success('Problema removido')
      loadProblems()
    } catch {
      toast.error('Erro ao remover problema')
    }
  }

  const openLinkModal = async (problem) => {
    setLinkingProblem(problem)
    setSelectedTicketId('')
    try {
      const { data } = await api.get('/tickets', { params: { limit: 50 } })
      setRecentTickets(data.tickets || [])
    } catch {
      setRecentTickets([])
    }
  }

  const handleLinkTicket = async () => {
    if (!linkingProblem || !selectedTicketId) return
    try {
      await api.post(`/itsm/problems/${linkingProblem.id}/tickets`, { ticketId: selectedTicketId })
      toast.success('Incidente associado ao problema')
      setLinkingProblem(null)
      loadProblems()
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao associar ticket')
    }
  }

  const handleUnlinkTicket = async (problemId, ticketId) => {
    try {
      await api.delete(`/itsm/problems/${problemId}/tickets/${ticketId}`)
      toast.success('Incidente desassociado')
      loadProblems()
    } catch {
      toast.error('Erro ao desassociar ticket')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold flex items-center gap-2">
            <Bug className="w-7 h-7 text-amber-600" />
            Gestão de Problemas (ITIL v4)
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            Agrupe incidentes recorrentes, investigue a Causa Raiz (RCA) e documente Workarounds & Erros Conhecidos (KEDB).
          </p>
        </div>
        <button
          onClick={openCreate}
          className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-medium self-start"
        >
          <Plus className="w-5 h-5" />
          Novo Problema
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700">
          <p className="text-xs text-gray-500">Total Problemas</p>
          <p className="text-2xl font-bold mt-1">{summary.total || 0}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700">
          <p className="text-xs text-blue-600">Em Investigação</p>
          <p className="text-2xl font-bold text-blue-600 mt-1">{(summary.open || 0) + (summary.investigating || 0)}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700">
          <p className="text-xs text-amber-600">Erros Conhecidos (KEDB)</p>
          <p className="text-2xl font-bold text-amber-600 mt-1">{summary.knownError || 0}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700">
          <p className="text-xs text-emerald-600">Resolvidos</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{summary.resolved || 0}</p>
        </div>
      </div>

      {/* Filtros */}
      <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700 flex flex-col sm:flex-row gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            loadProblems()
          }}
          className="flex-1 relative"
        >
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar por número PRB-, título ou causa raiz..."
            className="w-full pl-9 pr-4 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
          />
        </form>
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

      {/* Lista */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-12">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-600" />
          </div>
        ) : problems.length === 0 ? (
          <div className="p-12 text-center text-gray-500">
            <CheckCircle2 className="w-10 h-10 mx-auto mb-2 opacity-50" />
            <p>Nenhum problema ITIL registado.</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-200 dark:divide-gray-700">
            {problems.map((p) => {
              const st = STATUS_META[p.status] || STATUS_META.open
              const pr = PRIORITY_META[String(p.priority || '').toLowerCase()] || {
                label: p.priority || '-',
                cls: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300',
              }
              return (
                <div key={p.id} className="p-5 space-y-3">
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="text-xs font-bold text-primary-600">{p.problemNumber}</span>
                        <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${st.cls}`}>{st.label}</span>
                        <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${pr.cls}`}>{pr.label}</span>
                        {p.category && <span className="text-xs text-gray-500">{p.category}</span>}
                      </div>
                      <h3 className="text-base font-semibold">{p.title}</h3>
                      {p.description && <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">{p.description}</p>}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => navigate('/changes', { state: { fromProblem: p } })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100"
                        title="Abrir Requisição de Mudança (RFC) ligada a este Problema"
                      >
                        <GitPullRequest className="w-3.5 h-3.5" /> Criar RFC
                      </button>
                      <button
                        onClick={() => openLinkModal(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700"
                      >
                        <Link2 className="w-3.5 h-3.5" /> Associar Incidente
                      </button>
                      <button onClick={() => openEdit(p)} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700">
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDelete(p.id)} className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 text-red-600">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {(p.rootCause || p.workaround) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      {p.rootCause && (
                        <div className="p-3 rounded-lg bg-red-50/70 dark:bg-red-900/15 border border-red-200/70 dark:border-red-900/40">
                          <strong className="text-red-800 dark:text-red-300">Causa Raiz (RCA):</strong>
                          <p className="mt-1 text-gray-700 dark:text-gray-300">{p.rootCause}</p>
                        </div>
                      )}
                      {p.workaround && (
                        <div className="p-3 rounded-lg bg-amber-50/70 dark:bg-amber-900/15 border border-amber-200/70 dark:border-amber-900/40">
                          <strong className="text-amber-800 dark:text-amber-300 flex items-center gap-1">
                            <Wrench className="w-3.5 h-3.5" /> Solução de Contorno (Workaround):
                          </strong>
                          <p className="mt-1 text-gray-700 dark:text-gray-300">{p.workaround}</p>
                        </div>
                      )}
                    </div>
                  )}

                  {p.linkedTickets?.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-xs font-medium text-gray-500">Incidentes Associados ({p.linkedTickets.length}):</span>
                      {p.linkedTickets.map((lt) => (
                        <span
                          key={lt.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-full bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300"
                        >
                          <button onClick={() => navigate(`/tickets/${lt.ticketId}`)} className="hover:underline">
                            {lt.ticket?.ticketNumber || lt.ticketId}
                          </button>
                          <button onClick={() => handleUnlinkTicket(p.id, lt.ticketId)} className="hover:text-red-600">
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Modal Criar/Editar Problema */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto border border-gray-200 dark:border-gray-700 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">{editing ? `Editar ${editing.problemNumber}` : 'Novo Problema ITIL'}</h3>
              <button onClick={() => setShowModal(false)} className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Título *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1">Estado</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                  >
                    {Object.entries(STATUS_META).map(([k, v]) => (
                      <option key={k} value={k}>{v.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Prioridade</label>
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
                  <label className="block text-sm font-medium mb-1">Categoria</label>
                  <input
                    type="text"
                    placeholder="Ex: Rede, ERP, BD"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Descrição</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Causa Raiz (Root Cause Analysis)</label>
                <textarea
                  rows={2}
                  value={form.rootCause}
                  onChange={(e) => setForm({ ...form, rootCause: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Workaround (Solução Temporária)</label>
                <textarea
                  rows={2}
                  value={form.workaround}
                  onChange={(e) => setForm({ ...form, workaround: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Solução Permanente</label>
                <textarea
                  rows={2}
                  value={form.permanentFix}
                  onChange={(e) => setForm({ ...form, permanentFix: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm">
                  Cancelar
                </button>
                <button type="submit" disabled={saving} className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium">
                  {saving ? 'A gravar...' : 'Guardar Problema'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Associar Incidente */}
      {linkingProblem && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-md border border-gray-200 dark:border-gray-700 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Associar Incidente a {linkingProblem.problemNumber}</h3>
              <button onClick={() => setLinkingProblem(null)}><X className="w-5 h-5" /></button>
            </div>
            <select
              value={selectedTicketId}
              onChange={(e) => setSelectedTicketId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
            >
              <option value="">Selecionar ticket...</option>
              {recentTickets.map((t) => (
                <option key={t.id} value={t.id}>{t.ticketNumber} — {t.subject}</option>
              ))}
            </select>
            <div className="flex justify-end gap-2">
              <button onClick={() => setLinkingProblem(null)} className="px-3 py-1.5 text-sm border rounded-lg">Cancelar</button>
              <button onClick={handleLinkTicket} disabled={!selectedTicketId} className="px-3 py-1.5 text-sm bg-primary-600 text-white rounded-lg disabled:opacity-50">
                Associar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Problems
