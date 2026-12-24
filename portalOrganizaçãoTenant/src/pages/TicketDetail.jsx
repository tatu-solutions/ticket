import { useEffect, useState, useRef, useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ticketService } from '../services/api'
import api from '../services/api'
import {
  ArrowLeft,
  Clock,
  User,
  Building2,
  Tag,
  UserPlus,
  UserCheck,
  Paperclip,
  Download,
  Trash2,
  FileText,
  Mail,
  Phone,
  GitMerge,
  ArrowRightLeft,
  Eye,
  CheckCircle2,
  XCircle,
  ThumbsUp,
  ThumbsDown,
  ShieldAlert,
  Copy,
  Check,
  Link2,
  Lock,
  Globe,
  Loader2,
  RefreshCw,
  AlertCircle,
  Send,
  Ban,
  ClipboardList,
  Calendar,
  Layers,
  History,
  SlidersHorizontal,
  Users
} from 'lucide-react'
import { format } from 'date-fns'
import { pt } from 'date-fns/locale'
import toast from 'react-hot-toast'
import { useAuthStore } from '../store/authStore'
import { usePermissions } from '../hooks/usePermissions'
import { useSocket } from '../contexts/SocketContext'
import FileUpload from '../components/FileUpload'
import TimeTracker from '../components/TimeTracker'
import TagManager from '../components/TagManager'
import ClientHistory from '../components/ClientHistory'
import SLAIndicator from '../components/SLAIndicator'
import ActivityTimeline from '../components/ActivityTimeline'
import RelatedTickets from '../components/RelatedTickets'
import MergeTicketsModal from '../components/MergeTicketsModal'
import TransferTicketModal from '../components/TransferTicketModal'
import AssignTicketModal from '../components/AssignTicketModal'
import TicketHistoryPanel from '../components/TicketHistoryPanel'
import ResolutionStatusManager from '../components/ResolutionStatusManager'
import InternalPriorityManager from '../components/InternalPriorityManager'
import StatusManager from '../components/StatusManager'
import RichTextEditor from '../components/RichTextEditor'
import RemoteAccessButton from '../components/RemoteAccessButton'
import TicketWatchers from '../components/TicketWatchers'
import AttachmentViewer from '../components/AttachmentViewer'
import TicketProjectLinker from '../components/TicketProjectLinker'
import QuickMacroMenu from '../components/QuickMacroMenu'
import Modal from '../components/Modal'
import { confirmDelete } from '../utils/alerts'
import { sanitizeHtml } from '../utils/sanitizeHtml'
import {
  computeTicketSlaSnapshot,
  extractTicketCustomFields,
  formatEstimatedDelivery,
  getTicketPriorityMeta,
  getTicketSourceLabel,
  getTicketStatusMeta
} from '../utils/ticketDisplay'

const ORG_STAFF_ROLES = [
  'org-admin',
  'org-manager',
  'org-technician',
  'agent',
  'technician',
  'supervisor',
  'gerente',
  'agente',
  'tecnico',
  'admin-org',
  'admin'
]

const sanitizeTicketHtml = (html) => sanitizeHtml(html)

const hasCommentContent = (html) => {
  if (!html || typeof html !== 'string') return false
  if (html === '<p><br></p>') return false
  if (/<img\b/i.test(html)) return true
  return html.replace(/<[^>]*>/g, '').trim().length > 0
}

const SLA_CHIP_STYLES = {
  ok: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-800',
  warning: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-900/30 dark:text-orange-300 dark:border-orange-800',
  breached: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-300 dark:border-red-800',
  paused: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-900/30 dark:text-purple-300 dark:border-purple-800',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800',
  neutral: 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700'
}

