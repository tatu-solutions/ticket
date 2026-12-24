import { useEffect, useState, useRef, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ticketService } from '../services/api'
import {
  ArrowLeft,
  Clock,
  User,
  MessageSquare,
  Send,
  Paperclip,
  Download,
  FileText,
  Eye,
  CheckCircle2,
  XCircle,
  Ban,
  AlertCircle,
  RefreshCw,
  Copy,
  Check,
  Link2,
  Loader2,
  ThumbsUp,
  ThumbsDown,
  Shield,
  PauseCircle,
  Radio
} from 'lucide-react'
import { format } from 'date-fns'
import { pt } from 'date-fns/locale'
import toast from 'react-hot-toast'
import Swal from 'sweetalert2'
import FileUpload from '../components/FileUpload'
import RichTextEditor from '../components/RichTextEditor'
import TimeTrackerReadOnly from '../components/TimeTrackerReadOnly'
import AttachmentViewer from '../components/AttachmentViewer'
import TicketResolutionPanel from '../components/TicketResolutionPanel'
import sanitizeHtml from '../utils/sanitizeHtml'
import { useSocket } from '../contexts/SocketContext'
import { usePermissions } from '../hooks/usePermissions'
import {
  extractTicketCustomFields,
  computeClientSlaSnapshot,
  formatSlaDuration,
  canClientUserApprove
} from '../utils/ticketDisplay'

const hasCommentContent = (html) => {
  if (!html || typeof html !== 'string') return false
  if (html === '<p><br></p>') return false
  if (/<img\b/i.test(html)) return true
  return html.replace(/<[^>]*>/g, '').trim().length > 0
}

