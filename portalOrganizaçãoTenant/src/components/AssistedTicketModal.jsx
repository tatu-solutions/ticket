import { useEffect, useMemo, useState } from 'react'
import { X, PhoneCall, UserCheck, Search, Paperclip, Upload } from 'lucide-react'
import toast from 'react-hot-toast'
import api, { ticketService } from '../services/api'
import { useAuthStore } from '../store/authStore'
import CategoryTreeSelect from './CategoryTreeSelect'

const INITIAL_FORM = {
  clientId: '',
  onBehalfOfClientUserId: '',
  source: 'phone',
  subject: '',
  description: '',
  priority: 'media',
  type: 'incidente',
  catalogCategoryId: '',
  departmentId: '',
  assignToMe: true
}

const AssistedTicketModal = ({ isOpen, onClose, onCreated }) => {
  const { user } = useAuthStore()
  const [clients, setClients] = useState([])
  const [clientSearch, setClientSearch] = useState('')
  const [clientUsers, setClientUsers] = useState([])
  const [categories, setCategories] = useState([])
  const [departments, setDepartments] = useState([])
  const [attachments, setAttachments] = useState([])
  const [loadingUsers, setLoadingUsers] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState(INITIAL_FORM)

  useEffect(() => {
    if (!isOpen) return
    const loadMetadata = async () => {
      try {
        const [clientsRes, catsRes, deptsRes] = await Promise.all([
          api.get('/clients-b2b', { params: { limit: 200 } }),
          api.get('/catalog/categories').catch(() => ({ data: { categories: [] } })),
          api.get('/departments').catch(() => ({ data: { departments: [] } }))
        ])
        setClients(clientsRes.data.clients || clientsRes.data.data || [])
        setCategories(catsRes.data.categories || [])
        setDepartments(deptsRes.data.departments || [])
      } catch {
        setClients([])
      }
    }
    loadMetadata()
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, saving, onClose])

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

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase()
    if (!q) return clients
    return clients.filter((c) =>
      String(c.name || '').toLowerCase().includes(q) ||
      String(c.email || '').toLowerCase().includes(q)
    )
  }, [clients, clientSearch])

  if (!isOpen) return null

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files || [])
    const maxSize = 10 * 1024 * 1024
    const valid = files.filter((file) => {
      if (file.size > maxSize) {
        toast.error(`${file.name} excede o limite de 10MB`)
        return false
      }
      return true
    })
    setAttachments((prev) => [...prev, ...valid].slice(0, 5))
    e.target.value = ''
  }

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
        catalogCategoryId: form.catalogCategoryId || undefined,
        departmentId: form.departmentId || undefined,
        assigneeId: form.assignToMe ? user?.id : null
      })

      if (attachments.length > 0 && data.ticket?.id) {
        try {
          await ticketService.uploadAttachments(data.ticket.id, attachments)
        } catch {
          toast.error('Ticket criado, mas alguns anexos não puderam ser enviados.')
        }
      }

      toast.success(`Ticket ${data.ticket?.ticketNumber || ''} aberto em nome do cliente!`)
      setForm(INITIAL_FORM)
      setClientSearch('')
      setAttachments([])
      onCreated?.(data.ticket)
      onClose()
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao abrir ticket assistido')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={() => !saving && onClose()}
    >
      <div
        className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto border border-gray-200 dark:border-gray-700 p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold flex items-center gap-2 text-gray-900 dark:text-white">
            <PhoneCall className="w-5 h-5 text-primary-600" />
            Abertura Assistida (Em Nome de Cliente)
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Busca rápida de empresa cliente */}
          {clients.length > 8 && (
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={clientSearch}
                onChange={(e) => setClientSearch(e.target.value)}
                placeholder="Filtrar empresa cliente por nome..."
                className="w-full pl-9 pr-8 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              />
              {clientSearch && (
                <button
                  type="button"
                  onClick={() => setClientSearch('')}
                  aria-label="Limpar filtro de empresa"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Empresa Cliente *</label>
              <select
                required
                value={form.clientId}
                onChange={(e) => setForm({ ...form, clientId: e.target.value, onBehalfOfClientUserId: '' })}
                className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              >
                <option value="">Selecionar empresa ({filteredClients.length})...</option>
                {filteredClients.map((c) => (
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
                className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white disabled:opacity-60"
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
                className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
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
                className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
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
                className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              >
                <option value="incidente">Incidente</option>
                <option value="suporte">Suporte</option>
                <option value="requisicao">Requisição</option>
              </select>
            </div>
          </div>

          {/* Categoria e Departamento (opcionais) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Categoria (opcional)</label>
              <CategoryTreeSelect
                categories={categories}
                value={form.catalogCategoryId}
                onChange={(value) => setForm({ ...form, catalogCategoryId: value })}
                placeholder="Selecionar categoria..."
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Departamento (opcional)</label>
              <select
                value={form.departmentId}
                onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              >
                <option value="">Selecionar departamento...</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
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
              className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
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
              className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            />
          </div>

          {/* Anexos opcionais */}
          <div className="space-y-2">
            <label className="block text-sm font-medium">Anexos (opcional, máx. 5 ficheiros)</label>
            <label className="flex items-center justify-center gap-2 px-3 py-2.5 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg hover:border-primary-500 cursor-pointer text-xs text-gray-600 dark:text-gray-300 transition-colors">
              <Upload className="w-4 h-4 text-gray-400" />
              <span>Adicionar ficheiros ou prints (máx. 10MB cada)</span>
              <input
                type="file"
                multiple
                onChange={handleFileChange}
                className="hidden"
                accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
              />
            </label>
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {attachments.map((file, idx) => (
                  <span
                    key={`${file.name}-${idx}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200"
                  >
                    <Paperclip className="w-3 h-3" />
                    <span className="max-w-[160px] truncate">{file.name}</span>
                    <button
                      type="button"
                      onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-gray-400 hover:text-red-500"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}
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
