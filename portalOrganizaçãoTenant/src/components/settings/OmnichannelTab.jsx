import { useEffect, useState } from 'react'
import {
  MessageSquare,
  Plus,
  Trash2,
  Send,
  CheckCircle2,
  AlertCircle,
  Webhook,
  Shield
} from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../../services/api'
import { confirmDelete } from '../../utils/alerts'

const CHANNEL_TYPES = [
  { value: 'slack', label: 'Slack (Incoming Webhook)', hint: 'https://hooks.slack.com/services/...' },
  { value: 'teams', label: 'Microsoft Teams (Webhook)', hint: 'https://outlook.office.com/webhook/...' },
  { value: 'whatsapp', label: 'WhatsApp Business / Gateway', hint: 'https://graph.facebook.com/v18.0/.../messages ou gateway' },
  { value: 'webhook', label: 'Webhook Genérico (JSON + HMAC)', hint: 'https://seu-sistema.com/webhooks/tdesk' }
]

const EVENT_OPTIONS = [
  { value: 'ticket.created', label: 'Novo Ticket Criado' },
  { value: 'ticket.commented', label: 'Nova Resposta em Ticket' },
  { value: 'ticket.resolved', label: 'Ticket Resolvido' },
  { value: 'sla.warning', label: 'Aviso de SLA (75% / 90%)' },
  { value: 'sla.violated', label: 'Violação de SLA (100%)' },
  { value: 'problem.created', label: 'Novo Problema ITIL' },
  { value: 'change.cab_review', label: 'Mudança (RFC) em Revisão CAB' }
]

const INITIAL_FORM = {
  name: '',
  type: 'slack',
  webhookUrl: '',
  apiToken: '',
  signingSecret: '',
  whatsappRecipient: '',
  events: ['ticket.created', 'sla.violated']
}

