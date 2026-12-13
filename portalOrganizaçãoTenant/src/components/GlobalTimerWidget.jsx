import { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { Timer, Pause, Play, Square } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../services/api'

const formatElapsed = (sec) => {
  const safe = Math.max(0, Number(sec) || 0)
  const h = Math.floor(safe / 3600)
  const m = Math.floor((safe % 3600) / 60)
  const s = safe % 60
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':')
}

const GlobalTimerWidget = () => {
  const navigate = useNavigate()
  const [timer, setTimer] = useState(null)
  const [elapsed, setElapsed] = useState(0)
  const [busy, setBusy] = useState(false)

  const fetchActive = useCallback(async () => {
    try {
      const { data } = await api.get('/timers/my-active')
      if (data?.timer) {
        setTimer(data.timer)
        setElapsed(data.timer.elapsedSeconds || 0)
      } else {
        setTimer(null)
        setElapsed(0)
      }
    } catch {
      // Silencioso no header para não poluir toast
    }
  }, [])

  useEffect(() => {
    fetchActive()
    const poll = setInterval(fetchActive, 45000)
    const onRefresh = () => fetchActive()
    window.addEventListener('tdesk:timer-changed', onRefresh)
    return () => {
      clearInterval(poll)
      window.removeEventListener('tdesk:timer-changed', onRefresh)
    }
  }, [fetchActive])

  useEffect(() => {
    if (!timer || timer.status !== 'running') return undefined
    const tick = setInterval(() => {
      setElapsed((prev) => prev + 1)
    }, 1000)
    return () => clearInterval(tick)
  }, [timer])

  if (!timer) return null

  const handlePauseOrResume = async (e) => {
    e.stopPropagation()
    setBusy(true)
    try {
      if (timer.status === 'running') {
        await api.put(`/timers/${timer.id}/pause`)
        toast.success('Cronómetro pausado')
      } else {
        await api.put(`/timers/${timer.id}/resume`)
        toast.success('Cronómetro retomado')
      }
      await fetchActive()
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao alterar cronómetro')
    } finally {
      setBusy(false)
    }
  }

  const handleStop = async (e) => {
    e.stopPropagation()
    setBusy(true)
    try {
      await api.put(`/timers/${timer.id}/stop`, {})
      toast.success('Cronómetro finalizado e tempo registado')
      setTimer(null)
      setElapsed(0)
      window.dispatchEvent(new Event('tdesk:timer-changed'))
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao parar cronómetro')
    } finally {
      setBusy(false)
    }
  }

  const isRunning = timer.status === 'running'

  return (
    <div
      onClick={() => timer.ticketId && navigate(`/tickets/${timer.ticketId}`)}
      title={`Cronómetro ativo: ${timer.ticket?.ticketNumber || ''} - ${timer.ticket?.subject || ''}`}
      className={`hidden md:flex items-center gap-2 px-2.5 py-1.5 rounded-full text-xs font-medium cursor-pointer border transition-colors ${
        isRunning
          ? 'bg-emerald-50 dark:bg-emerald-900/30 border-emerald-200 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
          : 'bg-amber-50 dark:bg-amber-900/30 border-amber-200 dark:border-amber-700 text-amber-800 dark:text-amber-200'
      }`}
    >
      <Timer className={`w-3.5 h-3.5 ${isRunning ? 'animate-pulse text-emerald-600' : 'text-amber-600'}`} />
      <span className="font-mono font-semibold">{formatElapsed(elapsed)}</span>
      {timer.ticket?.ticketNumber && (
        <span className="hidden lg:inline text-[11px] opacity-80 max-w-[110px] truncate">
          {timer.ticket.ticketNumber}
        </span>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={handlePauseOrResume}
        className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10"
        title={isRunning ? 'Pausar' : 'Retomar'}
      >
        {isRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={handleStop}
        className="p-1 rounded-full hover:bg-red-500/20 text-red-600 dark:text-red-400"
        title="Parar e gravar"
      >
        <Square className="w-3 h-3" />
      </button>
    </div>
  )
}

export default GlobalTimerWidget
