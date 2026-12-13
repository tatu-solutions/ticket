import { useEffect, useState } from 'react'
import { X, PhoneCall, UserCheck } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../services/api'
import { useAuthStore } from '../store/authStore'

const AssistedTicketModal = ({ isOpen, onClose, onCreated }) => {
  const { user } = useAuthStore()
  const [clients, setClients] = useState([])
  const [clientUsers, setClientUsers] = useState([])
  const [loadingUsers, setLoadingUsers] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    clientId: '',
    onBehalfOfClientUserId: '',
    source: 'phone',
    subject: '',
    description: '',
    priority: 'media',
    type: 'incidente',
    assignToMe: true
  })

  useEffect(() => {
    if (!isOpen) return
    const loadClients = async () => {
      try {
        const { data } = await api.get('/clients-b2b', { params: { limit: 200 } })
        setClients(data.clients || data.data || [])
      } catch {
        setClients([])
      }
    }
    loadClients()
  }, [isOpen])

  useEffect(() => {
    if (!form.clientId) {
      setClientUsers([])
      return
    }
    const loadUsers = async () => {
      setLoadingUsers(true)
      try {
        const { data } = await api.get(`/clients/${form.clientId}/users`, { params: { limit: 200 } })
        setClientUsers(data.users || data.clientUsers || [])
      } catch {
        setClientUsers([])
      } finally {
        setLoadingUsers(false)
      }
    }
    loadUsers()
  }, [form.clientId])

  if (!isOpen) return null

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.onBehalfOfClientUserId) {
      toast.error('Selecione o utilizador cliente solicitante')
      return
    }
    if (form.subject.trim().length < 5 || form.description.trim().length < 10) {
      toast.error('Informe assunto (mín. 5) e descrição (mín. 10 caracteres)')
      return
    }
    setSaving(true)
    try {
      const { data } = await api.post('/tickets', {
        subject: form.subject.trim(),
        description: form.description.trim(),
        priority: form.priority,
        type: form.type,
        clientId: form.clientId,
        onBehalfOfClientUserId: form.onBehalfOfClientUserId,
        source: form.source,
        assigneeId: form.assignToMe ? user?.id : null
      })
      toast.success(`Ticket ${data.ticket?.ticketNumber || ''} aberto em nome do cliente!`)
      setForm({
        clientId: '',
        onBehalfOfClientUserId: '',
        source: 'phone',
        subject: '',
        description: '',
        priority: 'media',
        type: 'incidente',
        assignToMe: true
      })
      onCreated?.(data.ticket)
      onClose()
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao abrir ticket assistido')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold flex items-center gap-2">
            <PhoneCall className="w-5 h-5 text-primary-600" />
            Abertura Assistida (Em Nome de Cliente)
          </h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Empresa Cliente *</label>
              <select
                required
                value={form.clientId}
                onChange={(e) => setForm({ ...form, clientId: e.target.value, onBehalfOfClientUserId: '' })}
                className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
              >
                <option value="">Selecionar empresa...</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Solicitante (Utilizador Cliente) *</label>
              <select
                required
                disabled={!form.clientId || loadingUsers}
                value={form.onBehalfOfClientUserId}
                onChange={(e) => setForm({ ...form, onBehalfOfClientUserId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 disabled:opacity-60"
              >
                <option value="">{loadingUsers ? 'A carregar...' : 'Selecionar solicitante...'}</option>
                {clientUsers.map((cu) => (
                  <option key={cu.id} value={cu.id}>{cu.name} ({cu.email})</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Canal de Atendimento</label>
              <select
                value={form.source}
                onChange={(e) => setForm({ ...form, source: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
              >
                <option value="phone">Telefone</option>
                <option value="in_person">Presencial</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="chat">Chat</option>
                <option value="email">Email</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Prioridade</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
              >
                <option value="baixa">Baixa</option>
                <option value="media">Média</option>
                <option value="alta">Alta</option>
                <option value="urgente">Urgente</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Tipo</label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
              >
                <option value="incidente">Incidente</option>
                <option value="suporte">Suporte</option>
                <option value="requisicao">Requisição</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Assunto *</label>
            <input
              type="text"
              required
              minLength={5}
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              placeholder="Ex: Cliente sem acesso à VPN corporativa"
              className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Descrição do Relato *</label>
            <textarea
              rows={4}
              required
              minLength={10}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Registe os detalhes reportados pelo cliente..."
              className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
            />
          </div>

          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={form.assignToMe}
              onChange={(e) => setForm({ ...form, assignToMe: e.target.checked })}
              className="rounded border-gray-300"
            />
            <UserCheck className="w-4 h-4 text-primary-600" />
            <span>Atribuir imediatamente a mim ({user?.name})</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium disabled:opacity-50"
            >
              {saving ? 'A criar...' : 'Abrir Ticket Assistido'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default AssistedTicketModal
