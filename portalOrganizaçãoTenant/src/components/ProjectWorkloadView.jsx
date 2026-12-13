import { useEffect, useState } from 'react'
import { Users, AlertTriangle, CheckCircle2, Clock } from 'lucide-react'
import toast from 'react-hot-toast'
import { getProjectWorkload, getPortfolioWorkload } from '../services/projectService'

const STATUS_META = {
  overloaded: { label: 'Sobrecarregado', cls: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300', bar: 'bg-red-500' },
  balanced: { label: 'Ideal', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300', bar: 'bg-amber-500' },
  available: { label: 'Disponível', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300', bar: 'bg-emerald-500' },
  unassigned: { label: 'Sem Responsável', cls: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300', bar: 'bg-gray-400' }
}

const ProjectWorkloadView = ({ projectId = null, portfolio = false }) => {
  const [loading, setLoading] = useState(true)
  const [weeklyCapacityHours, setWeeklyCapacityHours] = useState(40)
  const [workload, setWorkload] = useState(null)

  const loadWorkload = async (cap = weeklyCapacityHours) => {
    setLoading(true)
    try {
      const res = portfolio
        ? await getPortfolioWorkload({ weeklyCapacityHours: cap })
        : await getProjectWorkload(projectId, { weeklyCapacityHours: cap })
      setWorkload(res.workload || null)
    } catch (error) {
      console.error('Erro ao carregar workload:', error)
      toast.error('Erro ao carregar mapa de carga por recurso')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadWorkload(weeklyCapacityHours)
  }, [projectId, portfolio, weeklyCapacityHours])

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-600" />
      </div>
    )
  }

  const summary = workload?.summary || {}
  const resources = workload?.resources || []
  const weeks = workload?.weeks || []

  return (
    <div className="space-y-5">
      {/* Header + Capacidade */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Users className="w-5 h-5 text-primary-600" />
              {portfolio ? 'Carga da Equipa (Portfólio de Projetos Ativos)' : 'Workload & Alocação por Recurso'}
            </h2>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Projeção das próximas 4 semanas com base nas horas restantes das tarefas em aberto.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs text-gray-500 dark:text-gray-400">Capacidade semanal:</label>
            <select
              value={weeklyCapacityHours}
              onChange={(e) => setWeeklyCapacityHours(Number(e.target.value))}
              className="px-2.5 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
            >
              <option value={20}>20h / sem</option>
              <option value={30}>30h / sem</option>
              <option value={40}>40h / sem</option>
              <option value={45}>45h / sem</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/50">
            <p className="text-xs text-gray-500 dark:text-gray-400">Recursos Alocados</p>
            <p className="text-2xl font-bold mt-1">{summary.totalResources || 0}</p>
          </div>
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-900/20">
            <p className="text-xs text-red-700 dark:text-red-300">Sobrecarregados (&gt;100%)</p>
            <p className="text-2xl font-bold text-red-700 dark:text-red-300 mt-1">{summary.overloadedCount || 0}</p>
          </div>
          <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20">
            <p className="text-xs text-amber-700 dark:text-amber-300">Tarefas Sem Responsável</p>
            <p className="text-2xl font-bold text-amber-700 dark:text-amber-300 mt-1">{summary.unassignedTasks || 0}</p>
          </div>
          <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-900/20">
            <p className="text-xs text-blue-700 dark:text-blue-300">Horas Remanescentes</p>
            <p className="text-2xl font-bold text-blue-700 dark:text-blue-300 mt-1">{summary.totalRemainingHours || 0}h</p>
          </div>
        </div>
      </div>

      {/* Lista de Recursos */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
        {resources.length === 0 ? (
          <div className="p-10 text-center text-gray-500 dark:text-gray-400">
            <CheckCircle2 className="w-10 h-10 mx-auto mb-2 opacity-50" />
            <p>Sem tarefas para calcular carga de trabalho.</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-200 dark:divide-gray-700">
            {resources.map((res) => {
              const meta = STATUS_META[res.status] || STATUS_META.available
              return (
                <div key={res.userId || 'unassigned'} className="p-4 space-y-3">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">{res.name}</span>
                        <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${meta.cls}`}>
                          {meta.label} ({res.utilizationPercent}%)
                        </span>
                        {res.overdueTasks > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded-full bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300">
                            <AlertTriangle className="w-3 h-3" /> {res.overdueTasks} atrasada(s)
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                        {res.activeTasks} ativas · {res.completedTasks} concluídas · {res.remainingHours}h restantes
                        {portfolio && res.projectsCount > 0 ? ` · ${res.projectsCount} projeto(s)` : ''}
                      </p>
                    </div>
                    <div className="w-full md:w-56">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-gray-500">Pico semanal</span>
                        <span className="font-semibold">{res.peakWeeklyHours}h / {res.weeklyCapacityHours}h</span>
                      </div>
                      <div className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                        <div
                          className={`h-2 rounded-full ${meta.bar}`}
                          style={{ width: `${Math.min(res.utilizationPercent, 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Breakdown 4 semanas */}
                  {weeks.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {res.weeklyBreakdown.map((wb) => (
                        <div
                          key={wb.startDate}
                          className={`p-2 rounded-lg border text-xs ${
                            wb.utilizationPercent > 100
                              ? 'border-red-300 bg-red-50/70 dark:border-red-800 dark:bg-red-900/20'
                              : 'border-gray-200 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-900/30'
                          }`}
                        >
                          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
                            <span>{wb.label}</span>
                            <Clock className="w-3 h-3" />
                          </div>
                          <div className="font-semibold mt-0.5">
                            {wb.hours}h <span className="font-normal text-gray-500">({wb.utilizationPercent}%)</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

export default ProjectWorkloadView
