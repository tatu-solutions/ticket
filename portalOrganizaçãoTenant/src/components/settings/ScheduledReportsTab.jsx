import { useEffect, useState } from 'react'
import { Mail, Plus, Trash2, Play, Clock } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../../services/api'
import { confirmDelete } from '../../utils/alerts'

const REPORT_TYPES = [
  { value: 'tickets_summary', label: 'Resumo Executivo de Tickets' },
  { value: 'sla_compliance', label: 'Cumprimento de SLA' },
  { value: 'agent_performance', label: 'Desempenho da Equipa' },
  { value: 'projects_status', label: 'Estado do Portfólio de Projetos' }
]

const FREQUENCIES = [
  { value: 'daily', label: 'Diário' },
  { value: 'weekly', label: 'Semanal' },
  { value: 'monthly', label: 'Mensal' }
]

const ScheduledReportsTab = () => {
  const [loading, setLoading] = useState(true)
  const [reports, setReports] = useState([])
  const [saving, setSaving] = useState(false)
  const [runningId, setRunningId] = useState(null)
  const [form, setForm] = useState({
    name: '',
    reportType: 'tickets_summary',
    frequency: 'weekly',
    dayOfWeek: 1,
    dayOfMonth: 1,
    sendHour: 8,
    recipients: ''
  })

  const loadReports = async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/itsm/scheduled-reports')
      setReports(data.reports || [])
    } catch {
      toast.error('Erro ao carregar relatórios agendados')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadReports()
  }, [])

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!form.name.trim() || !form.recipients.trim()) {
      toast.error('Informe nome e pelo menos um email destinatário')
      return
    }
    setSaving(true)
    try {
      await api.post('/itsm/scheduled-reports', form)
      toast.success('Relatório agendado criado!')
      setForm({
        name: '',
        reportType: 'tickets_summary',
        frequency: 'weekly',
        dayOfWeek: 1,
        dayOfMonth: 1,
        sendHour: 8,
        recipients: ''
      })
      loadReports()
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao criar agendamento')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleActive = async (report) => {
    try {
      await api.put(`/itsm/scheduled-reports/${report.id}`, { isActive: !report.isActive })
      toast.success(report.isActive ? 'Agendamento pausado' : 'Agendamento ativado')
      loadReports()
    } catch {
      toast.error('Erro ao alterar estado do agendamento')
    }
  }

  const handleRunNow = async (id) => {
    setRunningId(id)
    try {
      const { data } = await api.post(`/itsm/scheduled-reports/${id}/run-now`)
      toast.success(data.message || 'Relatório enviado com sucesso!')
      loadReports()
    } catch (error) {
      toast.error(error.response?.data?.error || 'Falha ao enviar relatório agora')
    } finally {
      setRunningId(null)
    }
  }

  const handleDelete = async (id) => {
    const confirmed = await confirmDelete('Remover agendamento?', 'Este relatório deixará de ser enviado automaticamente.')
    if (!confirmed) return
    try {
      await api.delete(`/itsm/scheduled-reports/${id}`)
      toast.success('Agendamento removido')
      loadReports()
    } catch {
      toast.error('Erro ao remover agendamento')
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreate}
        className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 space-y-4"
      >
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Mail className="w-5 h-5 text-primary-600" />
            Relatórios Executivos Agendados por Email
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Envie automaticamente indicadores de Tickets, SLA, Equipa ou Projetos para a gestão ou clientes usando o servidor de email da organização.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <input
            type="text"
            required
            placeholder="Nome (ex: Resumo Semanal Direção)"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
          />
          <select
            value={form.reportType}
            onChange={(e) => setForm({ ...form, reportType: e.target.value })}
            className="px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
          >
            {REPORT_TYPES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={form.frequency}
              onChange={(e) => setForm({ ...form, frequency: e.target.value })}
              className="px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
            >
              {FREQUENCIES.map((f) => (
                <option key={f.value} value={f.value}>{f.label}</option>
              ))}
            </select>
            <input
              type="number"
              min={0}
              max={23}
              value={form.sendHour}
              onChange={(e) => setForm({ ...form, sendHour: Number(e.target.value) })}
              title="Hora de envio (UTC)"
              placeholder="Hora"
              className="px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            required
            placeholder="Destinatários separados por vírgula (ex: diretor@empresa.com, pmo@empresa.com)"
            value={form.recipients}
            onChange={(e) => setForm({ ...form, recipients: e.target.value })}
            className="flex-1 px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
          />
          <button
            type="submit"
            disabled={saving}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'A criar...' : 'Agendar Relatório'}
          </button>
        </div>
      </form>

      {/* Lista */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-10">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
          </div>
        ) : reports.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-8">Nenhum relatório agendado ainda.</p>
        ) : (
          <div className="divide-y divide-gray-200 dark:divide-gray-700">
            {reports.map((rep) => (
              <div key={rep.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{rep.name}</span>
                    <span className="px-2 py-0.5 text-xs rounded bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300">
                      {REPORT_TYPES.find((t) => t.value === rep.reportType)?.label || rep.reportType}
                    </span>
                    <span className="px-2 py-0.5 text-xs rounded bg-gray-100 dark:bg-gray-700">
                      {FREQUENCIES.find((f) => f.value === rep.frequency)?.label || rep.frequency} · {String(rep.sendHour).padStart(2, '0')}:00
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleActive(rep)}
                      className={`px-2 py-0.5 text-xs rounded-full font-medium ${
                        rep.isActive
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300'
                          : 'bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-400'
                      }`}
                    >
                      {rep.isActive ? 'Ativo' : 'Pausado'}
                    </button>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Para: {(rep.recipients || []).join(', ')}
                  </p>
                  <p className="text-xs text-gray-500 flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5" />
                    Próximo envio: {rep.nextRunAt ? new Date(rep.nextRunAt).toLocaleString('pt-PT') : '—'}
                    {rep.lastRunAt && ` · Último: ${new Date(rep.lastRunAt).toLocaleString('pt-PT')}`}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={runningId === rep.id}
                    onClick={() => handleRunNow(rep.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {runningId === rep.id ? 'A enviar...' : 'Enviar Agora'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(rep.id)}
                    className="p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg"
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

export default ScheduledReportsTab
