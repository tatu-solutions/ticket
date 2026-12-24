import { useEffect, useState } from 'react'
import { Plus, Edit2, Trash2, AlertCircle, X, Save, FileText, Palette, Hash } from 'lucide-react'
import api from '../services/api'
import toast from 'react-hot-toast'
import { confirmDelete, showSuccess, showError } from '../utils/alerts'
import Modal from '../components/Modal'
import PermissionGate from '../components/PermissionGate'

const PRIORITY_MANAGE_PERMISSIONS = [
  'priorities.manage',
  'priorities.create',
  'priorities.update',
  'settings.manage_sla',
  'settings.update',
]
const PRIORITY_DELETE_PERMISSIONS = [
  'priorities.manage',
  'priorities.delete',
  'settings.manage_sla',
  'settings.update',
]

const COLOR_OPTIONS = [
  { label: 'Verde', color: '#10B981' },
  { label: 'Azul', color: '#3B82F6' },
  { label: 'Laranja', color: '#F59E0B' },
  { label: 'Vermelho', color: '#EF4444' },
  { label: 'Vermelho Escuro', color: '#DC2626' },
  { label: 'Roxo', color: '#8B5CF6' },
  { label: 'Rosa', color: '#EC4899' },
  { label: 'Cinza', color: '#6B7280' },
]

