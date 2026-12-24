import { useEffect, useState } from 'react'
import { Plus, Edit2, Trash2, Clock, X, Save, FileText, Timer, AlertCircle, Info } from 'lucide-react'
import api from '../services/api'
import { confirmDelete, showSuccess, showError } from '../utils/alerts'
import Modal from '../components/Modal'
import PermissionGate from '../components/PermissionGate'

const SLA_MANAGE_PERMISSIONS = ['slas.manage', 'slas.create', 'slas.update', 'settings.manage_sla']
const SLA_DELETE_PERMISSIONS = ['slas.manage', 'slas.delete', 'settings.manage_sla']

const TIME_UNITS = [
  { value: 'minutes', label: 'Minutos', multiplier: 1 },
  { value: 'hours', label: 'Horas', multiplier: 60 },
  { value: 'days', label: 'Dias (24h)', multiplier: 1440 },
]

const RESPONSE_PRESETS = [
  { label: '15m', minutes: 15 },
  { label: '30m', minutes: 30 },
  { label: '1h', minutes: 60 },
  { label: '2h', minutes: 120 },
  { label: '4h', minutes: 240 },
  { label: '8h', minutes: 480 },
]

const RESOLUTION_PRESETS = [
  { label: '2h', minutes: 120 },
  { label: '4h', minutes: 240 },
  { label: '8h', minutes: 480 },
  { label: '1d', minutes: 1440 },
  { label: '3d', minutes: 4320 },
  { label: '5d', minutes: 7200 },
]

export const splitMinutesToUnit = (totalMinutes) => {
  const mins = Math.max(1, Number(totalMinutes) || 1)
  if (mins % 1440 === 0) return { amount: mins / 1440, unit: 'days' }
  if (mins % 60 === 0) return { amount: mins / 60, unit: 'hours' }
  return { amount: mins, unit: 'minutes' }
}

export const convertUnitToMinutes = (amount, unit) => {
  const num = Number(amount)
  if (!Number.isFinite(num) || num <= 0) return 0
  const found = TIME_UNITS.find((u) => u.value === unit) || TIME_UNITS[0]
  return Math.round(num * found.multiplier)
}

export const formatSlaMinutes = (minutes) => {
  const total = Math.max(0, Math.round(Number(minutes) || 0))
  if (total === 0) return '0min'
  const days = Math.floor(total / 1440)
  const remAfterDays = total % 1440
  const hours = Math.floor(remAfterDays / 60)
  const mins = remAfterDays % 60
  const parts = []
  if (days > 0) parts.push(`${days}d`)
  if (hours > 0) parts.push(`${hours}h`)
  if (mins > 0) parts.push(`${mins}min`)
  return parts.join(' ')
}

