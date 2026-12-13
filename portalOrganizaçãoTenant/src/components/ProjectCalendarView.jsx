import { useEffect, useMemo, useState } from 'react'
import { Calendar as CalendarIcon, Download, ChevronLeft, ChevronRight } from 'lucide-react'
import toast from 'react-hot-toast'
import { getProjectCalendar, downloadProjectCalendarIcs } from '../services/projectService'

const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
]

const EVENT_COLORS = {
  project: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-200',
  phase: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200',
  sprint: 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-200',
  milestone: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200 font-semibold',
  task: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
  raid: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200'
}

const ProjectCalendarView = ({ projectId, projectCode }) => {
  const [loading, setLoading] = useState(true)
  const [events, setEvents] = useState([])
  const [exporting, setExporting] = useState(false)
  const [typeFilter, setTypeFilter] = useState('all')
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      try {
        const res = await getProjectCalendar(projectId)
        setEvents(res.events || [])
      } catch (error) {
        console.error('Erro ao carregar calendário:', error)
        toast.error('Erro ao carregar calendário do projeto')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [projectId])

  const filteredEvents = useMemo(() => {
    if (typeFilter === 'all') return events
    return events.filter((e) => e.type === typeFilter)
  }, [events, typeFilter])

  const eventsByDate = useMemo(() => {
    const map = new Map()
    for (const ev of filteredEvents) {
      const key = String(ev.date || ev.startDate || '').slice(0, 10)
      if (!key) continue
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(ev)
    }
    return map
  }, [filteredEvents])

  const calendarDays = useMemo(() => {
    const year = currentMonth.getFullYear()
    const month = currentMonth.getMonth()
    const firstDay = new Date(year, month, 1)
    const lastDay = new Date(year, month + 1, 0)

    const startOffset = (firstDay.getDay() + 6) % 7 // Segunda = 0
    const days = []

    for (let i = 0; i < startOffset; i += 1) {
      days.push(null)
    }
    for (let d = 1; d <= lastDay.getDate(); d += 1) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      days.push({ day: d, iso })
    }
    return days
  }, [currentMonth])

  const handleExportIcs = async () => {
    setExporting(true)
    try {
      await downloadProjectCalendarIcs(projectId, `${projectCode || 'projeto'}.ics`)
      toast.success('Calendário .ics exportado com sucesso')
    } catch (error) {
      toast.error('Erro ao exportar ficheiro .ics')
    } finally {
      setExporting(false)
    }
  }

  const prevMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1))
  const nextMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1))

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-600" />
      </div>
    )
  }

  const todayIso = new Date().toISOString().slice(0, 10)

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <CalendarIcon className="w-5 h-5 text-primary-600" />
          <div className="flex items-center gap-2">
            <button onClick={prevMonth} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700" aria-label="Mês anterior">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <h2 className="text-base font-semibold min-w-[160px] text-center">
              {MONTH_NAMES[currentMonth.getMonth()]} {currentMonth.getFullYear()}
            </h2>
            <button onClick={nextMonth} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700" aria-label="Próximo mês">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
          >
            <option value="all">Todos os eventos ({events.length})</option>
            <option value="milestone">Marcos</option>
            <option value="task">Tarefas</option>
            <option value="phase">Fases</option>
            <option value="sprint">Sprints</option>
            <option value="raid">RAID</option>
          </select>

          <button
            onClick={handleExportIcs}
            disabled={exporting}
            className="flex items-center gap-2 px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {exporting ? 'A exportar...' : 'Exportar .ics'}
          </button>
        </div>
      </div>

      {/* Grelha Mensal */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
        <div className="grid grid-cols-7 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-700/50">
          {WEEKDAYS.map((day) => (
            <div key={day} className="py-2 text-center text-xs font-semibold text-gray-500 dark:text-gray-300">
              {day}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 divide-x divide-y divide-gray-200 dark:divide-gray-700">
          {calendarDays.map((cell, idx) => {
            if (!cell) {
              return <div key={`empty-${idx}`} className="min-h-[96px] bg-gray-50/40 dark:bg-gray-900/20" />
            }
            const dayEvents = eventsByDate.get(cell.iso) || []
            const isToday = cell.iso === todayIso
            return (
              <div key={cell.iso} className="min-h-[96px] p-1.5 flex flex-col gap-1">
                <span
                  className={`text-xs font-semibold w-6 h-6 flex items-center justify-center rounded-full ${
                    isToday ? 'bg-primary-600 text-white' : 'text-gray-700 dark:text-gray-300'
                  }`}
                >
                  {cell.day}
                </span>
                <div className="space-y-1 overflow-y-auto max-h-24">
                  {dayEvents.map((ev) => (
                    <div
                      key={ev.id}
                      title={`${ev.title} (${ev.date})`}
                      className={`px-1.5 py-0.5 rounded text-[11px] truncate ${EVENT_COLORS[ev.type] || EVENT_COLORS.task}`}
                    >
                      {ev.title}
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export default ProjectCalendarView
