import { useState, useEffect } from 'react'
import { Check, AlertCircle, PlayCircle } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../services/api'

const STATUS_OPTIONS = [
  { value: 'novo', label: 'Novo', color: 'blue', icon: '🆕' },
  { value: 'aguardando_aprovacao', label: 'Aguardando Aprovação', color: 'amber', icon: '🕒', readOnlyOption: true },
  { value: 'em_progresso', label: 'Em Progresso', color: 'yellow', icon: '⏳' },
  { value: 'aguardando_cliente', label: 'Aguardando Cliente', color: 'purple', icon: '⏸️' },
  { value: 'resolvido', label: 'Resolvido', color: 'green', icon: '✅' },
  { value: 'fechado', label: 'Fechado', color: 'gray', icon: '🔒' },
  { value: 'cancelado', label: 'Cancelado', color: 'red', icon: '🚫', readOnlyOption: true }
]

const STATUS_COLOR_CLASSES = {
  blue: { box: 'bg-blue-100 dark:bg-blue-900/20', icon: 'text-blue-600 dark:text-blue-400' },
  amber: { box: 'bg-amber-100 dark:bg-amber-900/20', icon: 'text-amber-600 dark:text-amber-400' },
  yellow: { box: 'bg-yellow-100 dark:bg-yellow-900/20', icon: 'text-yellow-600 dark:text-yellow-400' },
  purple: { box: 'bg-purple-100 dark:bg-purple-900/20', icon: 'text-purple-600 dark:text-purple-400' },
  green: { box: 'bg-green-100 dark:bg-green-900/20', icon: 'text-green-600 dark:text-green-400' },
  gray: { box: 'bg-gray-100 dark:bg-gray-700/60', icon: 'text-gray-600 dark:text-gray-400' },
  red: { box: 'bg-red-100 dark:bg-red-900/20', icon: 'text-red-600 dark:text-red-400' }
}

const StatusManager = ({ ticketId, currentStatus, assigneeId, currentUserId, onUpdate }) => {
  const [selectedStatus, setSelectedStatus] = useState(currentStatus || 'novo')
  const [updating, setUpdating] = useState(false)

  useEffect(() => {
    setSelectedStatus(currentStatus || 'novo')
  }, [currentStatus])

  const handleStartService = async () => {
    setUpdating(true)
    try {
      const payload = { status: 'em_progresso' }
      // Auto-atribuir ao agente atual se o ticket ainda estiver sem responsável
      if (!assigneeId && currentUserId) {
        payload.assigneeId = currentUserId
      }
      await api.patch(`/tickets/${ticketId}`, payload)

      toast.success(
        !assigneeId && currentUserId
          ? 'Ticket assumido e atendimento iniciado!'
          : 'Atendimento iniciado com sucesso'
      )
      if (onUpdate) onUpdate()
    } catch (error) {
      console.error('Erro ao iniciar atendimento:', error)
      toast.error(error.response?.data?.message || error.response?.data?.error || 'Erro ao iniciar atendimento')
    } finally {
      setUpdating(false)
    }
  }

  const handleUpdate = async () => {
    if (selectedStatus === currentStatus) {
      toast.error('Selecione um status diferente')
      return
    }

    setUpdating(true)
    try {
      const payload = { status: selectedStatus }
      if (selectedStatus === 'em_progresso' && !assigneeId && currentUserId) {
        payload.assigneeId = currentUserId
      }
      await api.patch(`/tickets/${ticketId}`, payload)

      toast.success('Status atualizado com sucesso')
      if (onUpdate) onUpdate()
    } catch (error) {
      console.error('Erro ao atualizar status:', error)
      toast.error(error.response?.data?.message || error.response?.data?.error || 'Erro ao atualizar status')
    } finally {
      setUpdating(false)
    }
  }

  const getStatusColor = (status) => {
    const option = STATUS_OPTIONS.find(opt => opt.value === status)
    return STATUS_COLOR_CLASSES[option?.color] || STATUS_COLOR_CLASSES.gray
  }

  const getCurrentStatusLabel = () => {
    const option = STATUS_OPTIONS.find(opt => opt.value === currentStatus)
    return option ? `${option.icon} ${option.label}` : currentStatus
  }

  const statusColorClasses = getStatusColor(currentStatus)
  const isPendingApproval = currentStatus === 'aguardando_aprovacao'
  const isCancelled = currentStatus === 'cancelado'

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl p-4 border border-gray-200 dark:border-gray-700">
      <div className="flex items-center gap-3 mb-3">
        <div className={`w-9 h-9 rounded-lg ${statusColorClasses.box} flex items-center justify-center shrink-0`}>
          <AlertCircle className={`w-5 h-5 ${statusColorClasses.icon}`} />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-sm sm:text-base font-semibold text-gray-900 dark:text-white">
            Estado do Ticket
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
            Atual: <span className="font-medium text-gray-800 dark:text-gray-200">{getCurrentStatusLabel()}</span>
          </p>
        </div>
      </div>

      {isPendingApproval && (
        <div className="mb-3 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
          Utilize os botões <strong>Aprovar</strong> ou <strong>Rejeitar</strong> no topo do ticket para processar esta aprovação.
        </div>
      )}

      {isCancelled && (
        <div className="mb-3 p-2.5 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-300">
          Este ticket foi cancelado pelo solicitante e encontra-se encerrado.
        </div>
      )}

      {currentStatus === 'novo' && (
        <button
          type="button"
          onClick={handleStartService}
          disabled={updating}
          className="w-full bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-700 hover:to-green-700 text-white px-4 py-2.5 rounded-lg flex items-center justify-center gap-2 transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed mb-3 font-semibold text-sm"
        >
          {updating ? (
            <>
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              A iniciar...
            </>
          ) : (
            <>
              <PlayCircle className="w-4 h-4" />
              {!assigneeId ? 'Assumir e Iniciar Atendimento' : 'Iniciar Atendimento'}
            </>
          )}
        </button>
      )}

      <div className="space-y-2">
        <label className="block text-xs font-medium text-gray-700 dark:text-gray-300">
          Alterar Estado
        </label>
        <div className="flex gap-2">
          <select
            value={selectedStatus}
            disabled={isPendingApproval || isCancelled}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="flex-1 px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 focus:border-transparent disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {STATUS_OPTIONS.filter((s) => !s.readOnlyOption || s.value === currentStatus).map((status) => (
              <option key={status.value} value={status.value}>
                {status.icon} {status.label}
              </option>
            ))}
          </select>

          {selectedStatus !== currentStatus && (
            <button
              type="button"
              onClick={handleUpdate}
              disabled={updating}
              className="px-3.5 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
            >
              <Check className="w-4 h-4" />
              {updating ? '...' : 'Aplicar'}
            </button>
          )}
        </div>
      </div>

      {selectedStatus === 'aguardando_cliente' && (
        <p className="mt-2.5 text-[11px] text-purple-700 dark:text-purple-300">
          ⏸️ O relógio de SLA pausa automaticamente enquanto aguarda resposta do cliente.
        </p>
      )}
    </div>
  )
}

export default StatusManager