const TicketProgressStepper = ({ ticket, isCancelled, isRejected }) => {
  if (!ticket) return null

  if (isCancelled || isRejected) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl px-5 py-4 border border-gray-200 dark:border-gray-700 flex items-center gap-3">
        {isRejected ? (
          <XCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
        ) : (
          <Ban className="w-5 h-5 text-slate-500 dark:text-slate-400 shrink-0" />
        )}
        <div className="text-sm">
          <span className="font-semibold text-gray-900 dark:text-white">
            {isRejected ? 'Ciclo encerrado — Solicitação Rejeitada' : 'Ciclo encerrado — Solicitação Cancelada'}
          </span>
          <span className="text-gray-500 dark:text-gray-400 ml-2">
            Este pedido não avançará para atendimento.
          </span>
        </div>
      </div>
    )
  }

  const steps = [
    ...(ticket.requiresApproval ? [{ id: 'aguardando_aprovacao', label: 'Aprovação' }] : []),
    { id: 'novo', label: 'Registado' },
    {
      id: 'em_progresso',
      label: ticket.status === 'aguardando_cliente' ? 'Aguardando Você' : 'Em Atendimento',
      isWaitingClient: ticket.status === 'aguardando_cliente'
    },
    { id: 'resolvido', label: 'Resolvido' },
    { id: 'fechado', label: 'Fechado' }
  ]

  const statusOrder = {
    aguardando_aprovacao: 0,
    novo: ticket.requiresApproval ? 1 : 0,
    em_progresso: ticket.requiresApproval ? 2 : 1,
    aguardando_cliente: ticket.requiresApproval ? 2 : 1,
    resolvido: ticket.requiresApproval ? 3 : 2,
    fechado: ticket.requiresApproval ? 4 : 3
  }
  const activeIdx = statusOrder[ticket.status] ?? 0

  return (
    <div
      className="bg-white dark:bg-gray-800 rounded-xl px-4 sm:px-6 py-4 border border-gray-200 dark:border-gray-700 overflow-x-auto"
      aria-label="Progresso do ticket"
    >
      <ol className="flex items-center justify-between min-w-[460px] gap-2">
        {steps.map((step, idx) => {
          const isCompleted = idx < activeIdx || (step.id === 'fechado' && ticket.status === 'fechado')
          const isCurrent = idx === activeIdx && ticket.status !== 'fechado'
          return (
            <li key={step.id} className="flex-1 flex items-center">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition-colors ${
                    isCompleted
                      ? 'bg-emerald-600 text-white'
                      : isCurrent
                        ? step.isWaitingClient
                          ? 'bg-orange-500 text-white ring-4 ring-orange-100 dark:ring-orange-900/40'
                          : 'bg-primary-600 text-white ring-4 ring-primary-100 dark:ring-primary-900/40'
                        : 'bg-gray-200 dark:bg-gray-700 text-gray-500 dark:text-gray-400'
                  }`}
                >
                  {isCompleted ? <Check className="w-4 h-4" /> : idx + 1}
                </div>
                <span
                  className={`text-xs sm:text-sm font-medium truncate ${
                    isCurrent
                      ? step.isWaitingClient
                        ? 'text-orange-700 dark:text-orange-300 font-semibold'
                        : 'text-primary-700 dark:text-primary-300 font-semibold'
                      : isCompleted
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-gray-500 dark:text-gray-400'
                  }`}
                >
                  {step.label}
                </span>
              </div>
              {idx < steps.length - 1 && (
                <div
                  className={`flex-1 h-0.5 mx-3 rounded ${
                    idx < activeIdx ? 'bg-emerald-500' : 'bg-gray-200 dark:bg-gray-700'
                  }`}
                />
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

const TicketDetail = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const { socket, isConnected, joinTicket, leaveTicket } = useSocket()
  const { user } = usePermissions()

  const [ticket, setTicket] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [comment, setComment] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [copiedField, setCopiedField] = useState(null)
  const [attachments, setAttachments] = useState([])
  const [commentAttachments, setCommentAttachments] = useState([])
  const [uploadResetKey, setUploadResetKey] = useState(0)
  const [viewingAttachment, setViewingAttachment] = useState(null)
  const [cancelling, setCancelling] = useState(false)
  const [approvingAction, setApprovingAction] = useState(false)
  const copyTimeoutRef = useRef(null)

  const loadTicket = useCallback(async (showLoader = false) => {
    if (showLoader) setLoading(true)
    setLoadError(null)
    try {
      const data = await ticketService.getById(id)
      setTicket(data.ticket)
    } catch (error) {
      console.error('Erro ao carregar ticket:', error)

      if (error.response?.status === 403) {
        await Swal.fire({
          icon: 'error',
          title: 'Acesso Negado',
          text: error.response.data?.message || 'Você não tem permissão para ver este ticket.',
          confirmButtonText: 'Voltar',
          confirmButtonColor: '#3B82F6'
        })
        navigate('/my-requests')
        return
      } else if (error.response?.status === 404) {
        await Swal.fire({
          icon: 'error',
          title: 'Ticket Não Encontrado',
          text: 'O ticket solicitado não foi encontrado ou foi removido.',
          confirmButtonText: 'Voltar',
          confirmButtonColor: '#3B82F6'
        })
        navigate('/my-requests')
        return
      } else {
        const errorMsg =
          error.response?.data?.error ||
          error.response?.data?.message ||
          'Não foi possível carregar os detalhes do ticket.'
        setLoadError(errorMsg)
        toast.error('Erro ao carregar ticket. Tente novamente.')
      }
    } finally {
      setLoading(false)
    }
  }, [id, navigate])

  const loadAttachments = useCallback(async () => {
    try {
      const data = await ticketService.getAttachments(id)
      setAttachments(data.attachments || [])
    } catch (error) {
      console.error('Erro ao carregar anexos:', error)
    }
  }, [id])

  useEffect(() => {
    loadTicket(true)
    loadAttachments()
  }, [id, loadTicket, loadAttachments])

  // Atualizações em tempo real via Socket.IO
  useEffect(() => {
    if (!socket || !isConnected || !id) return undefined

    joinTicket(id)

    const handleRealtimeTicketUpdate = (payload) => {
      if (payload?.ticketId && String(payload.ticketId) !== String(id)) return
      loadTicket(false)
      loadAttachments()
    }

    const handleRealtimeNewComment = (payload) => {
      if (payload?.isInternal) return
      if (payload?.ticketId && String(payload.ticketId) !== String(id)) return
      loadTicket(false)
      loadAttachments()
    }

    socket.on('ticket_updated', handleRealtimeTicketUpdate)
    socket.on('new_comment', handleRealtimeNewComment)

    return () => {
      socket.off('ticket_updated', handleRealtimeTicketUpdate)
      socket.off('new_comment', handleRealtimeNewComment)
      leaveTicket(id)
    }
  }, [socket, isConnected, id, joinTicket, leaveTicket, loadTicket, loadAttachments])

  // Atualizar título do separador do browser com número e assunto do ticket
  useEffect(() => {
    if (!ticket?.ticketNumber) return
    const shortSubject = ticket.subject ? ` — ${ticket.subject.slice(0, 60)}` : ''
    document.title = `#${ticket.ticketNumber}${shortSubject} • Portal Cliente T-Desk`
  }, [ticket?.ticketNumber, ticket?.subject])

  useEffect(() => () => {
    if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current)
  }, [])

  // Proteção contra fecho acidental com rascunho ou anexos não enviados
  const hasUnsavedDraft = hasCommentContent(comment) || commentAttachments.length > 0
  useEffect(() => {
    if (!hasUnsavedDraft) return undefined
    const handleBeforeUnload = (event) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [hasUnsavedDraft])

  const handleCopyText = async (text, field, successMessage) => {
    if (!text) return
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
      } else {
        const textarea = document.createElement('textarea')
        textarea.value = text
        textarea.style.position = 'fixed'
        textarea.style.opacity = '0'
        document.body.appendChild(textarea)
        textarea.select()
        document.execCommand('copy')
        document.body.removeChild(textarea)
      }
      setCopiedField(field)
      toast.success(successMessage, { duration: 1800 })
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current)
      copyTimeoutRef.current = setTimeout(() => setCopiedField(null), 2000)
    } catch {
      toast.error('Não foi possível copiar para a área de transferência')
    }
  }

  const handleAddComment = async (e) => {
    e?.preventDefault?.()
    if (submitting) return

    const isCommentEmpty = !hasCommentContent(comment)
    if (isCommentEmpty && commentAttachments.length === 0) {
      toast.error('Adicione uma resposta ou anexo')
      return
    }

    setSubmitting(true)
    try {
      let createdCommentId = null
      if (!isCommentEmpty) {
        const created = await ticketService.addComment(id, { content: comment, isInternal: false })
        createdCommentId = created?.comment?.id || created?.id || null
      }

      if (commentAttachments.length > 0) {
        await ticketService.uploadAttachments(id, commentAttachments, createdCommentId)
        loadAttachments()
      }

      setComment('')
      setCommentAttachments([])
      setUploadResetKey((prev) => prev + 1)
      toast.success(!isCommentEmpty ? 'Resposta adicionada' : 'Anexos adicionados')
      loadTicket()
    } catch (error) {
      console.error('Erro ao adicionar comentário:', error)
      toast.error('Erro ao adicionar resposta/anexos')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDownloadAttachment = async (attachmentId, filename) => {
    try {
      const blob = await ticketService.downloadAttachment(id, attachmentId)
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      link.click()
      window.URL.revokeObjectURL(url)
    } catch (error) {
      console.error('Erro ao fazer download:', error)
      toast.error('Erro ao fazer download do arquivo')
    }
  }

  const formatFileSize = (bytes) => {
    if (!bytes || bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i]
  }

  const handleCancelTicket = async () => {
    if (!ticket || cancelling) return
    const isDark = document.documentElement.classList.contains('dark')
    const result = await Swal.fire({
      title: 'Cancelar Solicitação?',
      text: 'Indique opcionalmente o motivo do cancelamento:',
      input: 'textarea',
      inputPlaceholder: 'Ex: Já não preciso deste serviço / pedido criado por engano...',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sim, cancelar',
      cancelButtonText: 'Manter solicitação',
      reverseButtons: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#6b7280',
      background: isDark ? '#1f2937' : '#ffffff',
      color: isDark ? '#f3f4f6' : '#111827',
    })

    if (!result.isConfirmed) return

    setCancelling(true)
    try {
      await ticketService.cancel(id, {
        reason: typeof result.value === 'string' ? result.value.trim() : ''
      })
      toast.success('Solicitação cancelada com sucesso.')
      await loadTicket()
    } catch (error) {
      toast.error(error.response?.data?.error || 'Não foi possível cancelar a solicitação.')
    } finally {
      setCancelling(false)
    }
  }

  const handleApproveTicket = async () => {
    if (!ticket || approvingAction) return
    const isDark = document.documentElement.classList.contains('dark')
    const result = await Swal.fire({
      title: `Aprovar Solicitação #${ticket.ticketNumber}?`,
      text: 'Comentário opcional de aprovação:',
      input: 'textarea',
      inputPlaceholder: 'Ex: Aprovado conforme orçamento da empresa...',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Confirmar Aprovação',
      cancelButtonText: 'Cancelar',
      reverseButtons: true,
      confirmButtonColor: '#059669',
      cancelButtonColor: '#6b7280',
      background: isDark ? '#1f2937' : '#ffffff',
      color: isDark ? '#f3f4f6' : '#111827',
    })
    if (!result.isConfirmed) return

    setApprovingAction(true)
    try {
      await ticketService.approve(id, typeof result.value === 'string' ? result.value.trim() : '')
      toast.success('Solicitação aprovada! O atendimento pode ser iniciado.')
      await loadTicket()
    } catch (error) {
      toast.error(error.response?.data?.message || error.response?.data?.error || 'Erro ao aprovar solicitação.')
    } finally {
      setApprovingAction(false)
    }
  }

  const handleRejectTicket = async () => {
    if (!ticket || approvingAction) return
    const isDark = document.documentElement.classList.contains('dark')
    const result = await Swal.fire({
      title: `Rejeitar Solicitação #${ticket.ticketNumber}?`,
      text: 'Indique o motivo da rejeição (obrigatório):',
      input: 'textarea',
      inputPlaceholder: 'Explique o motivo pelo qual esta solicitação foi recusada...',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Confirmar Rejeição',
      cancelButtonText: 'Cancelar',
      reverseButtons: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#6b7280',
      background: isDark ? '#1f2937' : '#ffffff',
      color: isDark ? '#f3f4f6' : '#111827',
      preConfirm: (val) => {
        if (!val || !val.trim()) {
          Swal.showValidationMessage('O motivo da rejeição é obrigatório.')
          return false
        }
        return val.trim()
      }
    })
    if (!result.isConfirmed) return

    setApprovingAction(true)
    try {
      await ticketService.reject(id, result.value)
      toast.success('Solicitação rejeitada.')
      await loadTicket()
    } catch (error) {
      toast.error(error.response?.data?.message || error.response?.data?.error || 'Erro ao rejeitar solicitação.')
    } finally {
      setApprovingAction(false)
    }
  }

  const getStatusBadge = (ticketOrStatus) => {
    const isObj = ticketOrStatus && typeof ticketOrStatus === 'object'
    const rawStatus = isObj ? ticketOrStatus.status : ticketOrStatus
    const isCancelled = isObj && (ticketOrStatus.metadata?.cancelledByClient || ticketOrStatus.approvalStatus === 'cancelled')
    const isRejected = isObj && ticketOrStatus.approvalStatus === 'rejected'

    const effectiveKey = isCancelled
      ? 'cancelado'
      : isRejected
        ? 'rejeitado'
        : rawStatus

    const styles = {
      novo: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
      aguardando_aprovacao: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
      em_progresso: 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300',
      aguardando_cliente: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300',
      resolvido: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300',
      fechado: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300',
      rejeitado: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
      cancelado: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300',
    }
    const labels = {
      novo: 'Novo',
      aguardando_aprovacao: 'Aguardando Aprovação',
      em_progresso: 'Em Progresso',
      aguardando_cliente: 'Aguardando Você',
      resolvido: 'Resolvido',
      fechado: 'Fechado',
      rejeitado: 'Rejeitado',
      cancelado: 'Cancelado',
    }
    return (
      <span className={`px-3 py-1 text-sm font-medium rounded-full ${styles[effectiveKey] || styles.fechado}`}>
        {labels[effectiveKey] || rawStatus}
      </span>
    )
  }

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="A carregar detalhes do ticket">
        <div className="flex flex-wrap items-center gap-4">
          <div className="w-9 h-9 rounded-lg bg-gray-200 dark:bg-gray-700" />
          <div className="space-y-2 flex-1">
            <div className="flex items-center gap-3">
              <div className="h-7 w-44 rounded-md bg-gray-200 dark:bg-gray-700" />
              <div className="h-6 w-24 rounded-full bg-gray-200 dark:bg-gray-700" />
            </div>
            <div className="h-4 w-72 rounded-md bg-gray-200 dark:bg-gray-700" />
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 space-y-3">
              <div className="h-5 w-32 rounded bg-gray-200 dark:bg-gray-700" />
              <div className="h-4 w-full rounded bg-gray-200 dark:bg-gray-700" />
              <div className="h-4 w-5/6 rounded bg-gray-200 dark:bg-gray-700" />
            </div>
          </div>
          <div className="space-y-6">
            <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 space-y-3">
              <div className="h-5 w-28 rounded bg-gray-200 dark:bg-gray-700" />
              <div className="h-4 w-full rounded bg-gray-200 dark:bg-gray-700" />
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!ticket) {
    return (
      <div className="flex items-center justify-center min-h-[320px]">
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-8 max-w-md w-full text-center space-y-4 shadow-sm">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto" />
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              {loadError ? 'Erro ao carregar ticket' : 'Ticket indisponível'}
            </h2>
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
              {loadError || 'Não foi possível obter os dados deste ticket no momento.'}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <button
              type="button"
              onClick={() => {
                loadTicket(true)
                loadAttachments()
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Tentar novamente
            </button>
            <button
              type="button"
              onClick={() => navigate('/my-requests')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg text-sm font-medium transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Voltar às solicitações
            </button>
          </div>
        </div>
      </div>
    )
  }

  const publicComments = ticket.comments?.filter((c) => !c.isInternal) || []
  const isCancelled = Boolean(ticket.metadata?.cancelledByClient) || ticket.approvalStatus === 'cancelled'
  const isRejected = ticket.approvalStatus === 'rejected'
  const isPendingApproval = !isCancelled && !isRejected && (ticket.status === 'aguardando_aprovacao' || ticket.approvalStatus === 'pending')
  const canCancel = !isCancelled && !isRejected && ['aguardando_aprovacao', 'novo'].includes(ticket.status)
  const canApproveHere = canClientUserApprove(user, ticket)

  const normalizedCustomFields = extractTicketCustomFields(ticket)
  const slaSnapshot = computeClientSlaSnapshot(ticket, ticket.sla)

  const approverDecision = ticket.metadata?.approvalDecision
  const approvedByLabel =
    (approverDecision?.decision === 'approved' && approverDecision?.actorName) ||
    ticket.approvedByUser?.name ||
    'equipa responsável'
  const rejectedByLabel =
    (approverDecision?.decision === 'rejected' && approverDecision?.actorName) ||
    ticket.rejectedByUser?.name ||
    'equipa responsável'

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={() => navigate('/my-requests')}
          className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg"
          title="Voltar às solicitações"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 mb-1.5">
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{ticket.ticketNumber}</h1>
            {getStatusBadge(ticket)}
            {isConnected && (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-full bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60"
                title="Atualizações em tempo real ativas"
              >
                <Radio className="w-3 h-3 animate-pulse" />
                Tempo real
              </span>
            )}
            <button
              type="button"
              onClick={() => handleCopyText(ticket.ticketNumber, 'number', `Número ${ticket.ticketNumber} copiado!`)}
              aria-label="Copiar número do ticket"
              title="Copiar número do ticket"
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            >
              {copiedField === 'number' ? (
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">{copiedField === 'number' ? 'Copiado' : 'Copiar #'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleCopyText(window.location.href, 'link', 'Link do ticket copiado!')}
              aria-label="Copiar link do ticket"
              title="Copiar link direto deste ticket"
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            >
              {copiedField === 'link' ? (
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Link2 className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">{copiedField === 'link' ? 'Link copiado' : 'Copiar link'}</span>
            </button>
          </div>
          <p className="text-gray-600 dark:text-gray-400">{ticket.subject}</p>
        </div>
        {canCancel && (
          <button
            type="button"
            onClick={handleCancelTicket}
            disabled={cancelling}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-red-300 dark:border-red-700 text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30 text-sm font-medium transition-colors disabled:opacity-50"
          >
            <Ban className="w-4 h-4" />
            {cancelling ? 'A cancelar...' : 'Cancelar Solicitação'}
          </button>
        )}
      </div>

      {/* Stepper Visual de Progresso */}
      <TicketProgressStepper ticket={ticket} isCancelled={isCancelled} isRejected={isRejected} />

      {/* Banners de Aprovação / Rejeição / Cancelamento */}
      {isPendingApproval && (
        <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-semibold text-amber-900 dark:text-amber-200">
                Solicitação Aguardando Aprovação
              </h2>
              <p className="text-sm text-amber-800 dark:text-amber-300 mt-0.5">
                {canApproveHere
                  ? 'Tem permissão de aprovador para esta empresa. Reveja os detalhes abaixo e aprove ou rejeite esta solicitação.'
                  : 'O seu pedido foi registado e aguarda validação do aprovador responsável antes de iniciar o atendimento.'}
              </p>
            </div>
          </div>

          {canApproveHere && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={approvingAction}
                onClick={handleApproveTicket}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors disabled:opacity-50"
              >
                <ThumbsUp className="w-4 h-4" />
                Aprovar Solicitação
              </button>
              <button
                type="button"
                disabled={approvingAction}
                onClick={handleRejectTicket}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors disabled:opacity-50"
              >
                <ThumbsDown className="w-4 h-4" />
                Rejeitar Solicitação
              </button>
            </div>
          )}
        </div>
      )}

      {ticket.approvalStatus === 'approved' && !isCancelled && (
        <div className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-xl p-5">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="font-semibold text-emerald-900 dark:text-emerald-200">
                Solicitação Aprovada
              </h2>
              <p className="text-xs text-emerald-700 dark:text-emerald-300">
                Aprovado por {approvedByLabel}
                {approverDecision?.actorType === 'client' ? ' (Portal Cliente)' : ''}
                {ticket.approvedAt ? ` em ${format(new Date(ticket.approvedAt), "dd/MM/yyyy 'às' HH:mm", { locale: pt })}` : ''}
              </p>
              {ticket.approvalComments && (
                <p className="text-sm text-emerald-800 dark:text-emerald-200 mt-2 p-3 rounded-lg bg-white/70 dark:bg-gray-900/40 border border-emerald-200/70 dark:border-emerald-800/70">
                  <strong>Comentário do aprovador:</strong> {ticket.approvalComments}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {isRejected && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-5">
          <div className="flex items-start gap-3">
            <XCircle className="w-6 h-6 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="font-semibold text-red-900 dark:text-red-200">
                Solicitação Rejeitada
              </h2>
              <p className="text-xs text-red-700 dark:text-red-300">
                Rejeitado por {rejectedByLabel}
                {approverDecision?.actorType === 'client' ? ' (Portal Cliente)' : ''}
                {ticket.rejectedAt ? ` em ${format(new Date(ticket.rejectedAt), "dd/MM/yyyy 'às' HH:mm", { locale: pt })}` : ''}
              </p>
              {ticket.rejectionReason && (
                <p className="text-sm text-red-900 dark:text-red-200 mt-2 p-3 rounded-lg bg-white/70 dark:bg-gray-900/40 border border-red-200/70 dark:border-red-800/70">
                  <strong>Motivo da rejeição:</strong> {ticket.rejectionReason}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {isCancelled && (
        <div className="bg-slate-100 dark:bg-slate-800/60 border border-slate-300 dark:border-slate-700 rounded-xl p-5">
          <div className="flex items-start gap-3">
            <Ban className="w-6 h-6 text-slate-600 dark:text-slate-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="font-semibold text-slate-900 dark:text-slate-100">
                Solicitação Cancelada
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {ticket.metadata?.cancelledBy?.name ? `Cancelada por ${ticket.metadata.cancelledBy.name}` : 'Cancelada pelo solicitante'}
                {ticket.metadata?.cancelledAt ? ` em ${format(new Date(ticket.metadata.cancelledAt), "dd/MM/yyyy 'às' HH:mm", { locale: pt })}` : ''}
              </p>
              {ticket.metadata?.cancellationReason && (
                <p className="text-sm text-slate-800 dark:text-slate-200 mt-2 p-3 rounded-lg bg-white/70 dark:bg-gray-900/40 border border-slate-200 dark:border-slate-700">
                  <strong>Motivo:</strong> {ticket.metadata.cancellationReason}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Description */}
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700">
            <h2 className="font-semibold mb-4 flex items-center gap-2 text-gray-900 dark:text-white">
              <MessageSquare className="w-5 h-5 text-primary-600" />
              Descrição
            </h2>
            <div
              className="ticket-description-view text-gray-700 dark:text-gray-300"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(ticket.description || '') }}
            />
          </div>

          {/* Safe Custom Fields Renderer */}
          {normalizedCustomFields.length > 0 && (
            <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700">
              <h2 className="font-semibold mb-4 flex items-center gap-2 text-gray-900 dark:text-white">
                <FileText className="w-5 h-5 text-primary-600" />
                Informações do Formulário
              </h2>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {normalizedCustomFields.map((field) => (
                  <div
                    key={field.key}
                    className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/40 border border-gray-100 dark:border-gray-700"
                  >
                    <dt className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      {field.label}
                    </dt>
                    <dd className="text-sm font-medium text-gray-900 dark:text-gray-100 mt-1 break-words">
                      {field.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          {/* Legacy metadata attachments fallback */}
          {ticket.metadata?.clientRequest?.attachments &&
            ticket.metadata.clientRequest.attachments.length > 0 &&
            attachments.length === 0 && (
              <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700">
                <h2 className="font-semibold mb-4 flex items-center gap-2">
                  <Paperclip className="w-5 h-5" />
                  Anexos da Solicitação ({ticket.metadata.clientRequest.attachments.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {ticket.metadata.clientRequest.attachments.map((attachment, index) => (
                    <div
                      key={index}
                      className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg border border-gray-200 dark:border-gray-700"
                    >
                      <FileText className="w-8 h-8 text-gray-400 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{attachment.name}</p>
                        <p className="text-xs text-gray-500">{formatFileSize(attachment.size)}</p>
                      </div>
                      <span className="text-xs text-gray-400">(legado)</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

          {/* Ticket Attachments */}
          {attachments.length > 0 && (
            <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700">
              <h2 className="font-semibold mb-4 flex items-center gap-2 text-gray-900 dark:text-white">
                <Paperclip className="w-5 h-5 text-primary-600" />
                Anexos ({attachments.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {attachments.map((attachment) => (
                  <div
                    key={attachment.id}
                    className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg border border-gray-200 dark:border-gray-700"
                  >
                    <FileText className="w-7 h-7 text-gray-400 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate text-gray-900 dark:text-white">{attachment.originalName}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">{formatFileSize(attachment.size)}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setViewingAttachment(attachment)}
                        className="p-2 hover:bg-gray-200 dark:hover:bg-gray-600 rounded transition-colors"
                        title="Visualizar"
                      >
                        <Eye className="w-4 h-4 text-gray-600 dark:text-gray-300" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadAttachment(attachment.id, attachment.originalName)}
                        className="p-2 hover:bg-gray-200 dark:hover:bg-gray-600 rounded transition-colors"
                        title="Download"
                      >
                        <Download className="w-4 h-4 text-gray-600 dark:text-gray-300" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Self-service Resolução, Reabertura e CSAT */}
          <TicketResolutionPanel ticket={ticket} onUpdated={loadTicket} />

          {/* Comments + Inline Comment Attachments */}
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700">
            <h2 className="font-semibold mb-4 text-gray-900 dark:text-white">
              Histórico de Respostas ({publicComments.length})
            </h2>

            <div className="space-y-4 mb-6">
              {publicComments.length === 0 ? (
                <p className="text-center text-gray-500 dark:text-gray-400 py-8">
                  Nenhuma resposta ainda. Aguarde o retorno da nossa equipa.
                </p>
              ) : (
                publicComments.map((item) => {
                  const author =
                    item.authorOrgUser || item.authorClientUser || item.authorUser || item.user || { name: 'Sistema' }
                  const authorName = author.name || 'Sistema'
                  const authorInitial = authorName.charAt(0).toUpperCase()
                  const isStaffReply = Boolean(item.authorOrgUser || item.authorType === 'organization')
                  const itemAttachments = Array.isArray(item.attachments) ? item.attachments : []

                  return (
                    <div
                      key={item.id}
                      className={`p-4 rounded-xl border ${
                        isStaffReply
                          ? 'bg-primary-50/40 dark:bg-primary-900/10 border-primary-100 dark:border-primary-900/40'
                          : 'bg-gray-50 dark:bg-gray-700/40 border-gray-200/70 dark:border-gray-700'
                      }`}
                    >
                      <div className="flex items-center gap-3 mb-3">
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center text-white font-semibold text-sm shrink-0 ${
                            isStaffReply ? 'bg-primary-600' : 'bg-slate-600'
                          }`}
                        >
                          {authorInitial}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-medium text-sm text-gray-900 dark:text-white">{authorName}</p>
                            {isStaffReply && (
                              <span className="px-2 py-0.5 text-[11px] font-medium rounded-full bg-primary-100 text-primary-700 dark:bg-primary-900/40 dark:text-primary-300">
                                Equipa de Suporte
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-500 dark:text-gray-400">
                            {format(new Date(item.createdAt), "dd/MM/yyyy 'às' HH:mm", { locale: pt })}
                          </p>
                        </div>
                      </div>

                      <div
                        className="ticket-description-view text-gray-700 dark:text-gray-300 pl-12"
                        dangerouslySetInnerHTML={{ __html: sanitizeHtml(item.content || '') }}
                      />

                      {itemAttachments.length > 0 && (
                        <div className="mt-3 pl-12 flex flex-wrap gap-2">
                          {itemAttachments.map((att) => (
                            <div
                              key={att.id}
                              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-xs"
                            >
                              <Paperclip className="w-3.5 h-3.5 text-gray-400" />
                              <span className="font-medium text-gray-700 dark:text-gray-200 max-w-[180px] truncate">
                                {att.originalName}
                              </span>
                              <button
                                type="button"
                                onClick={() => setViewingAttachment(att)}
                                className="text-primary-600 dark:text-primary-400 hover:underline"
                                title="Visualizar anexo"
                              >
                                Ver
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadAttachment(att.id, att.originalName)}
                                className="text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
                                title="Transferir anexo"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </div>

            {/* Add Comment Form */}
            {ticket.status !== 'fechado' && ticket.status !== 'resolvido' && !isRejected && !isCancelled && (
              <form onSubmit={handleAddComment} className="space-y-4 pt-4 border-t border-gray-200 dark:border-gray-700">
                <div>
                  <label className="block text-sm font-medium mb-2">
                    Adicionar Resposta
                  </label>
                  <RichTextEditor
                    value={comment}
                    onChange={setComment}
                    onSubmitShortcut={handleAddComment}
                    placeholder="Digite sua resposta ou informações adicionais...

Dica: pode colar capturas de ecrã diretamente com Ctrl+V e enviar com Ctrl+Enter."
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2">Anexos (opcional)</label>
                  <FileUpload
                    onFilesChange={setCommentAttachments}
                    maxSize={20}
                    maxFiles={5}
                    resetTrigger={uploadResetKey}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    <kbd className="px-1.5 py-0.5 text-[11px] font-mono bg-gray-100 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded">Ctrl</kbd>
                    +
                    <kbd className="px-1.5 py-0.5 text-[11px] font-mono bg-gray-100 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded">Enter</kbd>
                    {' '}para enviar •{' '}
                    <kbd className="px-1.5 py-0.5 text-[11px] font-mono bg-gray-100 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded">Ctrl</kbd>
                    +
                    <kbd className="px-1.5 py-0.5 text-[11px] font-mono bg-gray-100 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded">V</kbd>
                    {' '}para colar print
                  </p>
                  <button
                    type="submit"
                    disabled={(!hasCommentContent(comment) && commentAttachments.length === 0) || submitting}
                    className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-6 py-2 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    {submitting ? 'A enviar...' : (commentAttachments.length > 0 && !hasCommentContent(comment) ? 'Enviar Anexos' : 'Enviar Resposta')}
                  </button>
                </div>
              </form>
            )}

            {ticket.status === 'resolvido' && !isRejected && !isCancelled && (
              <div className="bg-gray-50 dark:bg-gray-700/40 border border-gray-200 dark:border-gray-700 rounded-lg p-3.5 text-center">
                <p className="text-xs text-gray-600 dark:text-gray-300">
                  Este ticket foi marcado como resolvido. Caso precise responder novamente, utilize <strong>Reabrir Ticket</strong> no painel acima.
                </p>
              </div>
            )}

            {(ticket.status === 'fechado' || isRejected || isCancelled) && (
              <div className="bg-gray-50 dark:bg-gray-700/50 rounded-lg p-4 text-center">
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  {isCancelled
                    ? 'Esta solicitação foi cancelada e não aceita mais respostas.'
                    : isRejected
                      ? 'Esta solicitação foi rejeitada e não aceita mais respostas.'
                      : 'Este ticket foi fechado e não aceita mais respostas.'}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Cartão de SLA & Prazos (consciente de pausas reais) */}
          {slaSnapshot && (
            <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold flex items-center gap-2 text-gray-900 dark:text-white">
                  <Shield className="w-5 h-5 text-primary-600" />
                  SLA &amp; Prazos
                </h3>
                {slaSnapshot.isPaused && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
                    <PauseCircle className="w-3.5 h-3.5" />
                    Pausado
                  </span>
                )}
              </div>

              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-gray-500 dark:text-gray-400">Acordo:</span>
                  <span className="font-medium text-gray-900 dark:text-white">{slaSnapshot.slaName}</span>
                </div>

                {slaSnapshot.response.targetMinutes > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-gray-500 dark:text-gray-400">1ª Resposta:</span>
                    <span
                      className={`font-medium ${
                        slaSnapshot.response.completed
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : slaSnapshot.response.breached
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-gray-900 dark:text-white'
                      }`}
                    >
                      {slaSnapshot.response.completed
                        ? 'Cumprida'
                        : `Meta ${formatSlaDuration(slaSnapshot.response.targetMinutes)}`}
                    </span>
                  </div>
                )}

                {slaSnapshot.resolution.targetMinutes > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500 dark:text-gray-400">Resolução:</span>
                      <span
                        className={`font-medium ${
                          slaSnapshot.resolution.breached
                            ? 'text-red-600 dark:text-red-400'
                            : slaSnapshot.isFinal
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-gray-900 dark:text-white'
                        }`}
                      >
                        {slaSnapshot.isFinal
                          ? (slaSnapshot.resolution.breached ? 'Excedido' : 'Dentro do prazo')
                          : slaSnapshot.resolution.breached
                            ? 'Prazo ultrapassado'
                            : `Restam ${formatSlaDuration(slaSnapshot.resolution.remainingMinutes)}`}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          slaSnapshot.tone === 'breached'
                            ? 'bg-red-500'
                            : slaSnapshot.tone === 'warning'
                              ? 'bg-amber-500'
                              : slaSnapshot.tone === 'paused'
                                ? 'bg-amber-400'
                                : 'bg-emerald-500'
                        }`}
                        style={{ width: `${slaSnapshot.resolution.percent}%` }}
                      />
                    </div>
                  </div>
                )}

                {slaSnapshot.totalPausedMinutes > 0 && (
                  <p className="text-xs text-gray-500 dark:text-gray-400 pt-1">
                    Tempo em pausa descontado: {formatSlaDuration(slaSnapshot.totalPausedMinutes)}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Service Information */}
          {(ticket.metadata?.catalogItem || ticket.catalogItem) && (
            <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700">
              <h3 className="font-semibold mb-4 flex items-center gap-2 text-gray-900 dark:text-white">
                <FileText className="w-5 h-5 text-primary-600" />
                Informações do Serviço
              </h3>
              <div className="space-y-3 text-sm">
                {ticket.metadata?.catalogItem?.typeLabel && (
                  <div>
                    <span className="text-gray-500 dark:text-gray-400">Tipo:</span>
                    <p className="font-medium text-gray-800 dark:text-gray-200">{ticket.metadata.catalogItem.typeLabel}</p>
                  </div>
                )}
                <div>
                  <span className="text-gray-500 dark:text-gray-400">Serviço:</span>
                  <p className="font-medium text-gray-800 dark:text-gray-200">
                    {ticket.metadata?.catalogItem?.name || ticket.catalogItem?.name}
                  </p>
                </div>
                {(ticket.metadata?.catalogItem?.description || ticket.catalogItem?.shortDescription) && (
                  <div>
                    <span className="text-gray-500 dark:text-gray-400">Sobre:</span>
                    <p className="text-gray-700 dark:text-gray-300 text-xs mt-1">
                      {ticket.metadata?.catalogItem?.description || ticket.catalogItem?.shortDescription}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Client Expectations */}
          {ticket.metadata?.clientRequest &&
            (ticket.metadata.clientRequest.userPriority || ticket.metadata.clientRequest.expectedResolutionTime) && (
              <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700">
                <h3 className="font-semibold mb-4 flex items-center gap-2 text-gray-900 dark:text-white">
                  <Clock className="w-5 h-5 text-primary-600" />
                  Expectativas do Cliente
                </h3>
                <div className="space-y-3 text-sm">
                  {ticket.metadata.clientRequest.userPriority && (
                    <div>
                      <span className="text-gray-500 dark:text-gray-400">Urgência:</span>
                      <p className="font-medium text-gray-700 dark:text-gray-300">
                        {ticket.metadata.clientRequest.userPriority === 'baixa' && '🟢 Baixa'}
                        {ticket.metadata.clientRequest.userPriority === 'media' && '🟡 Média'}
                        {ticket.metadata.clientRequest.userPriority === 'alta' && '🟠 Alta'}
                        {ticket.metadata.clientRequest.userPriority === 'critica' && '🔴 Crítica'}
                      </p>
                    </div>
                  )}
                  {ticket.metadata.clientRequest.expectedResolutionTime && (
                    <div>
                      <span className="text-gray-500 dark:text-gray-400">Prazo Esperado:</span>
                      <p className="font-medium text-gray-700 dark:text-gray-300">
                        {format(new Date(ticket.metadata.clientRequest.expectedResolutionTime), 'dd/MM/yyyy', { locale: pt })}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

          {/* Time Tracker (suspende polling em tickets resolvidos/fechados) */}
          <TimeTrackerReadOnly ticketId={id} ticketStatus={ticket.status} />

          {/* Info Card */}
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 space-y-4">
            <h3 className="font-semibold text-gray-900 dark:text-white">Informações</h3>

            <div className="space-y-3">
              {ticket.assignee && (
                <div className="flex items-start gap-2 text-sm">
                  <User className="w-4 h-4 text-gray-400 mt-0.5" />
                  <div>
                    <p className="text-gray-600 dark:text-gray-400">Atendente:</p>
                    <p className="font-medium text-gray-900 dark:text-white">{ticket.assignee.name}</p>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-2 text-sm">
                <Clock className="w-4 h-4 text-gray-400 mt-0.5" />
                <div>
                  <p className="text-gray-600 dark:text-gray-400">Criado em:</p>
                  <p className="font-medium text-gray-900 dark:text-white">
                    {format(new Date(ticket.createdAt), "dd/MM/yyyy 'às' HH:mm", { locale: pt })}
                  </p>
                </div>
              </div>

              {ticket.updatedAt !== ticket.createdAt && (
                <div className="flex items-start gap-2 text-sm">
                  <Clock className="w-4 h-4 text-gray-400 mt-0.5" />
                  <div>
                    <p className="text-gray-600 dark:text-gray-400">Última atualização:</p>
                    <p className="font-medium text-gray-900 dark:text-white">
                      {format(new Date(ticket.updatedAt), "dd/MM/yyyy 'às' HH:mm", { locale: pt })}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Aviso de Ação do Cliente quando Aguardando Você */}
          {ticket.status === 'aguardando_cliente' && (
            <div className="bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800 rounded-xl p-4">
              <p className="text-sm font-medium text-orange-900 dark:text-orange-200">
                Aguardando a sua resposta
              </p>
              <p className="text-xs text-orange-800 dark:text-orange-300 mt-1">
                A equipa de suporte aguarda informações adicionais suas para dar continuidade ao atendimento. O prazo de SLA encontra-se pausado até responder.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Attachment Viewer */}
      {viewingAttachment && (
        <AttachmentViewer
          attachment={viewingAttachment}
          ticketId={id}
          onDownload={handleDownloadAttachment}
          onClose={() => setViewingAttachment(null)}
        />
      )}
    </div>
  )
}

export default TicketDetail
