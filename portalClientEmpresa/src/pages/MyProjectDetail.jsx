import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Calendar,
  Download,
  Flag,
  Layers,
  ShieldAlert,
  Ticket,
  CheckCircle2,
  Clock
} from 'lucide-react'
import toast from 'react-hot-toast'
import clientProjectService from '../services/clientProjectService'

const METHODOLOGY_LABELS = {
  waterfall: 'Waterfall',
  agile: 'Ágil',
  scrum: 'Scrum',
  kanban: 'Kanban',
  hybrid: 'Híbrido'
}

const RAID_TYPE_LABELS = {
  risk: 'Risco',
  assumption: 'Premissa',
  issue: 'Impedimento',
  dependency: 'Dependência',
  decision: 'Decisão'
}

const RAID_STATUS_LABELS = {
  open: 'Aberto',
  in_progress: 'Em Curso',
  mitigated: 'Mitigado',
  resolved: 'Resolvido',
  closed: 'Fechado'
}

const TICKET_STATUS_LABELS = {
  novo: 'Novo',
  aguardando_aprovacao: 'Aguardando Aprovação',
  em_progresso: 'Em Progresso',
  aguardando_cliente: 'Aguardando Cliente',
  resolvido: 'Resolvido',
  fechado: 'Fechado',
  rejeitado: 'Rejeitado',
  cancelado: 'Cancelado'
}

const formatDatePt = (dateStr) => {
  if (!dateStr) return '—'
  const iso = String(dateStr).slice(0, 10)
  const [y, m, d] = iso.split('-')
  return y && m && d ? `${d}/${m}/${y}` : iso
}