const TicketDetail = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const { hasPermission } = usePermissions()
  const { socket, isConnected, joinTicket, leaveTicket, emitTyping } = useSocket()
  const [ticket, setTicket] = useState(null)
  const [activeViewers, setActiveViewers] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [comment, setComment] = useState('')
  const [isInternal, setIsInternal] = useState(false)
  const [postSubmitStatus, setPostSubmitStatus] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [claiming, setClaiming] = useState(false)
  const [copiedField, setCopiedField] = useState(null)
  const [attachments, setAttachments] = useState([])
  const [ticketAttachments, setTicketAttachments] = useState([])
  const [commentsAttachments, setCommentsAttachments] = useState([])
  const [commentAttachments, setCommentAttachments] = useState([])
  const [showMergeModal, setShowMergeModal] = useState(false)
  const [showTransferModal, setShowTransferModal] = useState(false)
  const [showAssignModal, setShowAssignModal] = useState(false)
  const [viewingAttachment, setViewingAttachment] = useState(null)
  const [secondaryTab, setSecondaryTab] = useState('audit') // 'audit' | 'substatus' | 'relations' | 'watchers'
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0)
  const [approvalModal, setApprovalModal] = useState({ open: false, action: 'approve', comments: '', submitting: false })
  const fileUploadRef = useRef(null)
  const copyTimeoutRef = useRef(null)

  // Permissões baseadas em RBAC (alinhadas com Onda P e aliases)
  const canAssignTicket =
    hasPermission('tickets.assign') ||
    hasPermission('tickets.assign_all') ||
    hasPermission('tickets.assign_team') ||
    hasPermission('tickets.assign_self') ||
    hasPermission('tickets.update')
  const canTransferTicket = hasPermission('tickets.transfer') || hasPermission('tickets.assign') || hasPermission('tickets.update')
  const canMergeTickets = hasPermission('tickets.merge') || hasPermission('tickets.update')
  const canApproveTicket =
    user?.role === 'org-admin' ||
    user?.role === 'admin' ||
    user?.settings?.canApprove === true ||
    hasPermission('catalog.approve') ||
    hasPermission('tickets.approve') ||
    hasPermission('catalog.manage') ||
    (Boolean(ticket?.catalogItem?.defaultApproverId) && ticket.catalogItem.defaultApproverId === user?.id)
  const canTrackTime = hasPermission('time_tracking.create') || hasPermission('time_tracking.log') || hasPermission('tickets.update')
  const canManageTags = hasPermission('tags.manage') || hasPermission('tickets.update')
  const canManageStatus = hasPermission('tickets.update')
  const canViewClientHistory = hasPermission('tickets.view') || hasPermission('tickets.read')

  useEffect(() => {
    loadTicket(true)
    loadAttachments()
  }, [id])

  // Atualizar título do separador do browser com número e assunto do ticket
  useEffect(() => {
    if (!ticket?.ticketNumber) return
    const shortSubject = ticket.subject ? ` — ${ticket.subject.slice(0, 60)}` : ''
    document.title = `#${ticket.ticketNumber}${shortSubject} • T-Desk`
  }, [ticket?.ticketNumber, ticket?.subject])

  useEffect(() => () => {
    if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current)
  }, [])

  // Proteção contra fecho acidental quando existe rascunho ou anexos por enviar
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

  // Deteção de Colisão de Agentes em tempo real via Socket.IO (Onda 10)
  useEffect(() => {
    if (!id || !socket || !isConnected) return undefined
    joinTicket(id)
    const onViewersUpdated = (payload) => {
      if (payload?.ticketId !== id) return
      const others = (payload.viewers || []).filter((v) => v.userId !== user?.id)
      setActiveViewers(others)
    }
    socket.on('ticket_viewers_updated', onViewersUpdated)
    return () => {
      emitTyping(id, false)
      leaveTicket(id)
      socket.off('ticket_viewers_updated', onViewersUpdated)
      setActiveViewers([])
    }
  }, [id, socket, isConnected, user?.id])

  useEffect(() => {
    if (!id || !isConnected) return
    const hasText = Boolean(comment && comment.trim() && comment !== '<p><br></p>')
    emitTyping(id, hasText)
  }, [comment, id, isConnected])

  const loadTicket = async (showLoader = false) => {
    if (showLoader) setLoading(true)
    setLoadError(null)
    try {
      const data = await ticketService.getById(id)
      setTicket(data.ticket)
      setHistoryRefreshKey((k) => k + 1)
    } catch (error) {
      console.error('Erro ao carregar ticket:', error)
      const message = error.response?.data?.error || error.response?.data?.message || 'Não foi possível carregar os detalhes do ticket.'
      setLoadError(message)
      toast.error('Erro ao carregar ticket. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }

  const loadAttachments = async () => {
    try {
      const data = await ticketService.getAttachments(id)
      setAttachments(data.attachments || [])
      setTicketAttachments(data.ticketAttachments || [])
      setCommentsAttachments(data.commentAttachments || [])
    } catch (error) {
      console.error('Erro ao carregar anexos:', error)
    }
  }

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

  // Ação 1-clique: Assumir Ticket
  const handleClaimTicket = async () => {
    if (claiming || !ticket || !user?.id) return
    setClaiming(true)
    try {
      const payload = { assigneeId: user.id }
      if (ticket.status === 'novo') {
        payload.status = 'em_progresso'
      }
      await ticketService.update(id, payload)
      toast.success(
        ticket.status === 'novo'
          ? 'Ticket assumido e colocado Em Progresso!'
          : 'Ticket atribuído a si com sucesso!'
      )
      await loadTicket(false)
    } catch (error) {
      toast.error(error.response?.data?.message || error.response?.data?.error || 'Não foi possível assumir este ticket')
    } finally {
      setClaiming(false)
    }
  }

  const handleAddComment = async (e) => {
    e?.preventDefault?.()
    if (submitting || !ticket) return

    const isCommentEmpty = !hasCommentContent(comment)

    if (isCommentEmpty && commentAttachments.length === 0) {
      toast.error('Adicione um comentário ou anexo')
      return
    }

    const isTicketClosed = ['fechado', 'resolvido', 'cancelado'].includes(ticket.status)
    if (isTicketClosed) {
      toast.error('Não é possível adicionar comentários em ticket concluído ou cancelado')
      return
    }

    const isAgent = ORG_STAFF_ROLES.includes(user?.role)
    const isTicketAssigned = ticket.assigneeId !== null && ticket.assigneeId !== undefined

    if (isAgent && !isTicketAssigned && !isCommentEmpty) {
      toast.error('Assuma ou atribua o ticket antes de adicionar comentários')
      return
    }

    setSubmitting(true)
    try {
      let commentId = null

      if (!isCommentEmpty) {
        const response = await ticketService.addComment(id, { content: comment, isInternal })
        commentId = response.comment?.id
      }

      if (commentAttachments.length > 0) {
        await ticketService.uploadAttachments(id, commentAttachments, commentId)
      }

      // Ação combinada "Enviar e Marcar como..." (apenas em respostas públicas quando estado escolhido difere)
      let statusChangedLabel = null
      if (!isInternal && postSubmitStatus && postSubmitStatus !== ticket.status && ticket.status !== 'aguardando_aprovacao') {
        try {
          await api.patch(`/tickets/${id}`, { status: postSubmitStatus })
          statusChangedLabel = getTicketStatusMeta(postSubmitStatus).label
        } catch (statusErr) {
          toast.error(statusErr.response?.data?.error || 'Resposta enviada, mas não foi possível alterar o estado')
        }
      }

      await loadTicket(false)
      await loadAttachments()

      setComment('')
      setIsInternal(false)
      setPostSubmitStatus('')
      setCommentAttachments([])

      if (fileUploadRef.current) {
        fileUploadRef.current.reset()
      }

      if (statusChangedLabel) {
        toast.success(`Resposta enviada e ticket marcado como "${statusChangedLabel}"`)
      } else if (!isCommentEmpty && commentAttachments.length > 0) {
        toast.success(isInternal ? 'Nota interna e anexos guardados com sucesso' : 'Resposta e anexos enviados com sucesso')
      } else if (!isCommentEmpty) {
        toast.success(isInternal ? 'Nota interna guardada com sucesso' : 'Resposta enviada com sucesso')
      } else {
        toast.success('Anexos adicionados com sucesso')
      }
    } catch (error) {
      console.error('Erro ao adicionar comentário:', error)
      const errorMsg = error.response?.data?.error || 'Erro ao adicionar comentário/anexos'
      toast.error(errorMsg)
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

  const handleDeleteAttachment = async (attachmentId) => {
    const confirmed = await confirmDelete(
      'Eliminar anexo?',
      'Tem certeza que deseja eliminar este anexo?'
    )
    if (!confirmed) return

    try {
      await ticketService.deleteAttachment(id, attachmentId)
      toast.success('Anexo eliminado')
      loadAttachments()
    } catch (error) {
      console.error('Erro ao eliminar anexo:', error)
      toast.error('Erro ao eliminar anexo')
    }
  }

  const formatFileSize = (bytes) => {
    if (!bytes) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i]
  }

  const openApprovalModal = (action) => {
    setApprovalModal({ open: true, action, comments: '', submitting: false })
  }

  const handleSubmitApproval = async () => {
    if (approvalModal.action === 'reject' && !approvalModal.comments.trim()) {
      toast.error('Por favor, informe o motivo da rejeição')
      return
    }
    setApprovalModal((prev) => ({ ...prev, submitting: true }))
    try {
      const endpoint = approvalModal.action === 'approve'
        ? `/tickets/${id}/approve`
        : `/tickets/${id}/reject`
      await api.patch(endpoint, {
        comments: approvalModal.comments.trim(),
        reason: approvalModal.comments.trim()
      })
      toast.success(
        approvalModal.action === 'approve'
          ? 'Solicitação aprovada! Ticket movido para "Novo".'
          : 'Solicitação rejeitada e ticket encerrado.'
      )
      setApprovalModal({ open: false, action: 'approve', comments: '', submitting: false })
      await loadTicket()
    } catch (error) {
      toast.error(error.response?.data?.message || error.response?.data?.error || 'Erro ao processar aprovação')
      setApprovalModal((prev) => ({ ...prev, submitting: false }))
    }
  }

  const customFieldsEntries = useMemo(() => extractTicketCustomFields(ticket), [ticket])
  const slaSnapshot = useMemo(
    () => (ticket?.sla ? computeTicketSlaSnapshot(ticket, ticket.sla) : null),
    [ticket]
  )

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="A carregar detalhes do ticket">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-9 h-9 rounded-lg bg-gray-200 dark:bg-gray-700" />
            <div className="space-y-2">
              <div className="h-7 w-48 rounded-md bg-gray-200 dark:bg-gray-700" />
              <div className="h-4 w-72 rounded-md bg-gray-200 dark:bg-gray-700" />
            </div>
          </div>
          <div className="flex gap-2">
            <div className="h-9 w-24 rounded-lg bg-gray-200 dark:bg-gray-700" />
            <div className="h-9 w-24 rounded-lg bg-gray-200 dark:bg-gray-700" />
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 space-y-3">
              <div className="h-5 w-32 rounded bg-gray-200 dark:bg-gray-700" />
              <div className="h-4 w-full rounded bg-gray-200 dark:bg-gray-700" />
              <div className="h-4 w-5/6 rounded bg-gray-200 dark:bg-gray-700" />
              <div className="h-4 w-2/3 rounded bg-gray-200 dark:bg-gray-700" />
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 space-y-4">
              <div className="h-5 w-40 rounded bg-gray-200 dark:bg-gray-700" />
              <div className="h-24 w-full rounded-lg bg-gray-200 dark:bg-gray-700" />
              <div className="h-36 w-full rounded-lg bg-gray-200 dark:bg-gray-700" />
            </div>
          </div>
          <div className="space-y-6">
            <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 space-y-3">
              <div className="h-5 w-28 rounded bg-gray-200 dark:bg-gray-700" />
              <div className="h-4 w-full rounded bg-gray-200 dark:bg-gray-700" />
              <div className="h-4 w-4/5 rounded bg-gray-200 dark:bg-gray-700" />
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
              {loadError ? 'Erro ao carregar ticket' : 'Ticket não encontrado'}
            </h2>
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
              {loadError || 'O ticket solicitado não foi encontrado ou não está disponível no momento.'}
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
              onClick={() => navigate('/tickets')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg text-sm font-medium transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Voltar aos tickets
            </button>
          </div>
        </div>
      </div>
    )
  }

  const isTicketClosed = ['fechado', 'resolvido', 'cancelado'].includes(ticket.status)
  const isPendingApproval = ticket.status === 'aguardando_aprovacao'
  const isTicketAssigned = ticket.assigneeId !== null && ticket.assigneeId !== undefined
  const isAssignedToMe = Boolean(user?.id && ticket.assigneeId === user.id)
  const isAgent = ORG_STAFF_ROLES.includes(user?.role)

  const statusMeta = getTicketStatusMeta(ticket.status)
  const effectivePriority = ticket.internalPriority || ticket.priority
  const priorityMeta = getTicketPriorityMeta(effectivePriority)
  const categoryName = ticket.catalogCategory?.name || ticket.category?.name
  const catalogMeta = ticket.catalogItem || ticket.metadata?.catalogItem || null
  const estimatedDeliveryLabel = formatEstimatedDelivery(catalogMeta?.estimatedDeliveryTime)
  const expectedDate = ticket.dueDate || ticket.metadata?.clientRequest?.expectedResolutionTime
  const hasServiceDetailsCard = Boolean(
    catalogMeta || customFieldsEntries.length > 0 || expectedDate
  )

  // Aprovação polimórfica (Org + Cliente)
  const approvalDecision = ticket.metadata?.approvalDecision || null
  const approverDisplayName =
    ticket.approvedByUser?.name ||
    (approvalDecision?.decision === 'approved' ? approvalDecision.actorName : null)
  const rejectorDisplayName =
    ticket.rejectedByUser?.name ||
    (approvalDecision?.decision === 'rejected' ? approvalDecision.actorName : null)

  return (
    <div className="space-y-6">
      {/* Cockpit Header (acima da dobra com status, prioridade, SLA, canal e Assumir 1-clique) */}
      <div className="bg-white dark:bg-gray-800 rounded-xl p-4 sm:p-5 border border-gray-200 dark:border-gray-700 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg shrink-0 mt-0.5"
              title="Voltar"
              aria-label="Voltar"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">
                  {ticket.ticketNumber}
                </h1>
                <span className={`px-2.5 py-0.5 text-xs font-semibold rounded-full ${statusMeta.badgeClass}`}>
                  {statusMeta.label}
                </span>
                <span className={`px-2.5 py-0.5 text-xs font-semibold rounded-full ${priorityMeta.badgeClass}`}>
                  {priorityMeta.label}
                  {ticket.internalPriority && ticket.internalPriority !== ticket.priority ? ' (Interna)' : ''}
                </span>
                {slaSnapshot && (
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-medium rounded-full border ${
                      SLA_CHIP_STYLES[slaSnapshot.summaryTone] || SLA_CHIP_STYLES.neutral
                    }`}
                  >
                    <Clock className="w-3 h-3" />
                    {slaSnapshot.summaryLabel}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
                  {getTicketSourceLabel(ticket.source)}
                </span>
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
              <p className="text-gray-700 dark:text-gray-300 mt-1 text-sm sm:text-base font-medium break-words">
                {ticket.subject}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* 1-Clique Assumir Ticket */}
            {canAssignTicket && !isTicketClosed && !isPendingApproval && !isAssignedToMe && (
              <button
                type="button"
                onClick={handleClaimTicket}
                disabled={claiming}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shadow-sm disabled:opacity-50"
                title="Atribuir este ticket imediatamente a si"
              >
                {claiming ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
                Assumir Ticket
              </button>
            )}

            <RemoteAccessButton ticket={ticket} />

            {canAssignTicket && (
              <button
                type="button"
                onClick={() => setShowAssignModal(true)}
                disabled={isTicketClosed}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-600 rounded-lg text-sm font-medium transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                title={isTicketClosed ? 'Não é possível atribuir ticket concluído' : 'Atribuir a um agente'}
              >
                <UserPlus className="w-4 h-4" />
                Atribuir
              </button>
            )}
            {canTransferTicket && (
              <button
                type="button"
                onClick={() => setShowTransferModal(true)}
                disabled={isTicketClosed}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-600 rounded-lg text-sm font-medium transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                title={isTicketClosed ? 'Não é possível transferir ticket concluído' : 'Transferir ticket'}
              >
                <ArrowRightLeft className="w-4 h-4" />
                Transferir
              </button>
            )}
            {canMergeTickets && (
              <button
                type="button"
                onClick={() => setShowMergeModal(true)}
                disabled={isTicketClosed || isPendingApproval}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-600 rounded-lg text-sm font-medium transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                title={isTicketClosed || isPendingApproval ? 'Mesclagem indisponível neste estado' : 'Mesclar tickets'}
              >
                <GitMerge className="w-4 h-4" />
                Mesclar
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Banner de Cancelamento pelo Solicitante */}
      {ticket.status === 'cancelado' && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl px-4 py-3 flex items-start gap-3 text-sm">
          <Ban className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <div className="text-red-900 dark:text-red-200">
            <strong>Solicitação Cancelada</strong>
            {ticket.closedAt && (
              <> em {format(new Date(ticket.closedAt), "dd/MM/yyyy 'às' HH:mm", { locale: pt })}</>
            )}
            {(ticket.metadata?.cancellationReason || ticket.rejectionReason) && (
              <p className="mt-1 text-red-800 dark:text-red-300">
                Motivo: {ticket.metadata?.cancellationReason || ticket.rejectionReason}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Banner de Aprovação Direta (quando status === aguardando_aprovacao) */}
      {ticket.status === 'aguardando_aprovacao' && (
        <div className="bg-amber-50 dark:bg-amber-900/20 border-2 border-amber-300 dark:border-amber-700 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-amber-900 dark:text-amber-200">
                Solicitação Aguardando Aprovação
              </h3>
              <p className="text-sm text-amber-800 dark:text-amber-300 mt-0.5">
                Esta solicitação de serviço precisa de ser aprovada antes de iniciar o atendimento. Ao aprovar, o estado muda automaticamente para <strong>Novo</strong> e o relógio SLA é retomado.
              </p>
            </div>
          </div>
          {canApproveTicket && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openApprovalModal('approve')}
                className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                <ThumbsUp className="w-4 h-4" />
                Aprovar
              </button>
              <button
                type="button"
                onClick={() => openApprovalModal('reject')}
                className="inline-flex items-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                <ThumbsDown className="w-4 h-4" />
                Rejeitar
              </button>
            </div>
          )}
        </div>
      )}

      {/* Histórico de Decisão de Aprovação/Rejeição (Polimórfico: Org ou Cliente) */}
      {ticket.approvalStatus === 'approved' && (
        <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl px-4 py-3 flex items-start gap-3 text-sm">
          <CheckCircle2 className="w-5 h-5 text-green-600 dark:text-green-400 shrink-0 mt-0.5" />
          <div className="text-green-900 dark:text-green-200">
            <strong>Solicitação Aprovada</strong>
            {approverDisplayName && <> por <strong>{approverDisplayName}</strong></>}
            {approvalDecision?.actorType === 'client' && (
              <span className="ml-2 px-2 py-0.5 text-[11px] font-medium rounded-full bg-green-200/80 dark:bg-green-800/60 text-green-900 dark:text-green-200">
                Portal Cliente
              </span>
            )}
            {ticket.approvedAt && <> em {format(new Date(ticket.approvedAt), "dd/MM/yyyy 'às' HH:mm", { locale: pt })}</>}
            {ticket.approvalComments && <p className="mt-1 text-green-800 dark:text-green-300">Comentário: {ticket.approvalComments}</p>}
          </div>
        </div>
      )}

      {ticket.approvalStatus === 'rejected' && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl px-4 py-3 flex items-start gap-3 text-sm">
          <XCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <div className="text-red-900 dark:text-red-200">
            <strong>Solicitação Rejeitada</strong>
            {rejectorDisplayName && <> por <strong>{rejectorDisplayName}</strong></>}
            {approvalDecision?.actorType === 'client' && (
              <span className="ml-2 px-2 py-0.5 text-[11px] font-medium rounded-full bg-red-200/80 dark:bg-red-800/60 text-red-900 dark:text-red-200">
                Portal Cliente
              </span>
            )}
            {ticket.rejectedAt && <> em {format(new Date(ticket.rejectedAt), "dd/MM/yyyy 'às' HH:mm", { locale: pt })}</>}
            {ticket.rejectionReason && <p className="mt-1 text-red-800 dark:text-red-300">Motivo: {ticket.rejectionReason}</p>}
          </div>
        </div>
      )}

      {/* Banner de Deteção de Colisão de Agentes (Onda 10) */}
      {activeViewers.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-900/30 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 rounded-xl px-4 py-3 flex items-center gap-3 text-sm">
          <Eye className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
          <div>
            <strong>Atenção — Colisão de Agentes:</strong>{' '}
            {activeViewers.map((v) => (
              <span key={v.userId} className="inline-flex items-center gap-1 mr-2 font-medium">
                {v.userName} {v.isTyping ? '(está a escrever uma resposta agora...)' : '(a visualizar este ticket)'}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Coluna Principal */}
        <div className="lg:col-span-2 space-y-6">
          {/* Descrição */}
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700">
            <h2 className="font-semibold mb-4 text-gray-900 dark:text-white">Descrição</h2>
            <div
              className="ticket-description-view text-gray-700 dark:text-gray-300"
              dangerouslySetInnerHTML={{ __html: sanitizeTicketHtml(ticket.description) }}
            />
          </div>

          {/* Detalhes do Serviço de Catálogo & Campos Customizados (Onda Q — fim da cegueira do agente) */}
          {hasServiceDetailsCard && (
            <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold flex items-center gap-2 text-gray-900 dark:text-white">
                  <ClipboardList className="w-5 h-5 text-primary-600" />
                  Detalhes do Serviço & Formulário
                </h2>
                {catalogMeta?.name && (
                  <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 border border-primary-200 dark:border-primary-800">
                    {catalogMeta.name}
                  </span>
                )}
              </div>

              {(categoryName || estimatedDeliveryLabel || catalogMeta?.estimatedCost || expectedDate) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  {categoryName && (
                    <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-900/40 border border-gray-200 dark:border-gray-700">
                      <span className="text-gray-500 dark:text-gray-400 block mb-0.5">Categoria</span>
                      <span className="font-semibold text-gray-900 dark:text-gray-100">{categoryName}</span>
                    </div>
                  )}
                  {estimatedDeliveryLabel && (
                    <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-900/40 border border-gray-200 dark:border-gray-700">
                      <span className="text-gray-500 dark:text-gray-400 block mb-0.5">Prazo Estimado</span>
                      <span className="font-semibold text-gray-900 dark:text-gray-100">{estimatedDeliveryLabel}</span>
                    </div>
                  )}
                  {catalogMeta?.estimatedCost !== undefined && catalogMeta?.estimatedCost !== null && Number(catalogMeta.estimatedCost) > 0 && (
                    <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-900/40 border border-gray-200 dark:border-gray-700">
                      <span className="text-gray-500 dark:text-gray-400 block mb-0.5">Custo Estimado</span>
                      <span className="font-semibold text-gray-900 dark:text-gray-100">
                        {Number(catalogMeta.estimatedCost).toLocaleString('pt-PT', { minimumFractionDigits: 2 })} {catalogMeta.costCurrency || 'AOA'}
                      </span>
                    </div>
                  )}
                  {expectedDate && (
                    <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-900/40 border border-gray-200 dark:border-gray-700">
                      <span className="text-gray-500 dark:text-gray-400 flex items-center gap-1 mb-0.5">
                        <Calendar className="w-3 h-3" />
                        Prazo Solicitado
                      </span>
                      <span className="font-semibold text-gray-900 dark:text-gray-100">
                        {(() => {
                          const d = new Date(expectedDate)
                          return Number.isNaN(d.getTime()) ? String(expectedDate) : format(d, 'dd/MM/yyyy', { locale: pt })
                        })()}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {customFieldsEntries.length > 0 && (
                <div className="pt-2 border-t border-gray-200 dark:border-gray-700">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-3">
                    Dados Preenchidos no Formulário ({customFieldsEntries.length})
                  </h3>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {customFieldsEntries.map((field) => (
                      <div
                        key={field.key}
                        className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/40 border border-gray-200 dark:border-gray-700"
                      >
                        <dt className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">
                          {field.label}
                        </dt>
                        <dd className="text-sm font-medium text-gray-900 dark:text-gray-100 break-words whitespace-pre-wrap">
                          {field.displayValue}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </div>
          )}

          {/* Attachments from metadata (legacy) */}
          {ticket.metadata?.clientRequest?.attachments &&
            ticket.metadata.clientRequest.attachments.length > 0 &&
            ticketAttachments.length === 0 && (
              <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700">
                <h2 className="font-semibold mb-4 flex items-center gap-2">
                  <Paperclip className="w-5 h-5" />
                  Anexos da Solicitação ({ticket.metadata.clientRequest.attachments.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {ticket.metadata.clientRequest.attachments.map((attachment, index) => (
                    <div
                      key={index}
                      className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg border border-gray-200 dark:border-gray-600"
                    >
                      <FileText className="w-8 h-8 text-gray-400 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{attachment.name}</p>
                        <p className="text-xs text-gray-500">{formatFileSize(attachment.size)}</p>
                      </div>
                      <span className="text-xs text-gray-400" title="Ficheiro não disponível para download">
                        (legado)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

          {/* Anexos do Ticket */}
          {ticketAttachments.length > 0 && (
            <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700">
              <h2 className="font-semibold mb-4 flex items-center gap-2">
                <Paperclip className="w-5 h-5" />
                Anexos do Ticket ({ticketAttachments.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {ticketAttachments.map((attachment) => (
                  <div
                    key={attachment.id}
                    className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg border border-gray-200 dark:border-gray-600"
                  >
                    <FileText className="w-8 h-8 text-gray-400 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{attachment.originalName}</p>
                      <p className="text-xs text-gray-500">{formatFileSize(attachment.size)}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setViewingAttachment(attachment)}
                        className="p-2 hover:bg-gray-200 dark:hover:bg-gray-600 rounded transition-colors"
                        title="Visualizar"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadAttachment(attachment.id, attachment.originalName)}
                        className="p-2 hover:bg-gray-200 dark:hover:bg-gray-600 rounded transition-colors"
                        title="Download"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAttachment(attachment.id)}
                        className="p-2 hover:bg-red-100 dark:hover:bg-red-900/30 text-red-600 rounded transition-colors"
                        title="Eliminar"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-xs text-gray-500 mt-3">
                💡 Anexos de comentários aparecem inline nas Atividades abaixo
              </p>
            </div>
          )}

          {/* Conversa & Atividades */}
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700">
            <h2 className="font-semibold mb-4">
              Atividades ({ticket.comments?.length || 0})
            </h2>

            <div className="mb-6">
              <ActivityTimeline
                ticket={ticket}
                formatFileSize={formatFileSize}
                handleDownloadAttachment={handleDownloadAttachment}
                onPreviewAttachment={setViewingAttachment}
              />
            </div>

            {/* Formulário de Resposta */}
            <form onSubmit={handleAddComment} className="space-y-4">
              {isTicketClosed ? (
                <div className="bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg p-4">
                  <p className="text-sm text-gray-700 dark:text-gray-300">
                    ℹ️ <strong>Ticket {ticket.status === 'cancelado' ? 'cancelado' : 'concluído'}.</strong> Não é possível adicionar comentários.
                  </p>
                </div>
              ) : isAgent && !isTicketAssigned ? (
                <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-300 dark:border-yellow-700 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-yellow-900 dark:text-yellow-200">
                    ⚠️ <strong>Ticket não atribuído.</strong> Assuma ou atribua o ticket antes de responder.
                  </p>
                  {canAssignTicket && !isPendingApproval && (
                    <button
                      type="button"
                      onClick={handleClaimTicket}
                      disabled={claiming}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      {claiming ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserCheck className="w-3.5 h-3.5" />}
                      Assumir Agora
                    </button>
                  )}
                </div>
              ) : null}

              {/* Seletor visual seguro: Resposta Pública vs Nota Interna */}
              <div
                className={`rounded-xl p-4 space-y-4 transition-colors ${
                  isInternal
                    ? 'bg-amber-50/80 dark:bg-amber-900/20 border-2 border-amber-400 dark:border-amber-600'
                    : 'bg-gray-50/60 dark:bg-gray-900/20 border border-gray-200 dark:border-gray-700'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex rounded-lg bg-white dark:bg-gray-800 p-1 border border-gray-200 dark:border-gray-700 shadow-sm" role="tablist" aria-label="Tipo de resposta">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={!isInternal}
                      onClick={() => setIsInternal(false)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs sm:text-sm font-medium transition-colors ${
                        !isInternal
                          ? 'bg-primary-600 text-white shadow-sm'
                          : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                      }`}
                    >
                      <Globe className="w-4 h-4" />
                      Resposta Pública
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={isInternal}
                      onClick={() => {
                        setIsInternal(true)
                        setPostSubmitStatus('')
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs sm:text-sm font-medium transition-colors ${
                        isInternal
                          ? 'bg-amber-600 text-white shadow-sm'
                          : 'text-gray-600 dark:text-gray-300 hover:bg-amber-50 dark:hover:bg-amber-900/30'
                      }`}
                    >
                      <Lock className="w-4 h-4" />
                      Nota Interna
                    </button>
                  </div>

                  {isInternal ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-200 bg-amber-100 dark:bg-amber-900/40 px-2.5 py-1 rounded-full">
                      <Lock className="w-3.5 h-3.5" />
                      Apenas visível para a equipa interna
                    </span>
                  ) : (
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      Visível para o solicitante e notificado por email
                    </span>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2">
                    {isInternal ? 'Conteúdo da Nota Interna' : 'Resposta ao Solicitante'}
                  </label>
                  <QuickMacroMenu
                    commentHtml={comment}
                    ticket={ticket}
                    user={user}
                    onInsert={(nextHtml) => setComment(nextHtml)}
                  />
                  <RichTextEditor
                    value={comment}
                    onChange={setComment}
                    onSubmitShortcut={handleAddComment}
                    placeholder={
                      isInternal
                        ? 'Escreva uma nota privada para a equipa interna (o cliente não verá esta mensagem)...'
                        : 'Escreva a sua resposta ao solicitante...\n\nDica: pode colar capturas de ecrã diretamente com Ctrl+V e enviar com Ctrl+Enter.'
                    }
                  />
                </div>

                {/* File Upload */}
                <div>
                  <label className="block text-sm font-medium mb-1">Anexos (opcional)</label>
                  <FileUpload
                    ref={fileUploadRef}
                    onFilesChange={setCommentAttachments}
                    maxSize={20}
                    maxFiles={5}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    <kbd className="px-1.5 py-0.5 text-[11px] font-mono bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded">Ctrl</kbd>
                    +
                    <kbd className="px-1.5 py-0.5 text-[11px] font-mono bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded">Enter</kbd>
                    {' '}para enviar •{' '}
                    <kbd className="px-1.5 py-0.5 text-[11px] font-mono bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded">Ctrl</kbd>
                    +
                    <kbd className="px-1.5 py-0.5 text-[11px] font-mono bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded">V</kbd>
                    {' '}para colar print
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Enviar e Marcar como... */}
                    {canManageStatus && !isInternal && !isTicketClosed && !isPendingApproval && (
                      <select
                        value={postSubmitStatus}
                        onChange={(e) => setPostSubmitStatus(e.target.value)}
                        aria-label="Alterar estado após enviar"
                        className="px-2.5 py-2 text-xs font-medium border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200"
                      >
                        <option value="">Enviar e manter estado</option>
                        <option value="em_progresso">Enviar e marcar Em Progresso</option>
                        <option value="aguardando_cliente">Enviar e Aguardar Cliente (pausa SLA)</option>
                        <option value="resolvido">Enviar e marcar Resolvido</option>
                      </select>
                    )}

                    <button
                      type="submit"
                      disabled={(!hasCommentContent(comment) && commentAttachments.length === 0) || submitting || isTicketClosed}
                      className={`inline-flex items-center gap-2 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                        isInternal
                          ? 'bg-amber-600 hover:bg-amber-700'
                          : 'bg-primary-600 hover:bg-primary-700'
                      }`}
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          {isInternal ? 'A guardar...' : 'A enviar...'}
                        </>
                      ) : (
                        <>
                          {isInternal ? <Lock className="w-4 h-4" /> : <Send className="w-4 h-4" />}
                          {(() => {
                            const hasComment = hasCommentContent(comment)
                            const hasAttachments = commentAttachments.length > 0
                            if (isInternal) {
                              if (hasComment && hasAttachments) return 'Guardar Nota Interna e Anexos'
                              if (hasAttachments) return 'Adicionar Anexos'
                              return 'Guardar Nota Interna'
                            }
                            if (hasComment && hasAttachments) return 'Enviar Resposta e Anexos'
                            if (hasAttachments) return 'Adicionar Anexos'
                            return 'Enviar Resposta'
                          })()}
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>

        {/* Sidebar condensada em 3 blocos claros */}
        <div className="space-y-5">
          {/* BLOCO 1: Controlo Operacional & SLA (sempre no topo) */}
          <div className="space-y-4">
            {canManageStatus && (
              <StatusManager
                ticketId={id}
                currentStatus={ticket.status}
                assigneeId={ticket.assigneeId}
                currentUserId={user?.id}
                onUpdate={loadTicket}
              />
            )}

            {ticket.sla && (
              <SLAIndicator ticket={ticket} sla={ticket.sla} />
            )}

            {canManageStatus && (
              <InternalPriorityManager
                ticketId={id}
                clientPriority={ticket.priority}
                internalPriority={ticket.internalPriority}
                catalogItemPriority={ticket.catalogItem?.priority?.name}
                onUpdate={loadTicket}
              />
            )}
          </div>

          {/* BLOCO 2: Contexto do Pedido & Tempo */}
          <div className="space-y-4">
            <div className="bg-white dark:bg-gray-800 rounded-xl p-4 border border-gray-200 dark:border-gray-700 space-y-3">
              <h3 className="font-semibold text-sm sm:text-base text-gray-900 dark:text-white">
                Contexto do Ticket
              </h3>

              <div className="space-y-2.5 text-sm">
                <div className="flex items-center gap-2">
                  <User className="w-4 h-4 text-gray-400 shrink-0" />
                  <span className="text-gray-600 dark:text-gray-400">Solicitante:</span>
                  <span className="font-medium ml-auto text-right truncate">
                    {ticket.requester?.name || '—'}
                  </span>
                </div>

                {ticket.client?.name && (
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-gray-400 shrink-0" />
                    <span className="text-gray-600 dark:text-gray-400">Cliente:</span>
                    <span className="font-medium ml-auto text-right truncate">{ticket.client.name}</span>
                  </div>
                )}

                {ticket.requester?.email && (
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-gray-400 shrink-0" />
                    <span className="text-gray-600 dark:text-gray-400">Email:</span>
                    <a
                      href={`mailto:${ticket.requester.email}`}
                      className="font-medium ml-auto text-primary-600 dark:text-primary-400 hover:underline truncate max-w-[190px]"
                      title={ticket.requester.email}
                    >
                      {ticket.requester.email}
                    </a>
                  </div>
                )}

                {ticket.requester?.phone && (
                  <div className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-gray-400 shrink-0" />
                    <span className="text-gray-600 dark:text-gray-400">Telefone:</span>
                    <a href={`tel:${ticket.requester.phone}`} className="font-medium ml-auto text-primary-600 dark:text-primary-400 hover:underline">
                      {ticket.requester.phone}
                    </a>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-gray-400 shrink-0" />
                  <span className="text-gray-600 dark:text-gray-400">Responsável:</span>
                  <span className="font-medium ml-auto text-right">
                    {ticket.assignee?.name || (
                      <span className="text-amber-600 dark:text-amber-400 italic">Não atribuído</span>
                    )}
                  </span>
                </div>

                {(ticket.direction?.name || ticket.department?.name || ticket.section?.name) && (
                  <div className="flex items-start gap-2">
                    <Layers className="w-4 h-4 text-gray-400 shrink-0 mt-0.5" />
                    <span className="text-gray-600 dark:text-gray-400 shrink-0">Área:</span>
                    <span className="font-medium ml-auto text-right text-xs leading-relaxed">
                      {[ticket.direction?.name, ticket.department?.name, ticket.section?.name]
                        .filter(Boolean)
                        .join(' › ')}
                    </span>
                  </div>
                )}

                {categoryName && (
                  <div className="flex items-center gap-2">
                    <Tag className="w-4 h-4 text-gray-400 shrink-0" />
                    <span className="text-gray-600 dark:text-gray-400">Categoria:</span>
                    <span className="font-medium ml-auto text-right truncate">{categoryName}</span>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-gray-400 shrink-0" />
                  <span className="text-gray-600 dark:text-gray-400">Criado em:</span>
                  <span className="font-medium ml-auto">
                    {format(new Date(ticket.createdAt), "dd/MM/yyyy 'às' HH:mm", { locale: pt })}
                  </span>
                </div>
              </div>
            </div>

            {canTrackTime && (
              <TimeTracker ticketId={id} ticket={ticket} />
            )}

            {/* Associação bidirecional com Projeto/Tarefa (Onda 7) */}
            <TicketProjectLinker ticket={ticket} onUpdated={loadTicket} />
          </div>

          {/* BLOCO 3: Ferramentas Secundárias, Relações & Auditoria (organizado em abas compactas) */}
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
            <div className="flex border-b border-gray-200 dark:border-gray-700 overflow-x-auto">
              {[
                { id: 'audit', label: 'Auditoria', icon: History },
                { id: 'substatus', label: 'Subestado & Tags', icon: SlidersHorizontal },
                { id: 'relations', label: 'Relações', icon: Link2 },
                { id: 'watchers', label: 'Observadores', icon: Users }
              ].map((tab) => {
                const TabIcon = tab.icon
                const active = secondaryTab === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSecondaryTab(tab.id)}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors ${
                      active
                        ? 'border-primary-600 text-primary-600 dark:text-primary-400 bg-primary-50/40 dark:bg-primary-900/20'
                        : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                    }`}
                  >
                    <TabIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                )
              })}
            </div>

            <div className="p-4 space-y-4">
              {secondaryTab === 'audit' && (
                <TicketHistoryPanel ticketId={id} refreshKey={historyRefreshKey} embedded />
              )}

              {secondaryTab === 'substatus' && (
                <div className="space-y-4">
                  {canManageStatus && (
                    <ResolutionStatusManager
                      ticketId={id}
                      currentStatus={ticket.resolutionStatus}
                      ticketStatus={ticket.status}
                      onUpdate={loadTicket}
                    />
                  )}
                  {canManageTags && (
                    <div className={canManageStatus ? 'pt-4 border-t border-gray-200 dark:border-gray-700' : ''}>
                      <TagManager ticketId={id} />
                    </div>
                  )}
                </div>
              )}

              {secondaryTab === 'relations' && (
                <div className="space-y-4">
                  <RelatedTickets ticketId={id} />
                  {(ticket.requesterId || ticket.requesterClientUserId || ticket.requesterOrgUserId) && canViewClientHistory && (
                    <ClientHistory
                      userId={ticket.requesterId || ticket.requesterClientUserId || ticket.requesterOrgUserId}
                      currentTicketId={id}
                    />
                  )}
                </div>
              )}

              {secondaryTab === 'watchers' && (
                <TicketWatchers ticket={ticket} onUpdate={loadTicket} />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Merge Modal */}
      {showMergeModal && (
        <MergeTicketsModal
          ticketId={id}
          ticketClientId={ticket.clientId}
          onClose={() => setShowMergeModal(false)}
          onSuccess={() => {
            loadTicket()
            loadAttachments()
          }}
        />
      )}

      {/* Assign Modal */}
      {showAssignModal && (
        <AssignTicketModal
          isOpen={showAssignModal}
          onClose={() => setShowAssignModal(false)}
          ticket={ticket}
          onAssigned={() => {
            loadTicket()
            setShowAssignModal(false)
          }}
        />
      )}

      {/* Transfer Modal */}
      {showTransferModal && (
        <TransferTicketModal
          ticketId={id}
          currentData={{
            directionId: ticket.directionId,
            departmentId: ticket.departmentId,
            sectionId: ticket.sectionId,
            assigneeId: ticket.assigneeId,
            categoryId: ticket.catalogCategoryId || ticket.categoryId,
            type: ticket.type
          }}
          onClose={() => setShowTransferModal(false)}
          onSuccess={() => {
            loadTicket()
            loadAttachments()
          }}
        />
      )}

      {/* Modal de Aprovação / Rejeição Direta */}
      <Modal
        isOpen={approvalModal.open}
        onClose={() => !approvalModal.submitting && setApprovalModal({ open: false, action: 'approve', comments: '', submitting: false })}
      >
        <div className="bg-white dark:bg-gray-800 rounded-xl max-w-lg w-full overflow-hidden shadow-xl">
          <div className={`${approvalModal.action === 'approve' ? 'bg-green-600' : 'bg-red-600'} px-6 py-4 text-white flex items-center gap-3`}>
            {approvalModal.action === 'approve' ? <ThumbsUp className="w-5 h-5" /> : <ThumbsDown className="w-5 h-5" />}
            <div>
              <h3 className="text-lg font-bold">
                {approvalModal.action === 'approve' ? 'Aprovar Solicitação' : 'Rejeitar Solicitação'}
              </h3>
              <p className="text-xs opacity-90">{ticket.ticketNumber} — {ticket.subject}</p>
            </div>
          </div>
          <div className="p-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                {approvalModal.action === 'approve' ? 'Comentário de aprovação (opcional)' : 'Motivo da rejeição *'}
              </label>
              <textarea
                rows={4}
                value={approvalModal.comments}
                onChange={(e) => setApprovalModal((prev) => ({ ...prev, comments: e.target.value }))}
                placeholder={approvalModal.action === 'approve' ? 'Adicione observações para a equipa ou solicitante...' : 'Explique claramente o motivo da rejeição...'}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={approvalModal.submitting}
                onClick={() => setApprovalModal({ open: false, action: 'approve', comments: '', submitting: false })}
                className="px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={approvalModal.submitting}
                onClick={handleSubmitApproval}
                className={`px-4 py-2 rounded-lg text-white font-semibold disabled:opacity-50 ${
                  approvalModal.action === 'approve' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {approvalModal.submitting
                  ? 'A processar...'
                  : approvalModal.action === 'approve'
                    ? 'Confirmar Aprovação'
                    : 'Confirmar Rejeição'}
              </button>
            </div>
          </div>
        </div>
      </Modal>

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
