import { useEffect, useState, useRef } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { ticketService } from '../services/api'
import api from '../services/api'
import { ArrowLeft, Clock, User, Building2, Tag, UserPlus, Paperclip, Download, Trash2, FileText, Mail, Phone, GitMerge, ArrowRightLeft, FolderKanban, CheckSquare, ExternalLink, Eye, CheckCircle2, XCircle, ThumbsUp, ThumbsDown, ShieldAlert, Copy, Check, Link2, Lock, Globe, Loader2, RefreshCw, AlertCircle, Send } from 'lucide-react'
import { format } from 'date-fns'
import { pt } from 'date-fns/locale'
import toast from 'react-hot-toast'
import { useAuthStore } from '../store/authStore'
import { usePermissions } from '../hooks/usePermissions'
import { useSocket } from '../contexts/SocketContext'
import FileUpload from '../components/FileUpload'
import TimeTracker from '../components/TimeTracker'
import TagManager from '../components/TagManager'
import TemplateSelector from '../components/TemplateSelector'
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

const ORG_STAFF_ROLES = ['org-admin', 'org-manager', 'org-technician', 'agent', 'technician', 'supervisor', 'gerente', 'agente', 'tecnico', 'admin-org']

const sanitizeTicketHtml = (html) => {
  if (!html || typeof html !== 'string') return ''
  return html
    .replace(/<(script|iframe|object|embed|style|link|meta)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|iframe|object|embed|style|link|meta)[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(['"])\s*javascript:[^'"]*\2/gi, '$1="#"')
}

const hasCommentContent = (html) => {
  if (!html || typeof html !== 'string') return false
  if (html === '<p><br></p>') return false
  if (/<img\b/i.test(html)) return true
  return html.replace(/<[^>]*>/g, '').trim().length > 0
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
  const [submitting, setSubmitting] = useState(false)
  const [copiedField, setCopiedField] = useState(null)
  const [attachments, setAttachments] = useState([])
  const [ticketAttachments, setTicketAttachments] = useState([])
  const [commentsAttachments, setCommentsAttachments] = useState([])
  const [commentAttachments, setCommentAttachments] = useState([])
  const [showMergeModal, setShowMergeModal] = useState(false)
  const [showTransferModal, setShowTransferModal] = useState(false)
  const [showAssignModal, setShowAssignModal] = useState(false)
  const [viewingAttachment, setViewingAttachment] = useState(null)
  const [approvalModal, setApprovalModal] = useState({ open: false, action: 'approve', comments: '', submitting: false })
  const fileUploadRef = useRef(null)
  const copyTimeoutRef = useRef(null)
  
  // Permissões baseadas em RBAC (alinhadas com permissões reais dos seeds e aliases)
  const canAssignTicket = hasPermission('tickets.assign') || hasPermission('tickets.assign_all') || hasPermission('tickets.assign_team') || hasPermission('tickets.assign_self') || hasPermission('tickets.update')
  const canTransferTicket = hasPermission('tickets.transfer') || hasPermission('tickets.assign') || hasPermission('tickets.update')
  const canMergeTickets = hasPermission('tickets.merge') || hasPermission('tickets.update')
  const canApproveTicket = hasPermission('catalog.approve') || hasPermission('catalog.manage') || hasPermission('tickets.update')
  const canTrackTime = hasPermission('time_tracking.create') || hasPermission('time_tracking.log') || hasPermission('tickets.update')
  const canManageTags = hasPermission('tags.manage') || hasPermission('tickets.update')
  const canManageStatus = hasPermission('tickets.update')
  const canUseTemplates = hasPermission('templates.use') || hasPermission('tickets.update')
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

  const handleAddComment = async (e) => {
    e?.preventDefault?.()
    if (submitting || !ticket) return

    // Validar se há comentário ou anexos (suporta também imagem colada sem texto)
    const isCommentEmpty = !hasCommentContent(comment)

    // ✅ PERMITIR: Comentário sem anexo, Anexo sem comentário, ou Ambos
    if (isCommentEmpty && commentAttachments.length === 0) {
      toast.error('Adicione um comentário ou anexo')
      return
    }

    // Validar se ticket está concluído
    const isTicketClosed = ['fechado', 'resolvido'].includes(ticket.status)
    if (isTicketClosed) {
      toast.error('Não é possível adicionar comentários em ticket concluído')
      return
    }

    // Validar se ticket está atribuído (apenas para staff da organização E apenas se for adicionar comentário)
    const isAgent = ORG_STAFF_ROLES.includes(user?.role)
    const isTicketAssigned = ticket.assigneeId !== null && ticket.assigneeId !== undefined

    // ✅ CORREÇÃO: Só exigir atribuição se for adicionar COMENTÁRIO (não apenas anexo)
    if (isAgent && !isTicketAssigned && !isCommentEmpty) {
      toast.error('Ticket deve ser atribuído antes de adicionar comentários')
      return
    }

    setSubmitting(true)
    try {
      let commentId = null

      // Se há comentário, adicionar e obter ID
      if (!isCommentEmpty) {
        const response = await ticketService.addComment(id, { content: comment, isInternal })
        commentId = response.comment?.id
      }

      // Upload anexos se houver, associando ao comentário se existir
      if (commentAttachments.length > 0) {
        await ticketService.uploadAttachments(id, commentAttachments, commentId)
      }

      // ✅ IMPORTANTE: Recarregar ticket e anexos APÓS salvar tudo
      await loadTicket(false)
      await loadAttachments()

      // Limpar formulário
      setComment('')
      setIsInternal(false)
      setCommentAttachments([])

      // Limpar o componente de upload
      if (fileUploadRef.current) {
        fileUploadRef.current.reset()
      }

      // Mensagens de sucesso mais claras
      if (!isCommentEmpty && commentAttachments.length > 0) {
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
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i]
  }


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
              <div className="h-4 w-3/4 rounded bg-gray-200 dark:bg-gray-700" />
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 space-y-3">
              <div className="h-5 w-36 rounded bg-gray-200 dark:bg-gray-700" />
              <div className="h-10 w-full rounded-lg bg-gray-200 dark:bg-gray-700" />
            </div>
          </div>
        </div>
      </div>
    )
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <button
            onClick={() => navigate(-1)}
            className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg shrink-0"
            title="Voltar"
            aria-label="Voltar"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold">{ticket.ticketNumber}</h1>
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
        </div>
        {(() => {
          const isTicketClosed = ['fechado', 'resolvido'].includes(ticket.status);
          return (
            <div className="flex flex-wrap items-center gap-2">
              <RemoteAccessButton ticket={ticket} />
              {canAssignTicket && (
                <button
                  onClick={() => setShowAssignModal(true)}
                  disabled={isTicketClosed}
                  className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                  title={isTicketClosed ? 'Não é possível atribuir ticket concluído' : 'Atribuir ticket'}
                >
                  <UserPlus className="w-4 h-4" />
                  Atribuir
                </button>
              )}
              {canTransferTicket && (
                <button
                  onClick={() => setShowTransferModal(true)}
                  disabled={isTicketClosed}
                  className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                  title={isTicketClosed ? 'Não é possível transferir ticket concluído' : 'Transferir ticket'}
                >
                  <ArrowRightLeft className="w-4 h-4" />
                  Transferir
                </button>
              )}
              {canMergeTickets && (
                <button
                  onClick={() => setShowMergeModal(true)}
                  disabled={isTicketClosed}
                  className="flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                  title={isTicketClosed ? 'Não é possível mesclar ticket concluído' : 'Mesclar tickets'}
                >
                  <GitMerge className="w-4 h-4" />
                  Mesclar
                </button>
              )}
            </div>
          );
        })()}
      </div>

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
                Esta solicitação de serviço precisa de ser aprovada antes de iniciar o atendimento. Ao aprovar, o estado muda automaticamente para <strong>Novo</strong>.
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

      {/* Histórico de Decisão de Aprovação/Rejeição */}
      {ticket.approvalStatus === 'approved' && (
        <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl px-4 py-3 flex items-start gap-3 text-sm">
          <CheckCircle2 className="w-5 h-5 text-green-600 dark:text-green-400 shrink-0 mt-0.5" />
          <div className="text-green-900 dark:text-green-200">
            <strong>Solicitação Aprovada</strong>
            {ticket.approvedByUser?.name && <> por <strong>{ticket.approvedByUser.name}</strong></>}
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
            {ticket.rejectedByUser?.name && <> por <strong>{ticket.rejectedByUser.name}</strong></>}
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
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Description */}
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700">
            <h2 className="font-semibold mb-4">Descrição</h2>
            <div
              className="ticket-description-view text-gray-700 dark:text-gray-300"
              dangerouslySetInnerHTML={{ __html: sanitizeTicketHtml(ticket.description) }}
            />
          </div>

          {/* Attachments from metadata (legacy - para tickets antigos sem ficheiros guardados) */}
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
                    className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg border"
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
              <p className="text-xs text-gray-500 mt-3">
                ⚠️ Estes anexos foram submetidos antes da atualização do sistema e não estão disponíveis para download.
              </p>
            </div>
          )}

          {/* Attachments - APENAS anexos do ticket (sem commentId) */}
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
                    className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg border"
                  >
                    <FileText className="w-8 h-8 text-gray-400 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{attachment.originalName}</p>
                      <p className="text-xs text-gray-500">{formatFileSize(attachment.size)}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setViewingAttachment(attachment)}
                        className="p-2 hover:bg-gray-200 dark:hover:bg-gray-600 rounded transition-colors"
                        title="Visualizar"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDownloadAttachment(attachment.id, attachment.originalName)}
                        className="p-2 hover:bg-gray-200 dark:hover:bg-gray-600 rounded transition-colors"
                        title="Download"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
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

          {/* Activity Timeline */}
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700">
            <h2 className="font-semibold mb-4">
              Atividades ({ticket.comments?.length || 0})
            </h2>

            <div className="mb-6">
              <ActivityTimeline 
                ticket={ticket} 
                formatFileSize={formatFileSize}
                handleDownloadAttachment={handleDownloadAttachment}
              />
            </div>

            {/* Add Comment Form */}
            <form onSubmit={handleAddComment} className="space-y-4">
              {/* Alerta se ticket não está atribuído */}
              {(() => {
                const isAgent = ORG_STAFF_ROLES.includes(user?.role);
                const isTicketAssigned = ticket.assigneeId !== null && ticket.assigneeId !== undefined;
                const isTicketClosed = ['fechado', 'resolvido'].includes(ticket.status);

                if (isTicketClosed) {
                  return (
                    <div className="bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg p-4">
                      <p className="text-sm text-gray-700 dark:text-gray-300">
                        ℹ️ <strong>Ticket concluído.</strong> Não é possível adicionar comentários.
                      </p>
                    </div>
                  );
                }

                if (isAgent && !isTicketAssigned) {
                  return (
                    <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-300 dark:border-yellow-700 rounded-lg p-4">
                      <p className="text-sm text-yellow-800 dark:text-yellow-200">
                        ⚠️ <strong>Ticket não atribuído.</strong> Atribua o ticket a alguém antes de adicionar comentários.
                      </p>
                    </div>
                  );
                }

                return null;
              })()}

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
                      onClick={() => setIsInternal(true)}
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

                {/* Template Selector */}
                {canUseTemplates && (
                  <TemplateSelector onSelect={(content) => setComment(comment + content)} />
                )}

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
                  <button
                    type="submit"
                    disabled={(!hasCommentContent(comment) && commentAttachments.length === 0) || submitting}
                    className={`inline-flex items-center gap-2 text-white px-4 py-2 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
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
            </form>
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Info Card */}
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 space-y-4">
            <h3 className="font-semibold">Informações</h3>

            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm">
                <User className="w-4 h-4 text-gray-400" />
                <span className="text-gray-600 dark:text-gray-400">Solicitante:</span>
                <span className="font-medium ml-auto">{ticket.requester?.name}</span>
              </div>

              {ticket.requester?.email && (
                <div className="flex items-center gap-2 text-sm">
                  <Mail className="w-4 h-4 text-gray-400" />
                  <span className="text-gray-600 dark:text-gray-400">Email:</span>
                  <a href={`mailto:${ticket.requester.email}`} className="font-medium ml-auto text-primary-600 hover:underline">
                    {ticket.requester.email}
                  </a>
                </div>
              )}

              {ticket.requester?.phone && (
                <div className="flex items-center gap-2 text-sm">
                  <Phone className="w-4 h-4 text-gray-400" />
                  <span className="text-gray-600 dark:text-gray-400">Telefone:</span>
                  <a href={`tel:${ticket.requester.phone}`} className="font-medium ml-auto text-primary-600 hover:underline">
                    {ticket.requester.phone}
                  </a>
                </div>
              )}

              <div className="flex items-center gap-2 text-sm">
                <User className="w-4 h-4 text-gray-400" />
                <span className="text-gray-600 dark:text-gray-400">Atribuído a:</span>
                <span className="font-medium ml-auto">
                  {ticket.assignee?.name || 'Não atribuído'}
                </span>
              </div>

              {ticket.department && (
                <div className="flex items-center gap-2 text-sm">
                  <Building2 className="w-4 h-4 text-gray-400" />
                  <span className="text-gray-600 dark:text-gray-400">Departamento:</span>
                  <span className="font-medium ml-auto">{ticket.department?.name}</span>
                </div>
              )}

              {ticket.category && (
                <div className="flex items-center gap-2 text-sm">
                  <Tag className="w-4 h-4 text-gray-400" />
                  <span className="text-gray-600 dark:text-gray-400">Categoria:</span>
                  <span className="font-medium ml-auto">{ticket.category?.name}</span>
                </div>
              )}

              <div className="flex items-center gap-2 text-sm">
                <Clock className="w-4 h-4 text-gray-400" />
                <span className="text-gray-600 dark:text-gray-400">Criado em:</span>
                <span className="font-medium ml-auto">
                  {format(new Date(ticket.createdAt), 'dd/MM/yyyy', { locale: pt })}
                </span>
              </div>
            </div>
          </div>

          {/* Project/Task Association Bidirecional - Onda 7 */}
          <TicketProjectLinker ticket={ticket} onUpdated={loadTicket} />

          {/* Time Tracker */}
          {canTrackTime && (
            <TimeTracker ticketId={id} ticket={ticket} />
          )}

          {/* Tags */}
          {canManageTags && (
            <TagManager ticketId={id} />
          )}

          {/* Client History */}
          {ticket.requesterId && canViewClientHistory && (
            <ClientHistory userId={ticket.requesterId} currentTicketId={id} />
          )}

          {/* SLA Indicator */}
          {ticket.sla && (
            <SLAIndicator ticket={ticket} sla={ticket.sla} />
          )}

          {/* Related Tickets */}
          <RelatedTickets ticketId={id} />

          {/* Status Manager */}
          {canManageStatus && (
            <StatusManager
              ticketId={id}
              currentStatus={ticket.status}
              onUpdate={loadTicket}
            />
          )}

          {/* Internal Priority Manager */}
          {canManageStatus && (
            <InternalPriorityManager
              ticketId={id}
              clientPriority={ticket.priority}
              internalPriority={ticket.internalPriority}
              catalogItemPriority={ticket.catalogItem?.priority?.name}
              onUpdate={loadTicket}
            />
          )}

          {/* Resolution Status Manager */}
          {canManageStatus && (
            <ResolutionStatusManager
              ticketId={id}
              currentStatus={ticket.resolutionStatus}
              onUpdate={loadTicket}
            />
          )}

          {/* Ticket Watchers */}
          <TicketWatchers
            ticket={ticket}
            onUpdate={loadTicket}
          />

          {/* Ticket History */}
          <TicketHistoryPanel ticketId={id} />

        </div>
      </div>

      {/* Merge Modal */}
      {showMergeModal && (
        <MergeTicketsModal
          ticketId={id}
          onClose={() => setShowMergeModal(false)}
          onSuccess={() => {
            loadTicket();
            loadAttachments();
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
            loadTicket();
            setShowAssignModal(false);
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
            loadTicket();
            loadAttachments();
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
