import { useEffect, useState } from 'react'
import {
  ShieldAlert,
  Plus,
  Trash2,
  Edit2,
  Eye,
  EyeOff,
  X,
  AlertTriangle,
  CheckCircle2
} from 'lucide-react'
import toast from 'react-hot-toast'
import { confirmDelete } from '../utils/alerts'
import {
  getProjectRaid,
  createProjectRaidItem,
  updateProjectRaidItem,
  deleteProjectRaidItem,
  RAID_TYPES,
  RAID_STATUSES
} from '../services/projectService'

const INITIAL_FORM = {
  type: 'risk',
  title: '',
  description: '',
  probability: 3,
  impact: 3,
  status: 'open',
  mitigationPlan: '',
  contingencyPlan: '',
  dueDate: '',
  clientVisible: false
}

const getSeverityMeta = (score) => {
  if (score >= 15) return { label: 'Crítico', cls: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300' }
  if (score >= 9) return { label: 'Alto', cls: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300' }
  if (score >= 5) return { label: 'Médio', cls: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300' }
  return { label: 'Baixo', cls: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300' }
}

const getCellBg = (prob, imp) => {
  const score = prob * imp
  if (score >= 15) return 'bg-red-500/80 text-white'
  if (score >= 9) return 'bg-orange-400/80 text-white'
  if (score >= 5) return 'bg-yellow-300/80 text-gray-900'
  return 'bg-green-200/80 dark:bg-green-900/50 text-gray-900 dark:text-green-100'
}

const ProjectRaidLog = ({ projectId }) => {
  const [loading, setLoading] = useState(true)
  const [items, setItems] = useState([])
  const [summary, setSummary] = useState(null)
  const [typeFilter, setTypeFilter] = useState('all')
  const [showModal, setShowModal] = useState(false)
  const [editingItem, setEditingItem] = useState(null)
  const [form, setForm] = useState(INITIAL_FORM)
  const [saving, setSaving] = useState(false)

  const loadRaid = async () => {
    setLoading(true)
    try {
      const res = await getProjectRaid(projectId)
      setItems(res.items || [])
      setSummary(res.summary || null)
    } catch (error) {
      console.error('Erro ao carregar RAID Log:', error)
      toast.error('Erro ao carregar RAID Log')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadRaid()
  }, [projectId])

  const openCreate = () => {
    setEditingItem(null)
    setForm(INITIAL_FORM)
    setShowModal(true)
  }

  const openEdit = (item) => {
    setEditingItem(item)
    setForm({
      type: item.type || 'risk',
      title: item.title || '',
      description: item.description || '',
      probability: item.probability || 3,
      impact: item.impact || 3,
      status: item.status || 'open',
      mitigationPlan: item.mitigationPlan || '',
      contingencyPlan: item.contingencyPlan || '',
      dueDate: item.dueDate ? String(item.dueDate).slice(0, 10) : '',
      clientVisible: Boolean(item.clientVisible)
    })
    setShowModal(true)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.title.trim()) {
      toast.error('Informe o título do item RAID')
      return
    }
    setSaving(true)
    try {
      const payload = {
        ...form,
        probability: Number(form.probability),
        impact: Number(form.impact),
        dueDate: form.dueDate || null
      }
      if (editingItem) {
        await updateProjectRaidItem(projectId, editingItem.id, payload)
        toast.success('Item RAID atualizado')
      } else {
        await createProjectRaidItem(projectId, payload)
        toast.success('Item RAID registado')
      }
      setShowModal(false)
      loadRaid()
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao gravar item RAID')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (raidId) => {
    const confirmed = await confirmDelete('Remover item RAID?', 'Este registo será removido permanentemente do RAID Log.')
    if (!confirmed) return
    try {
      await deleteProjectRaidItem(projectId, raidId)
      toast.success('Item RAID removido')
      loadRaid()
    } catch (error) {
      toast.error('Erro ao remover item RAID')
    }
  }

  const filteredItems = typeFilter === 'all' ? items : items.filter((i) => i.type === typeFilter)

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-600" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header & KPIs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* KPIs + Ação */}
        <div className="lg:col-span-2 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-red-500" />
                RAID Log — Riscos, Problemas, Premissas & Decisões
              </h2>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                Governança ativa com classificação Probabilidade × Impacto (1 a 25) e visibilidade controlada para o cliente.
              </p>
            </div>
            <button
              onClick={openCreate}
              className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium shrink-0"
            >
              <Plus className="w-4 h-4" />
              Novo Item RAID
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
            <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/50">
              <p className="text-xs text-gray-500 dark:text-gray-400">Total Registos</p>
              <p className="text-2xl font-bold mt-1">{summary?.total || 0}</p>
            </div>
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20">
              <p className="text-xs text-amber-700 dark:text-amber-300">Em Aberto</p>
              <p className="text-2xl font-bold text-amber-700 dark:text-amber-300 mt-1">{summary?.openCount || 0}</p>
            </div>
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-900/20">
              <p className="text-xs text-red-700 dark:text-red-300">Alta Exposição (≥12)</p>
              <p className="text-2xl font-bold text-red-700 dark:text-red-300 mt-1">{summary?.highExposureOpen || 0}</p>
            </div>
            <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-900/20">
              <p className="text-xs text-blue-700 dark:text-blue-300">Visíveis ao Cliente</p>
              <p className="text-2xl font-bold text-blue-700 dark:text-blue-300 mt-1">{summary?.clientVisibleCount || 0}</p>
            </div>
          </div>
        </div>

        {/* Matriz 5x5 Probabilidade x Impacto */}
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
          <h3 className="text-sm font-semibold mb-2">Matriz Probabilidade × Impacto (Ativos)</h3>
          <div className="space-y-1">
            {[5, 4, 3, 2, 1].map((imp) => (
              <div key={imp} className="grid grid-cols-6 gap-1 items-center text-xs">
                <span className="text-gray-500 dark:text-gray-400 font-medium text-right pr-1">I{imp}</span>
                {[1, 2, 3, 4, 5].map((prob) => {
                  const count = summary?.matrix?.[imp - 1]?.[prob - 1] || 0
                  return (
                    <div
                      key={`${imp}-${prob}`}
                      title={`Impacto ${imp} × Probabilidade ${prob} = ${imp * prob} (${count} ativos)`}
                      className={`h-7 rounded flex items-center justify-center font-semibold ${getCellBg(prob, imp)}`}
                    >
                      {count > 0 ? count : '·'}
                    </div>
                  )
                })}
              </div>
            ))}
            <div className="grid grid-cols-6 gap-1 text-[11px] text-gray-500 dark:text-gray-400 pt-1 text-center">
              <span />
              <span>P1</span>
              <span>P2</span>
              <span>P3</span>
              <span>P4</span>
              <span>P5</span>
            </div>
          </div>
        </div>
      </div>

      {/* Filtros por Tipo */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setTypeFilter('all')}
          className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
            typeFilter === 'all'
              ? 'bg-primary-600 text-white'
              : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300'
          }`}
        >
          Todos ({items.length})
        </button>
        {RAID_TYPES.map((t) => (
          <button
            key={t.value}
            onClick={() => setTypeFilter(t.value)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
              typeFilter === t.value
                ? 'bg-primary-600 text-white'
                : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300'
            }`}
          >
            {t.label} ({summary?.byType?.[t.value] || 0})
          </button>
        ))}
      </div>

      {/* Lista de Itens */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
        {filteredItems.length === 0 ? (
          <div className="p-10 text-center text-gray-500 dark:text-gray-400">
            <CheckCircle2 className="w-10 h-10 mx-auto mb-2 opacity-50" />
            <p>Nenhum registo RAID nesta categoria.</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-200 dark:divide-gray-700">
            {filteredItems.map((item) => {
              const typeMeta = RAID_TYPES.find((t) => t.value === item.type)
              const statusMeta = RAID_STATUSES.find((s) => s.value === item.status)
              const sev = getSeverityMeta(item.score)

              return (
                <div key={item.id} className="p-4 flex flex-col md:flex-row md:items-start justify-between gap-4 hover:bg-gray-50 dark:hover:bg-gray-700/40">
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 text-xs font-semibold rounded bg-gray-100 dark:bg-gray-700 uppercase">
                        {typeMeta?.label || item.type}
                      </span>
                      <span className={`px-2 py-0.5 text-xs font-semibold rounded-full ${sev.cls}`}>
                        Score {item.score} ({sev.label})
                      </span>
                      <span className="px-2 py-0.5 text-xs rounded-full bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300">
                        {statusMeta?.label || item.status}
                      </span>
                      {item.clientVisible ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">
                          <Eye className="w-3 h-3" /> Visível ao Cliente
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded-full bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400">
                          <EyeOff className="w-3 h-3" /> Interno
                        </span>
                      )}
                    </div>
                    <h4 className="font-semibold text-gray-900 dark:text-gray-100">{item.title}</h4>
                    {item.description && (
                      <p className="text-sm text-gray-600 dark:text-gray-400">{item.description}</p>
                    )}
                    {item.mitigationPlan && (
                      <p className="text-xs text-gray-600 dark:text-gray-300 bg-gray-50 dark:bg-gray-900/40 p-2 rounded">
                        <strong>Mitigação:</strong> {item.mitigationPlan}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500 dark:text-gray-400 pt-1">
                      <span>Probabilidade: {item.probability}/5</span>
                      <span>Impacto: {item.impact}/5</span>
                      {item.dueDate && <span>Revisão: {String(item.dueDate).slice(0, 10)}</span>}
                      {item.owner?.name && <span>Responsável: {item.owner.name}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => openEdit(item)}
                      className="p-2 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300"
                      title="Editar"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(item.id)}
                      className="p-2 rounded-lg hover:bg-red-100 dark:hover:bg-red-900/30 text-red-600"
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

      {/* Modal Criar/Editar */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto border border-gray-200 dark:border-gray-700 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-500" />
                {editingItem ? 'Editar Item RAID' : 'Novo Item RAID'}
              </h3>
              <button onClick={() => setShowModal(false)} className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Tipo</label>
                  <select
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                  >
                    {RAID_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Estado</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                  >
                    {RAID_STATUSES.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Título *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Ex: Atraso na entrega do servidor de homologação"
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Descrição</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1">Probabilidade (1-5)</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={form.probability}
                    onChange={(e) => setForm({ ...form, probability: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Impacto (1-5)</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={form.impact}
                    onChange={(e) => setForm({ ...form, impact: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Data de Revisão</label>
                  <input
                    type="date"
                    value={form.dueDate}
                    onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Plano de Mitigação / Decisão</label>
                <textarea
                  rows={2}
                  value={form.mitigationPlan}
                  onChange={(e) => setForm({ ...form, mitigationPlan: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                />
              </div>

              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.clientVisible}
                  onChange={(e) => setForm({ ...form, clientVisible: e.target.checked })}
                  className="rounded border-gray-300"
                />
                <span>Partilhar este item na vista &quot;Meus Projetos&quot; do Portal Cliente</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium disabled:opacity-50"
                >
                  {saving ? 'A gravar...' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default ProjectRaidLog