const OmnichannelTab = () => {
  const [loading, setLoading] = useState(true)
  const [channels, setChannels] = useState([])
  const [form, setForm] = useState(INITIAL_FORM)
  const [saving, setSaving] = useState(false)
  const [testingId, setTestingId] = useState(null)

  const loadChannels = async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/settings/omnichannel')
      setChannels(data.channels || [])
    } catch {
      toast.error('Erro ao carregar canais Omnichannel')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadChannels()
  }, [])

  const toggleEvent = (evt) => {
    setForm((prev) => ({
      ...prev,
      events: prev.events.includes(evt)
        ? prev.events.filter((e) => e !== evt)
        : [...prev.events, evt]
    }))
  }

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!form.name.trim() || !form.webhookUrl.trim()) {
      toast.error('Informe o nome e a URL do webhook')
      return
    }
    if (form.events.length === 0) {
      toast.error('Selecione pelo menos um evento para notificar')
      return
    }
    setSaving(true)
    try {
      await api.post('/settings/omnichannel', form)
      toast.success('Canal Omnichannel configurado e encriptado!')
      setForm(INITIAL_FORM)
      loadChannels()
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao guardar canal Omnichannel')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleActive = async (ch) => {
    try {
      await api.put(`/settings/omnichannel/${ch.id}`, { isActive: !ch.isActive })
      toast.success(ch.isActive ? 'Canal pausado' : 'Canal ativado')
      loadChannels()
    } catch {
      toast.error('Erro ao alterar estado do canal')
    }
  }

  const handleTest = async (id) => {
    setTestingId(id)
    try {
      const { data } = await api.post(`/settings/omnichannel/${id}/test`)
      toast.success(data.message || 'Teste enviado com sucesso!')
      loadChannels()
    } catch (error) {
      toast.error(error.response?.data?.error || 'Falha no envio de teste')
      loadChannels()
    } finally {
      setTestingId(null)
    }
  }

  const handleDelete = async (id) => {
    const confirmed = await confirmDelete('Remover canal Omnichannel?', 'Este canal deixará de receber notificações.')
    if (!confirmed) return
    try {
      await api.delete(`/settings/omnichannel/${id}`)
      toast.success('Canal removido')
      loadChannels()
    } catch {
      toast.error('Erro ao remover canal')
    }
  }

  const selectedTypeMeta = CHANNEL_TYPES.find((t) => t.value === form.type) || CHANNEL_TYPES[0]

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreate}
        className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 space-y-4"
      >
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-primary-600" />
            Canais Omnichannel da Organização (Slack, Teams, WhatsApp & Webhooks)
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Receba alertas em tempo real de Tickets, SLA, Problemas e Mudanças CAB diretamente nos seus canais corporativos. Todas as URLs e segredos são guardados encriptados (AES-256-GCM).
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Nome do Canal *</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Ex: #noc-alertas-sla"
              className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Plataforma</label>
            <select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
            >
              {CHANNEL_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">URL do Webhook / Endpoint *</label>
            <input
              type="url"
              required
              value={form.webhookUrl}
              onChange={(e) => setForm({ ...form, webhookUrl: e.target.value })}
              placeholder={selectedTypeMeta.hint}
              className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
            />
          </div>
        </div>

        {(form.type === 'whatsapp' || form.type === 'webhook') && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {form.type === 'whatsapp' && (
              <div>
                <label className="block text-xs font-medium mb-1">Número / Grupo Destino (WhatsApp)</label>
                <input
                  type="text"
                  value={form.whatsappRecipient}
                  onChange={(e) => setForm({ ...form, whatsappRecipient: e.target.value })}
                  placeholder="Ex: 244923000000"
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium mb-1">Bearer Token / API Key (Opcional)</label>
              <input
                type="password"
                value={form.apiToken}
                onChange={(e) => setForm({ ...form, apiToken: e.target.value })}
                placeholder="Token de autenticação HTTP"
                className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Segredo HMAC-SHA256 (Opcional)</label>
              <input
                type="password"
                value={form.signingSecret}
                onChange={(e) => setForm({ ...form, signingSecret: e.target.value })}
                placeholder="Assina header X-TDesk-Signature"
                className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
              />
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium mb-2">Eventos que disparam notificação neste canal</label>
          <div className="flex flex-wrap gap-2">
            {EVENT_OPTIONS.map((ev) => {
              const active = form.events.includes(ev.value)
              return (
                <button
                  key={ev.value}
                  type="button"
                  onClick={() => toggleEvent(ev.value)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    active
                      ? 'bg-primary-600 text-white border-primary-600'
                      : 'bg-white dark:bg-gray-700 text-gray-600 dark:text-gray-300 border-gray-300 dark:border-gray-600'
                  }`}
                >
                  {ev.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'A guardar...' : 'Adicionar Canal'}
          </button>
        </div>
      </form>

      {/* Lista de canais */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-10">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
          </div>
        ) : channels.length === 0 ? (
          <div className="p-10 text-center text-sm text-gray-500">
            <Webhook className="w-10 h-10 mx-auto mb-2 opacity-40" />
            <p>Nenhum canal Omnichannel configurado ainda.</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-200 dark:divide-gray-700">
            {channels.map((ch) => (
              <div key={ch.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{ch.name}</span>
                    <span className="px-2 py-0.5 text-xs uppercase rounded bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-300">
                      {ch.type}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleActive(ch)}
                      className={`px-2 py-0.5 text-xs rounded-full font-medium ${
                        ch.isActive
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300'
                          : 'bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-400'
                      }`}
                    >
                      {ch.isActive ? 'Ativo' : 'Pausado'}
                    </button>
                    {ch.hasSigningSecret && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-300">
                        <Shield className="w-3 h-3" /> HMAC
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-mono text-gray-500">{ch.maskedWebhookUrl}</p>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {(ch.events || []).map((ev) => (
                      <span key={ev} className="px-2 py-0.5 text-[11px] rounded bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300">
                        {ev}
                      </span>
                    ))}
                  </div>
                  {ch.lastSuccessAt && (
                    <p className="text-[11px] text-emerald-600 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> Último envio OK: {new Date(ch.lastSuccessAt).toLocaleString('pt-PT')}
                    </p>
                  )}
                  {ch.lastError && (
                    <p className="text-[11px] text-red-600 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" /> Último erro: {ch.lastError}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={testingId === ch.id}
                    onClick={() => handleTest(ch.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {testingId === ch.id ? 'A enviar...' : 'Testar Canal'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(ch.id)}
                    className="p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg"
                    title="Remover canal"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default OmnichannelTab