const MyProjectDetail = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState(null)
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      try {
        const res = await clientProjectService.getById(id)
        setData(res)
      } catch (error) {
        console.error('Erro ao carregar detalhe do projeto:', error)
        toast.error('Projeto não encontrado ou sem acesso')
        navigate('/my-projects')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [id, navigate])

  const handleExportIcs = async () => {
    if (!data?.project) return
    setExporting(true)
    try {
      await clientProjectService.downloadCalendarIcs(id, `${data.project.code || 'projeto'}.ics`)
      toast.success('Calendário de marcos (.ics) exportado')
    } catch (error) {
      toast.error('Erro ao exportar calendário')
    } finally {
      setExporting(false)
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-14">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-600" />
      </div>
    )
  }

  if (!data?.project) return null

  const { project, phases = [], milestones = [], taskStats = {}, raidHighlights = [], linkedTickets = [] } = data

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            onClick={() => navigate('/my-projects')}
            className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"
            aria-label="Voltar"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="text-xs font-semibold text-primary-600 dark:text-primary-400">{project.code}</span>
              <span className="px-2 py-0.5 text-xs rounded-full bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300">
                {METHODOLOGY_LABELS[project.methodology] || project.methodology}
              </span>
              <span className="px-2 py-0.5 text-xs rounded-full bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300">
                Somente Leitura
              </span>
            </div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{project.name}</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 flex items-center gap-1.5">
              <Calendar className="w-4 h-4" />
              {formatDatePt(project.startDate)} → {formatDatePt(project.endDate)}
            </p>
          </div>
        </div>

        <button
          onClick={handleExportIcs}
          disabled={exporting}
          className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium self-start md:self-auto disabled:opacity-50"
        >
          <Download className="w-4 h-4" />
          {exporting ? 'A exportar...' : 'Exportar Marcos (.ics)'}
        </button>
      </div>

      {/* Progresso e Resumo */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold">Progresso Geral do Projeto</span>
          <span className="text-xl font-bold text-primary-600 dark:text-primary-400">{project.progress || 0}%</span>
        </div>
        <div className="w-full h-3 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
          <div className="h-3 bg-primary-600 rounded-full" style={{ width: `${Math.min(project.progress || 0, 100)}%` }} />
        </div>
        {project.description && (
          <p className="text-sm text-gray-600 dark:text-gray-300">{project.description}</p>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/50">
            <p className="text-xs text-gray-500">Total Tarefas</p>
            <p className="text-xl font-bold mt-0.5">{taskStats.total || 0}</p>
          </div>
          <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-900/20">
            <p className="text-xs text-blue-700 dark:text-blue-300">Em Curso</p>
            <p className="text-xl font-bold text-blue-700 dark:text-blue-300 mt-0.5">
              {(taskStats.inProgress || 0) + (taskStats.inReview || 0)}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-900/20">
            <p className="text-xs text-emerald-700 dark:text-emerald-300">Concluídas</p>
            <p className="text-xl font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">{taskStats.done || 0}</p>
          </div>
          <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20">
            <p className="text-xs text-amber-700 dark:text-amber-300">Marcos</p>
            <p className="text-xl font-bold text-amber-700 dark:text-amber-300 mt-0.5">{milestones.length}</p>
          </div>
        </div>
      </div>

      {/* Fases e Marcos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
          <h2 className="text-base font-semibold flex items-center gap-2 mb-4">
            <Layers className="w-5 h-5 text-primary-600" />
            Fases & Cronograma ({phases.length})
          </h2>
          {phases.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-6">Sem fases registadas.</p>
          ) : (
            <div className="space-y-3">
              {phases.map((phase) => (
                <div key={phase.id} className="p-3 rounded-lg border border-gray-200 dark:border-gray-700">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-sm">{phase.name}</span>
                    <span className="text-xs font-semibold text-primary-600">{phase.progress || 0}%</span>
                  </div>
                  <div className="w-full h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full mt-2">
                    <div className="h-1.5 bg-primary-600 rounded-full" style={{ width: `${Math.min(phase.progress || 0, 100)}%` }} />
                  </div>
                  <div className="flex justify-between text-xs text-gray-500 mt-2">
                    <span>{formatDatePt(phase.startDate)} → {formatDatePt(phase.endDate)}</span>
                    <span>{phase.completedTaskCount || 0}/{phase.taskCount || 0} tarefas</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
          <h2 className="text-base font-semibold flex items-center gap-2 mb-4">
            <Flag className="w-5 h-5 text-amber-500" />
            Marcos de Entrega ({milestones.length})
          </h2>
          {milestones.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-6">Nenhum marco definido ainda.</p>
          ) : (
            <div className="divide-y divide-gray-200 dark:divide-gray-700">
              {milestones.map((m) => (
                <div key={m.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    {m.status === 'done' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    ) : (
                      <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                    )}
                    <span className="text-sm font-medium">{m.title}</span>
                  </div>
                  <span className="text-xs text-gray-500 shrink-0">{formatDatePt(m.dueDate)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Destaques RAID partilhados & Tickets Associados */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {raidHighlights.length > 0 && (
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
            <h2 className="text-base font-semibold flex items-center gap-2 mb-4">
              <ShieldAlert className="w-5 h-5 text-amber-500" />
              Pontos de Atenção & Decisões ({raidHighlights.length})
            </h2>
            <div className="space-y-3">
              {raidHighlights.map((item) => (
                <div key={item.id} className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/40">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs uppercase font-semibold text-primary-600 dark:text-primary-400">
                      {RAID_TYPE_LABELS[item.type] || item.type}
                    </span>
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {RAID_STATUS_LABELS[item.status] || item.status}
                    </span>
                  </div>
                  <p className="font-medium text-sm mt-1">{item.title}</p>
                  {item.mitigationPlan && (
                    <p className="text-xs text-gray-600 dark:text-gray-300 mt-1">
                      <strong>Plano:</strong> {item.mitigationPlan}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className={`bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5 ${raidHighlights.length === 0 ? 'lg:col-span-2' : ''}`}>
          <h2 className="text-base font-semibold flex items-center gap-2 mb-4">
            <Ticket className="w-5 h-5 text-primary-600" />
            Tickets Relacionados ({linkedTickets.length})
          </h2>
          {linkedTickets.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-6">Sem tickets ligados a este projeto.</p>
          ) : (
            <div className="divide-y divide-gray-200 dark:divide-gray-700">
              {linkedTickets.map((t) => (
                <div
                  key={t.id}
                  onClick={() => navigate(`/tickets/${t.id}`)}
                  className="py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700/40 px-2 rounded"
                >
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-primary-600 mr-2">{t.ticketNumber}</span>
                    <span className="text-sm font-medium truncate">{t.subject}</span>
                  </div>
                  <span className="px-2 py-0.5 text-xs rounded-full bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 shrink-0">
                    {TICKET_STATUS_LABELS[t.status] || t.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default MyProjectDetail