const SLAs = () => {
  const [slas, setSlas] = useState([])
  const [priorities, setPriorities] = useState([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingSLA, setEditingSLA] = useState(null)
  const [formData, setFormData] = useState({
    name: '',
    priority: '',
    responseTimeMinutes: 60,
    resolutionTimeMinutes: 480,
  })
  const [responseInput, setResponseInput] = useState({ amount: 1, unit: 'hours' })
  const [resolutionInput, setResolutionInput] = useState({ amount: 8, unit: 'hours' })

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    await Promise.all([loadSLAs(), loadPriorities()])
  }

  const loadPriorities = async () => {
    try {
      const response = await api.get('/priorities')
      const priorityList = response.data.priorities || []
      setPriorities(priorityList)
      if (priorityList.length > 0 && !formData.priority) {
        setFormData((prev) => ({ ...prev, priority: priorityList[0].name }))
      }
    } catch (error) {
      console.error('Erro ao carregar prioridades:', error)
    }
  }

  const loadSLAs = async () => {
    try {
      const response = await api.get('/slas')
      setSlas(response.data.slas || [])
    } catch (error) {
      console.error('Erro:', error)
    } finally {
      setLoading(false)
    }
  }

  const updateResponseDuration = (amount, unit) => {
    setResponseInput({ amount, unit })
    const mins = convertUnitToMinutes(amount, unit)
    setFormData((prev) => ({ ...prev, responseTimeMinutes: mins }))
  }

  const updateResolutionDuration = (amount, unit) => {
    setResolutionInput({ amount, unit })
    const mins = convertUnitToMinutes(amount, unit)
    setFormData((prev) => ({ ...prev, resolutionTimeMinutes: mins }))
  }

  const applyResponsePreset = (minutes) => {
    const split = splitMinutesToUnit(minutes)
    setResponseInput(split)
    setFormData((prev) => ({ ...prev, responseTimeMinutes: minutes }))
  }

  const applyResolutionPreset = (minutes) => {
    const split = splitMinutesToUnit(minutes)
    setResolutionInput(split)
    setFormData((prev) => ({ ...prev, resolutionTimeMinutes: minutes }))
  }

  const resetForm = () => {
    setFormData({
      name: '',
      priority: priorities[0]?.name || '',
      responseTimeMinutes: 60,
      resolutionTimeMinutes: 480,
    })
    setResponseInput({ amount: 1, unit: 'hours' })
    setResolutionInput({ amount: 8, unit: 'hours' })
    setEditingSLA(null)
  }

  const openCreateModal = () => {
    resetForm()
    setShowModal(true)
  }

  const openEditModal = (sla) => {
    setEditingSLA(sla)
    setFormData({
      name: sla.name || '',
      priority: sla.priority || priorities[0]?.name || '',
      responseTimeMinutes: Number(sla.responseTimeMinutes) || 60,
      resolutionTimeMinutes: Number(sla.resolutionTimeMinutes) || 480,
    })
    setResponseInput(splitMinutesToUnit(sla.responseTimeMinutes || 60))
    setResolutionInput(splitMinutesToUnit(sla.resolutionTimeMinutes || 480))
    setShowModal(true)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const responseMins = Number(formData.responseTimeMinutes) || 0
    const resolutionMins = Number(formData.resolutionTimeMinutes) || 0

    if (responseMins < 1 || resolutionMins < 1) {
      showError('Tempos inválidos', 'Os tempos de resposta e resolução devem ser superiores a 0 minutos.')
      return
    }

    if (resolutionMins < responseMins) {
      showError(
        'Tempos inconsistentes',
        'O tempo de resolução não pode ser inferior ao tempo de primeira resposta.'
      )
      return
    }

    const payload = {
      name: formData.name.trim(),
      priority: formData.priority,
      responseTimeMinutes: responseMins,
      resolutionTimeMinutes: resolutionMins,
    }

    try {
      if (editingSLA) {
        await api.put(`/slas/${editingSLA.id}`, payload)
        showSuccess('Atualizado!', 'SLA atualizado com sucesso')
      } else {
        await api.post('/slas', payload)
        showSuccess('Criado!', 'SLA criado com sucesso')
      }
      setShowModal(false)
      resetForm()
      loadSLAs()
    } catch (error) {
      showError('Erro ao salvar', error.response?.data?.error || error.message)
      console.error('Erro:', error)
    }
  }

  const handleDelete = async (id) => {
    const confirmed = await confirmDelete(
      'Eliminar SLA?',
      'Esta ação não pode ser revertida!'
    )

    if (!confirmed) return

    try {
      await api.delete(`/slas/${id}`)
      showSuccess('Eliminado!', 'SLA eliminado com sucesso')
      loadSLAs()
    } catch (error) {
      showError('Erro ao eliminar', error.response?.data?.error || error.message)
      console.error('Erro:', error)
    }
  }

  const getPriorityBadge = (priorityName) => {
    const safeName = String(priorityName || '')
    const priority = priorities.find(
      (p) => p.name.toLowerCase() === safeName.toLowerCase()
    )

    const defaultColors = {
      baixa: '#10B981',
      media: '#3B82F6',
      média: '#3B82F6',
      alta: '#F59E0B',
      urgente: '#EF4444',
      crítico: '#DC2626',
      critico: '#DC2626',
    }

    const color = priority?.color || defaultColors[safeName.toLowerCase()] || '#6B7280'
    const displayName = priority?.name || safeName || 'Sem prioridade'

    return (
      <span
        className="px-2.5 py-1 text-xs font-semibold rounded-full inline-flex items-center"
        style={{
          backgroundColor: `${color}20`,
          color,
        }}
      >
        {displayName}
      </span>
    )
  }

  if (loading) {
    return (
      <div className="flex justify-center p-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white">SLAs</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1">
            Gerir tempos de primeira resposta e resolução por prioridade ou serviço do catálogo
          </p>
        </div>
        <PermissionGate permissions={SLA_MANAGE_PERMISSIONS}>
          <button
            type="button"
            onClick={openCreateModal}
            className="flex items-center justify-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-4 py-2.5 rounded-lg font-medium transition-colors"
          >
            <Plus className="w-5 h-5" />
            Novo SLA
          </button>
        </PermissionGate>
      </div>

      <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl p-4 flex items-start gap-3 text-sm text-blue-900 dark:text-blue-200">
        <Info className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
        <div>
          Pode criar <strong>múltiplos SLAs para a mesma prioridade</strong> (por exemplo, um SLA padrão e um SLA dedicado/VIP) e associá-los diretamente aos itens do Catálogo de Serviços.
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {slas.map((sla) => (
          <div
            key={sla.id}
            className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 hover:shadow-md transition-shadow"
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="min-w-0">
                <h3 className="font-semibold text-lg text-gray-900 dark:text-white mb-2 truncate">
                  {sla.name}
                </h3>
                {getPriorityBadge(sla.priority)}
              </div>
              <div className="flex gap-1 shrink-0">
                <PermissionGate permissions={SLA_MANAGE_PERMISSIONS}>
                  <button
                    type="button"
                    onClick={() => openEditModal(sla)}
                    aria-label={`Editar SLA ${sla.name}`}
                    className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 rounded-lg transition-colors"
                    title="Editar"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                </PermissionGate>
                <PermissionGate permissions={SLA_DELETE_PERMISSIONS}>
                  <button
                    type="button"
                    onClick={() => handleDelete(sla.id)}
                    aria-label={`Eliminar SLA ${sla.name}`}
                    className="p-2 hover:bg-red-50 dark:hover:bg-red-900/30 text-red-600 dark:text-red-400 rounded-lg transition-colors"
                    title="Eliminar"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </PermissionGate>
              </div>
            </div>
            <div className="space-y-2.5 text-sm pt-3 border-t border-gray-100 dark:border-gray-700">
              <div className="flex items-center justify-between">
                <span className="text-gray-600 dark:text-gray-400">1ª Resposta:</span>
                <span className="font-semibold text-gray-900 dark:text-white">
                  {formatSlaMinutes(sla.responseTimeMinutes)}
                  <span className="text-xs font-normal text-gray-400 ml-1">
                    ({sla.responseTimeMinutes} min)
                  </span>
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-600 dark:text-gray-400">Resolução:</span>
                <span className="font-semibold text-gray-900 dark:text-white">
                  {formatSlaMinutes(sla.resolutionTimeMinutes)}
                  <span className="text-xs font-normal text-gray-400 ml-1">
                    ({sla.resolutionTimeMinutes} min)
                  </span>
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {slas.length === 0 && (
        <div className="text-center py-12 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
          <Clock className="w-16 h-16 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
          <p className="text-gray-500 dark:text-gray-400 mb-4">Nenhum SLA configurado</p>
          <PermissionGate permissions={SLA_MANAGE_PERMISSIONS}>
            <button
              type="button"
              onClick={openCreateModal}
              className="bg-primary-600 hover:bg-primary-700 text-white px-6 py-2.5 rounded-lg font-medium transition-colors"
            >
              Criar Primeiro SLA
            </button>
          </PermissionGate>
        </div>
      )}

      <Modal
        isOpen={showModal}
        onClose={() => {
          setShowModal(false)
          resetForm()
        }}
      >
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-hidden">
          <div className="sticky top-0 bg-gradient-to-r from-primary-500 to-primary-600 text-white px-6 py-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold flex items-center gap-2">
                  <Clock className="w-6 h-6" />
                  {editingSLA ? 'Editar SLA' : 'Novo SLA'}
                </h2>
                <p className="text-primary-100 text-sm mt-1">
                  {editingSLA
                    ? 'Atualize os tempos de primeira resposta e resolução'
                    : 'Defina metas de atendimento em minutos, horas ou dias'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowModal(false)
                  resetForm()
                }}
                className="p-2 hover:bg-white/20 rounded-lg transition-colors"
                title="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="overflow-y-auto max-h-[calc(90vh-190px)]">
            <div className="bg-gray-50 dark:bg-gray-900 p-6">
              <form id="slaForm" onSubmit={handleSubmit} className="space-y-5">
                <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6 space-y-4">
                  <h3 className="text-base font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                    <FileText className="w-5 h-5 text-primary-500" />
                    Informações Básicas
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                        Nome do SLA *
                      </label>
                      <input
                        type="text"
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        required
                        className="w-full px-3.5 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                        placeholder="Ex: SLA Prioridade Alta - VIP"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2 flex items-center gap-1">
                        <AlertCircle className="w-4 h-4 text-gray-400" />
                        Prioridade *
                      </label>
                      <select
                        value={formData.priority}
                        onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                        required
                        className="w-full px-3.5 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      >
                        {priorities.length === 0 ? (
                          <option value="">Nenhuma prioridade disponível</option>
                        ) : (
                          priorities.map((priority) => (
                            <option key={priority.id} value={priority.name}>
                              {priority.name}
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6 space-y-6">
                  <h3 className="text-base font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                    <Timer className="w-5 h-5 text-primary-500" />
                    Tempos de Atendimento
                  </h3>

                  {/* Tempo de 1ª Resposta */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                        Tempo de Primeira Resposta *
                      </label>
                      <span className="text-xs font-medium text-primary-600 dark:text-primary-400">
                        Equivalente: {formatSlaMinutes(formData.responseTimeMinutes)} ({formData.responseTimeMinutes || 0} min)
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      <input
                        type="number"
                        min="1"
                        step="any"
                        required
                        value={responseInput.amount}
                        onChange={(e) => updateResponseDuration(e.target.value, responseInput.unit)}
                        className="col-span-2 px-3.5 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-primary-500"
                      />
                      <select
                        value={responseInput.unit}
                        onChange={(e) => updateResponseDuration(responseInput.amount, e.target.value)}
                        aria-label="Unidade do tempo de resposta"
                        className="px-3 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-primary-500"
                      >
                        {TIME_UNITS.map((u) => (
                          <option key={u.value} value={u.value}>
                            {u.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {RESPONSE_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => applyResponsePreset(preset.minutes)}
                          className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                            formData.responseTimeMinutes === preset.minutes
                              ? 'bg-primary-600 text-white border-primary-600'
                              : 'border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Tempo de Resolução */}
                  <div className="space-y-2.5 pt-4 border-t border-gray-100 dark:border-gray-700">
                    <div className="flex items-center justify-between">
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                        Tempo Máximo de Resolução *
                      </label>
                      <span className="text-xs font-medium text-primary-600 dark:text-primary-400">
                        Equivalente: {formatSlaMinutes(formData.resolutionTimeMinutes)} ({formData.resolutionTimeMinutes || 0} min)
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      <input
                        type="number"
                        min="1"
                        step="any"
                        required
                        value={resolutionInput.amount}
                        onChange={(e) => updateResolutionDuration(e.target.value, resolutionInput.unit)}
                        className="col-span-2 px-3.5 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-primary-500"
                      />
                      <select
                        value={resolutionInput.unit}
                        onChange={(e) => updateResolutionDuration(resolutionInput.amount, e.target.value)}
                        aria-label="Unidade do tempo de resolução"
                        className="px-3 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-primary-500"
                      >
                        {TIME_UNITS.map((u) => (
                          <option key={u.value} value={u.value}>
                            {u.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {RESOLUTION_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => applyResolutionPreset(preset.minutes)}
                          className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                            formData.resolutionTimeMinutes === preset.minutes
                              ? 'bg-primary-600 text-white border-primary-600'
                              : 'border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                    {formData.resolutionTimeMinutes > 0 &&
                      formData.responseTimeMinutes > 0 &&
                      formData.resolutionTimeMinutes < formData.responseTimeMinutes && (
                        <p className="text-xs text-red-600 dark:text-red-400">
                          Atenção: o tempo de resolução deve ser maior ou igual ao tempo de primeira resposta.
                        </p>
                      )}
                  </div>
                </div>
              </form>
            </div>
          </div>

          <div className="sticky bottom-0 bg-gray-50 dark:bg-gray-900 border-t border-gray-200 dark:border-gray-700 px-6 py-4">
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowModal(false)
                  resetForm()
                }}
                className="flex-1 px-5 py-2.5 border-2 border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 font-medium transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                form="slaForm"
                className="flex-1 px-5 py-2.5 bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700 text-white rounded-lg font-medium flex items-center justify-center gap-2 transition-all shadow-lg hover:shadow-xl"
              >
                <Save className="w-5 h-5" />
                {editingSLA ? 'Atualizar' : 'Criar'} SLA
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  )
}

export default SLAs
