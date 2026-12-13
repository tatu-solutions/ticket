import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  FolderKanban,
  Search,
  Calendar,
  Flag,
  Layers,
  ChevronRight
} from 'lucide-react'
import toast from 'react-hot-toast'
import clientProjectService from '../services/clientProjectService'

const STATUS_MAP = {
  planning: { label: 'Planeamento', cls: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200' },
  in_progress: { label: 'Em Progresso', cls: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300' },
  on_hold: { label: 'Em Espera', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300' },
  completed: { label: 'Concluído', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300' },
  cancelled: { label: 'Cancelado', cls: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300' }
}

const METHODOLOGY_MAP = {
  waterfall: 'Waterfall',
  agile: 'Agile',
  scrum: 'Scrum',
  kanban: 'Kanban',
  hybrid: 'Híbrido'
}

const formatDatePt = (dateStr) => {
  if (!dateStr) return '—'
  const iso = String(dateStr).slice(0, 10)
  const [y, m, d] = iso.split('-')
  return y && m && d ? `${d}/${m}/${y}` : iso
}

const MyProjects = () => {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [projects, setProjects] = useState([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  const loadProjects = async () => {
    setLoading(true)
    try {
      const params = {}
      if (statusFilter) params.status = statusFilter
      if (search.trim()) params.search = search.trim()
      const res = await clientProjectService.getAll(params)
      setProjects(res.projects || [])
    } catch (error) {
      console.error('Erro ao carregar projetos:', error)
      toast.error('Erro ao carregar os seus projetos')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadProjects()
  }, [statusFilter])

  const handleSearchSubmit = (e) => {
    e.preventDefault()
    loadProjects()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold flex items-center gap-2 text-gray-900 dark:text-white">
            <FolderKanban className="w-7 h-7 text-primary-600" />
            Meus Projetos
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            Acompanhe o progresso, fases, marcos e entregas dos projetos da sua organização em tempo real.
          </p>
        </div>
      </div>

      {/* Filtros */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 flex flex-col sm:flex-row gap-3">
        <form onSubmit={handleSearchSubmit} className="flex-1 relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar por nome ou código do projeto..."
            className="w-full pl-9 pr-4 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
          />
        </form>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
        >
          <option value="">Todos os Estados</option>
          <option value="planning">Planeamento</option>
          <option value="in_progress">Em Progresso</option>
          <option value="on_hold">Em Espera</option>
          <option value="completed">Concluído</option>
        </select>
      </div>

      {/* Lista */}
      {loading ? (
        <div className="flex justify-center py-14">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-600" />
        </div>
      ) : projects.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-12 text-center">
          <FolderKanban className="w-12 h-12 mx-auto text-gray-400 mb-3 opacity-60" />
          <h3 className="text-base font-semibold text-gray-800 dark:text-gray-200">
            Nenhum projeto associado encontrado
          </h3>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Quando a sua empresa tiver projetos em curso com a equipa técnica, eles aparecerão aqui.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {projects.map((project) => {
            const st = STATUS_MAP[project.status] || STATUS_MAP.planning
            return (
              <div
                key={project.id}
                onClick={() => navigate(`/my-projects/${project.id}`)}
                className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5 cursor-pointer hover:border-primary-400 dark:hover:border-primary-600 transition-all shadow-sm hover:shadow"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="text-xs font-semibold text-primary-600 dark:text-primary-400">
                        {project.code}
                      </span>
                      <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${st.cls}`}>
                        {st.label}
                      </span>
                      <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300">
                        {METHODOLOGY_MAP[project.methodology] || project.methodology}
                      </span>
                    </div>
                    <h2 className="text-lg font-bold text-gray-900 dark:text-white">{project.name}</h2>
                  </div>
                  <ChevronRight className="w-5 h-5 text-gray-400 shrink-0 mt-1" />
                </div>

                {project.description && (
                  <p className="text-sm text-gray-600 dark:text-gray-400 mt-2 line-clamp-2">
                    {project.description}
                  </p>
                )}

                {/* Progresso */}
                <div className="mt-4">
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-gray-500 dark:text-gray-400">Progresso Geral</span>
                    <span className="font-semibold text-gray-900 dark:text-white">{project.progress || 0}%</span>
                  </div>
                  <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                    <div
                      className="bg-primary-600 h-2 rounded-full transition-all"
                      style={{ width: `${Math.min(project.progress || 0, 100)}%` }}
                    />
                  </div>
                </div>

                {/* Rodapé de métricas */}
                <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-700 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500 dark:text-gray-400">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    {formatDatePt(project.startDate)} → {formatDatePt(project.endDate)}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <Layers className="w-3.5 h-3.5" />
                      {project.summary?.completedPhases || 0}/{project.summary?.totalPhases || 0} fases
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Flag className="w-3.5 h-3.5" />
                      {project.summary?.completedMilestones || 0}/{project.summary?.totalMilestones || 0} marcos
                    </span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default MyProjects
