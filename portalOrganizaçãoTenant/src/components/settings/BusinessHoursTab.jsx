import { useEffect, useState } from 'react'
import { Clock, Calendar, Plus, Trash2, Save, Sparkles } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../../services/api'

const WEEKDAYS = [
  { id: 0, label: 'Dom' },
  { id: 1, label: 'Seg' },
  { id: 2, label: 'Ter' },
  { id: 3, label: 'Qua' },
  { id: 4, label: 'Qui' },
  { id: 5, label: 'Sex' },
  { id: 6, label: 'Sáb' }
]

const ANGOLA_HOLIDAYS_PRESET = (year) => [
  { date: `${year}-01-01`, name: 'Dia de Ano Novo' },
  { date: `${year}-02-04`, name: 'Início da Luta Armada' },
  { date: `${year}-03-08`, name: 'Dia Internacional da Mulher' },
  { date: `${year}-04-04`, name: 'Dia da Paz e Reconciliação' },
  { date: `${year}-05-01`, name: 'Dia Internacional do Trabalhador' },
  { date: `${year}-09-17`, name: 'Dia do Herói Nacional' },
  { date: `${year}-11-02`, name: 'Dia dos Finados' },
  { date: `${year}-11-11`, name: 'Dia da Independência Nacional' },
  { date: `${year}-12-25`, name: 'Natal e Dia da Família' }
]

const BusinessHoursTab = () => {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [config, setConfig] = useState({
    start: 8,
    end: 17,
    timezone: 'Africa/Luanda',
    workDays: [1, 2, 3, 4, 5],
    holidays: []
  })
  const [newHolidayDate, setNewHolidayDate] = useState('')
  const [newHolidayName, setNewHolidayName] = useState('')

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      try {
        const { data } = await api.get('/settings/business-hours')
        if (data?.businessHours) setConfig(data.businessHours)
      } catch (error) {
        toast.error('Erro ao carregar horário comercial')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  const toggleDay = (dayId) => {
    setConfig((prev) => {
      const exists = prev.workDays.includes(dayId)
      const nextDays = exists
        ? prev.workDays.filter((d) => d !== dayId)
        : [...prev.workDays, dayId].sort((a, b) => a - b)
      return { ...prev, workDays: nextDays }
    })
  }

  const addHoliday = () => {
    if (!newHolidayDate) return
    setConfig((prev) => {
      const filtered = prev.holidays.filter((h) => h.date !== newHolidayDate)
      return {
        ...prev,
        holidays: [...filtered, { date: newHolidayDate, name: newHolidayName.trim() || 'Feriado' }]
          .sort((a, b) => a.date.localeCompare(b.date))
      }
    })
    setNewHolidayDate('')
    setNewHolidayName('')
  }

  const removeHoliday = (date) => {
    setConfig((prev) => ({
      ...prev,
      holidays: prev.holidays.filter((h) => h.date !== date)
    }))
  }

  const loadPresetAngola = () => {
    const year = new Date().getFullYear()
    const preset = ANGOLA_HOLIDAYS_PRESET(year)
    setConfig((prev) => {
      const map = new Map(prev.holidays.map((h) => [h.date, h]))
      for (const item of preset) map.set(item.date, item)
      return {
        ...prev,
        holidays: Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date))
      }
    })
    toast.success(`Feriados nacionais de Angola (${year}) carregados!`)
  }

  const handleSave = async () => {
    if (config.workDays.length === 0) {
      toast.error('Selecione pelo menos um dia útil')
      return
    }
    setSaving(true)
    try {
      const { data } = await api.put('/settings/business-hours', config)
      if (data?.businessHours) setConfig(data.businessHours)
      toast.success('Horário comercial e feriados guardados!')
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao guardar horário comercial')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Clock className="w-5 h-5 text-primary-600" />
              Calendário de Expediente & Cálculo de SLA
            </h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              O motor de SLA pausa automaticamente fora destes horários, em fins de semana e nos feriados registados abaixo.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'A guardar...' : 'Guardar Expediente'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Início do Expediente (Hora)</label>
            <input
              type="number"
              min={0}
              max={23}
              value={config.start}
              onChange={(e) => setConfig({ ...config, start: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Fim do Expediente (Hora)</label>
            <input
              type="number"
              min={1}
              max={24}
              value={config.end}
              onChange={(e) => setConfig({ ...config, end: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Fuso Horário</label>
            <select
              value={config.timezone}
              onChange={(e) => setConfig({ ...config, timezone: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm"
            >
              <option value="Africa/Luanda">Africa/Luanda (WAT, UTC+1)</option>
              <option value="Europe/Lisbon">Europe/Lisbon (WET/WEST)</option>
              <option value="America/Sao_Paulo">America/Sao_Paulo (BRT)</option>
              <option value="UTC">UTC</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium mb-2">Dias Úteis</label>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((day) => {
              const active = config.workDays.includes(day.id)
              return (
                <button
                  key={day.id}
                  type="button"
                  onClick={() => toggleDay(day.id)}
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium border transition-colors ${
                    active
                      ? 'bg-primary-600 text-white border-primary-600'
                      : 'bg-white dark:bg-gray-700 text-gray-600 dark:text-gray-300 border-gray-300 dark:border-gray-600'
                  }`}
                >
                  {day.label}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Feriados */}
      <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-semibold flex items-center gap-2">
            <Calendar className="w-5 h-5 text-amber-500" />
            Feriados & Dias Não Úteis ({config.holidays.length})
          </h3>
          <button
            type="button"
            onClick={loadPresetAngola}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 hover:bg-amber-100"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Carregar Feriados de Angola ({new Date().getFullYear()})
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="date"
            value={newHolidayDate}
            onChange={(e) => setNewHolidayDate(e.target.value)}
            className="px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
          />
          <input
            type="text"
            placeholder="Nome do feriado (ex: Independência)"
            value={newHolidayName}
            onChange={(e) => setNewHolidayName(e.target.value)}
            className="sm:col-span-2 px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
          />
          <button
            type="button"
            onClick={addHoliday}
            className="flex items-center justify-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium"
          >
            <Plus className="w-4 h-4" /> Adicionar
          </button>
        </div>

        {config.holidays.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-4">Nenhum feriado configurado.</p>
        ) : (
          <div className="divide-y divide-gray-200 dark:divide-gray-700">
            {config.holidays.map((h) => (
              <div key={h.date} className="py-2.5 flex items-center justify-between text-sm">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-gray-100 dark:bg-gray-700">{h.date}</span>
                  <span className="font-medium">{h.name}</span>
                </div>
                <button
                  type="button"
                  onClick={() => removeHoliday(h.date)}
                  className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default BusinessHoursTab