const Priorities = () => {
  const [priorities, setPriorities] = useState([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingPriority, setEditingPriority] = useState(null)
  const [formData, setFormData] = useState({
    name: '',
    color: '#3B82F6',
    order: 0,
  })

  useEffect(() => {
    fetchPriorities()
  }, [])

  const fetchPriorities = async () => {
    try {
      const response = await api.get('/priorities')
      setPriorities(response.data.priorities || [])
    } catch (error) {
      toast.error('Erro ao carregar prioridades')
      console.error(error)
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const payload = {
      name: formData.name.trim(),
      color: formData.color || '#3B82F6',
      order: Math.max(0, Number.parseInt(formData.order, 10) || 0),
    }

    try {
      if (editingPriority) {
        await api.put(`/priorities/${editingPriority.id}`, payload)
        showSuccess('Atualizado!', 'Prioridade atualizada com sucesso')
      } else {
        await api.post('/priorities', payload)
        showSuccess('Criado!', 'Prioridade criada com sucesso')
      }

      setShowModal(false)
      resetForm()
      fetchPriorities()
    } catch (error) {
      showError('Erro ao salvar', error.response?.data?.error || error.message)
      console.error('Erro ao salvar prioridade:', error)
    }
  }

  const handleEdit = (priority) => {
    setEditingPriority(priority)
    setFormData({
      name: priority.name || '',
      color: priority.color || '#3B82F6',
      order: Number.isFinite(Number(priority.order)) ? Number(priority.order) : 0,
    })
    setShowModal(true)
  }

  const handleDelete = async (id) => {
    const confirmed = await confirmDelete(
      'Tem certeza que deseja eliminar esta prioridade?',
      'Esta ação não pode ser revertida!'
    )

    if (!confirmed) return

    try {
      await api.delete(`/priorities/${id}`)
      showSuccess('Eliminado!', 'Prioridade eliminada com sucesso')
      fetchPriorities()
    } catch (error) {
      showError('Erro ao eliminar', error.response?.data?.error || error.message)
      console.error(error)
    }
  }

  const resetForm = () => {
    setFormData({
      name: '',
      color: '#3B82F6',
      order: 0,
    })
    setEditingPriority(null)
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white">Prioridades</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1">
            Criar e gerir prioridades personalizadas para os tickets
          </p>
        </div>
        <PermissionGate permissions={PRIORITY_MANAGE_PERMISSIONS}>
          <button
            type="button"
            onClick={() => {
              resetForm()
              setShowModal(true)
            }}
            className="flex items-center justify-center gap-2 px-4 py-2.5 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors font-medium"
          >
            <Plus size={20} />
            Nova Prioridade
          </button>
        </PermissionGate>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
            <thead className="bg-gray-50 dark:bg-gray-900">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Ordem
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Nome
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Ações
                </th>
              </tr>
            </thead>
            <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
              {priorities.length === 0 ? (
                <tr>
                  <td colSpan="3" className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                    Nenhuma prioridade cadastrada
                  </td>
                </tr>
              ) : (
                priorities.map((priority) => (
                  <tr key={priority.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/40">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="text-sm font-medium text-gray-900 dark:text-white">
                        {priority.order ?? 0}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-4 h-4 rounded-full shrink-0"
                          style={{ backgroundColor: priority.color || '#3B82F6' }}
                        />
                        <span className="text-sm font-medium text-gray-900 dark:text-white">
                          {priority.name}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <div className="inline-flex items-center gap-1">
                        <PermissionGate permissions={PRIORITY_MANAGE_PERMISSIONS}>
                          <button
                            type="button"
                            onClick={() => handleEdit(priority)}
                            aria-label={`Editar prioridade ${priority.name}`}
                            className="p-2 text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-900/30 rounded-lg transition-colors"
                            title="Editar"
                          >
                            <Edit2 size={18} />
                          </button>
                        </PermissionGate>
                        <PermissionGate permissions={PRIORITY_DELETE_PERMISSIONS}>
                          <button
                            type="button"
                            onClick={() => handleDelete(priority.id)}
                            aria-label={`Eliminar prioridade ${priority.name}`}
                            className="p-2 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/30 rounded-lg transition-colors"
                            title="Eliminar"
                          >
                            <Trash2 size={18} />
                          </button>
                        </PermissionGate>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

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
                  <AlertCircle className="w-6 h-6" />
                  {editingPriority ? 'Editar Prioridade' : 'Nova Prioridade'}
                </h2>
                <p className="text-primary-100 text-sm mt-1">
                  {editingPriority
                    ? 'Atualize as informações da prioridade'
                    : 'Defina uma nova prioridade para classificação de tickets'}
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
              <form id="priorityForm" onSubmit={handleSubmit} className="space-y-5">
                <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6 space-y-4">
                  <h3 className="text-base font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                    <FileText className="w-5 h-5 text-primary-500" />
                    Informações Básicas
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                        Nome da Prioridade *
                      </label>
                      <input
                        type="text"
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        className="w-full px-3.5 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-primary-500"
                        placeholder="Ex: Alta, Média, Baixa"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2 flex items-center gap-1">
                        <Hash className="w-4 h-4 text-gray-400" />
                        Ordem
                      </label>
                      <input
                        type="number"
                        value={formData.order}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            order: Math.max(0, Number.parseInt(e.target.value, 10) || 0),
                          })
                        }
                        className="w-full px-3.5 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-primary-500"
                        placeholder="0"
                        min="0"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Quanto menor o número, mais alto surge na ordenação das listas.
                  </p>
                </div>

                <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6 space-y-4">
                  <h3 className="text-base font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                    <Palette className="w-5 h-5 text-primary-500" />
                    Aparência Visual
                  </h3>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Paleta Rápida
                    </label>
                    <div className="flex flex-wrap gap-2 mb-4">
                      {COLOR_OPTIONS.map((option) => (
                        <button
                          key={option.color}
                          type="button"
                          onClick={() => setFormData({ ...formData, color: option.color })}
                          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-all ${
                            formData.color.toLowerCase() === option.color.toLowerCase()
                              ? 'border-gray-900 dark:border-white ring-2 ring-primary-500 bg-gray-100 dark:bg-gray-700'
                              : 'border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700'
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full"
                            style={{ backgroundColor: option.color }}
                          />
                          {option.label}
                        </button>
                      ))}
                    </div>

                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Cor Personalizada *
                    </label>
                    <div className="flex items-center gap-4">
                      <input
                        type="color"
                        value={formData.color}
                        onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                        className="w-16 h-12 border-2 border-gray-300 dark:border-gray-600 rounded-lg cursor-pointer"
                        required
                      />
                      <div
                        className="flex-1 px-4 py-2.5 rounded-lg font-medium text-center text-white shadow-sm"
                        style={{ backgroundColor: formData.color }}
                      >
                        {formData.name || 'Prévia da Prioridade'}
                      </div>
                    </div>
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
                form="priorityForm"
                className="flex-1 px-5 py-2.5 bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700 text-white rounded-lg font-medium flex items-center justify-center gap-2 transition-all shadow-lg hover:shadow-xl"
              >
                <Save className="w-5 h-5" />
                {editingPriority ? 'Atualizar' : 'Criar'} Prioridade
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  )
}

export default Priorities
