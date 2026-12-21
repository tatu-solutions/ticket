import { useEffect, useState, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ticketService } from '../services/api'
import { ArrowLeft, Clock, User, MessageSquare, Send, Paperclip, Download, FileText, Eye, CheckCircle2, XCircle, Ban, AlertCircle, RefreshCw, Copy, Check, Link2, Loader2 } from 'lucide-react'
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

const hasCommentContent = (html) => {
  if (!html || typeof html !== 'string') return false
  if (html === '<p><br></p>') return false
  if (/<img\b/i.test(html)) return true
  return html.replace(/<[^>]*>/g, '').trim().length > 0
}

const TicketDetail = () => {
  const { id } = useParams()
  const navigate = useNavigate()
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
  const copyTimeoutRef = useRef(null)

  useEffect(() => {
    loadTicket(true)
    loadAttachments()
  }, [id])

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

  const loadTicket = async (showLoader = false) => {
    if (showLoader) setLoading(true)
    setLoadError(null)
    try {
      const data = await ticketService.getById(id)
      setTicket(data.ticket)
    } catch (error) {
      console.error('Erro ao carregar ticket:', error)

      // Handle different error types
      if (error.response?.status === 403) {
        // Permission denied
        await Swal.fire({
          icon: 'error',
          title: 'Acesso Negado',
          text: error.response.data?.message || 'Você não tem permissão para ver este ticket.',
          confirmButtonText: 'Voltar',
          confirmButtonColor: '#3B82F6'
        })
        navigate('/my-requests') // Volta para Minhas Solicitações
        return
      } else if (error.response?.status === 404) {
        // Ticket not found
        await Swal.fire({
          icon: 'error',
          title: 'Ticket Não Encontrado',
          text: 'O ticket solicitado não foi encontrado ou foi removido.',
          confirmButtonText: 'Voltar',
          confirmButtonColor: '#3B82F6'
        })
        navigate('/my-requests') // Volta para Minhas Solicitações
        return
      } else {
        // Other errors (rede / servidor)
        const errorMsg = error.response?.data?.error || error.response?.data?.message || 'Não foi possível carregar os detalhes do ticket.'
        setLoadError(errorMsg)
        toast.error('Erro ao carregar ticket. Tente novamente.')
      }
    } finally {
      setLoading(false)
    }
  }

  const loadAttachments = async () => {
    try {
      const data = await ticketService.getAttachments(id)
      setAttachments(data.attachments || [])
    } catch (error) {
      console.error('Erro ao carregar anexos:', error)
    }
  }

  const handleAddComment = async (e) => {
    e?.preventDefault?.()
    if (submitting) return

    // Validar se há comentário ou anexos (suporta imagem colada sem texto)
    const isCommentEmpty = !hasCommentContent(comment)
    if (isCommentEmpty && commentAttachments.length === 0) {
      toast.error('Adicione uma resposta ou anexo')
      return
    }

    setSubmitting(true)
    try {
      // Se há comentário, adicionar
      if (!isCommentEmpty) {
        await ticketService.addComment(id, { content: comment, isInternal: false })
      }
      
      // Upload anexos se houver
      if (commentAttachments.length > 0) {
        await ticketService.uploadAttachments(id, commentAttachments)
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
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i]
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
      aguardando_aprovacao: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300',
      em_progresso: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300',
      aguardando_cliente: 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300',
      resolvido: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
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
              <div className="h-4 w-2/3 rounded bg-gray-200 dark:bg-gray-700" />
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 space-y-4">
              <div className="h-5 w-48 rounded bg-gray-200 dark:bg-gray-700" />
              <div className="h-24 w-full rounded-lg bg-gray-200 dark:bg-gray-700" />
              <div className="h-32 w-full rounded-lg bg-gray-200 dark:bg-gray-700" />
            </div>
          </div>
          <div className="space-y-6">
            <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 space-y-3">
              <div className="h-5 w-28 rounded bg-gray-200 dark:bg-gray-700" />
              <div className="h-4 w-full rounded bg-gray-200 dark:bg-gray-700" />
              <div className="h-4 w-3/4 rounded bg-gray-200 dark:bg-gray-700" />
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

  // Filtrar apenas comentários públicos (não mostrar notas internas para clientes)
  const publicComments = ticket.comments?.filter(c => !c.isInternal) || []
  const isCancelled = Boolean(ticket.metadata?.cancelledByClient) || ticket.approvalStatus === 'cancelled'
  const isRejected = ticket.approvalStatus === 'rejected'
  const isPendingApproval = !isCancelled && !isRejected && (ticket.status === 'aguardando_aprovacao' || ticket.approvalStatus === 'pending')
  const canCancel = !isCancelled && !isRejected && ['aguardando_aprovacao', 'novo'].includes(ticket.status)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-4">
        <button
          onClick={() => navigate(-1)}
          className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg"
          title="Voltar"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 mb-2">
            <h1 className="text-2xl font-bold">{ticket.ticketNumber}</h1>
            {getStatusBadge(ticket)}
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

      {/* Banners de Aprovação / Rejeição / Cancelamento */}
      {isPendingApproval && (
        <div className="bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-6 h-6 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-semibold text-orange-900 dark:text-orange-200">
                Solicitação Aguardando Aprovação
              </h2>
              <p className="text-sm text-orange-800 dark:text-orange-300 mt-0.5">
                O seu pedido foi registado e aguarda validação do aprovador responsável antes de iniciar o atendimento.
              </p>
            </div>
          </div>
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
                {ticket.approvedByUser?.name ? `Aprovado por ${ticket.approvedByUser.name}` : 'Aprovado pela equipa responsável'}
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
                {ticket.rejectedByUser?.name ? `Rejeitado por ${ticket.rejectedByUser.name}` : 'Rejeitado pela equipa responsável'}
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
            <h2 className="font-semibold mb-4 flex items-center gap-2">
              <MessageSquare className="w-5 h-5" />
              Descrição
            </h2>
            <div
              className="ticket-description-view text-gray-700 dark:text-gray-300"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(ticket.description || '') }}
            />
          </div>


          {/* Form Fields */}
          {ticket.customFields && Object.keys(ticket.customFields).length > 0 && (
            <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700">
              <h2 className="font-semibold mb-4 flex items-center gap-2">
                <FileText className="w-5 h-5" />
                Informações do Formulário
              </h2>
              <div className="space-y-3">
                {Object.entries(ticket.customFields).map(([key, field]) => (
                  <div key={key}>
                    <span className="text-sm font-medium text-gray-500 dark:text-gray-400">{field.label}:</span>
                    <p className="text-gray-700 dark:text-gray-300">{field.value}</p>
                  </div>
                ))}
              </div>
            </div>
          )}


          {/* Attachments from metadata (legacy - para tickets antigos sem ficheiros guardados) */}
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

          {/* Attachments */}
          {attachments.length > 0 && (
            <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700">
              <h2 className="font-semibold mb-4 flex items-center gap-2">
                <Paperclip className="w-5 h-5" />
                Anexos ({attachments.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {attachments.map((attachment) => (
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
                        <Eye className="w-5 h-5 text-gray-600 dark:text-gray-400" />
                      </button>
                      <button
                        onClick={() => handleDownloadAttachment(attachment.id, attachment.originalName)}
                        className="p-2 hover:bg-gray-200 dark:hover:bg-gray-600 rounded transition-colors"
                        title="Download"
                      >
                        <Download className="w-5 h-5 text-gray-600 dark:text-gray-400" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Self-service Resolução, Reabertura e CSAT */}
          <TicketResolutionPanel ticket={ticket} onUpdated={loadTicket} />

          {/* Comments */}
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700">
            <h2 className="font-semibold mb-4">
              Histórico de Respostas ({publicComments.length})
            </h2>

            <div className="space-y-4 mb-6">
              {publicComments.length === 0 ? (
                <p className="text-center text-gray-500 dark:text-gray-400 py-8">
                  Nenhuma resposta ainda. Aguarde o retorno de nossa equipe.
                </p>
              ) : (
                publicComments.map((comment) => {
                  // Detectar autor correto (novo sistema polimórfico)
                  const author = comment.authorOrgUser || comment.authorClientUser || comment.authorUser || comment.user || { name: 'Sistema' };
                  const authorName = author.name || 'Sistema';
                  const authorInitial = authorName.charAt(0).toUpperCase();
                  
                  return (
                    <div
                      key={comment.id}
                      className="p-4 rounded-lg bg-gray-50 dark:bg-gray-700/50"
                    >
                      <div className="flex items-center gap-3 mb-3">
                        <div className="w-10 h-10 rounded-full bg-primary-500 flex items-center justify-center text-white font-semibold">
                          {authorInitial}
                        </div>
                        <div>
                          <p className="font-medium">{authorName}</p>
                          <p className="text-xs text-gray-500 dark:text-gray-400">
                            {format(new Date(comment.createdAt), "dd/MM/yyyy 'às' HH:mm", { locale: pt })}
                          </p>
                        </div>
                      </div>
                      <div
                        className="ticket-description-view text-gray-700 dark:text-gray-300 ml-13"
                        dangerouslySetInnerHTML={{ __html: sanitizeHtml(comment.content || '') }}
                      />
                    </div>
                  );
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

                {/* File Upload */}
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
              <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg p-4 text-center">
                <p className="text-sm font-medium text-green-800 dark:text-green-200">
                  Este ticket foi marcado como resolvido.
                </p>
                <p className="text-xs text-green-700 dark:text-green-300 mt-1">
                  Se o problema persistir ou precisar adicionar novas informações, utilize o botão <strong>&ldquo;Reabrir Ticket&rdquo;</strong> no painel de resolução acima.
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
          {/* Service Information */}
          {ticket.metadata?.catalogItem && (
            <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700">
              <h3 className="font-semibold mb-4 flex items-center gap-2">
                <FileText className="w-5 h-5" />
                Informações do Serviço
              </h3>
              <div className="space-y-3 text-sm">
                <div>
                  <span className="text-gray-500 dark:text-gray-400">Tipo:</span>
                  <p className="font-medium text-gray-700 dark:text-gray-300">{ticket.metadata.catalogItem.typeLabel}</p>
                </div>
                <div>
                  <span className="text-gray-500 dark:text-gray-400">Serviço:</span>
                  <p className="font-medium text-gray-700 dark:text-gray-300">{ticket.metadata.catalogItem.name}</p>
                </div>
                {ticket.metadata.catalogItem.description && (
                  <div>
                    <span className="text-gray-500 dark:text-gray-400">Sobre:</span>
                    <p className="text-gray-700 dark:text-gray-300 text-xs mt-1">{ticket.metadata.catalogItem.description}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Client Expectations */}
          {ticket.metadata?.clientRequest && (ticket.metadata.clientRequest.userPriority || ticket.metadata.clientRequest.expectedResolutionTime) && (
            <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700">
              <h3 className="font-semibold mb-4 flex items-center gap-2">
                <Clock className="w-5 h-5" />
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
                      {format(new Date(ticket.metadata.clientRequest.expectedResolutionTime), "dd/MM/yyyy", { locale: pt })}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Time Tracker */}
          <TimeTrackerReadOnly ticketId={id} />

          {/* Info Card */}
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 space-y-4">
            <h3 className="font-semibold">Informações</h3>

            <div className="space-y-3">
              {ticket.assignee && (
                <div className="flex items-start gap-2 text-sm">
                  <User className="w-4 h-4 text-gray-400 mt-0.5" />
                  <div>
                    <p className="text-gray-600 dark:text-gray-400">Atendente:</p>
                    <p className="font-medium">{ticket.assignee.name}</p>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-2 text-sm">
                <Clock className="w-4 h-4 text-gray-400 mt-0.5" />
                <div>
                  <p className="text-gray-600 dark:text-gray-400">Criado em:</p>
                  <p className="font-medium">
                    {format(new Date(ticket.createdAt), "dd/MM/yyyy 'às' HH:mm", { locale: pt })}
                  </p>
                </div>
              </div>

              {ticket.updatedAt !== ticket.createdAt && (
                <div className="flex items-start gap-2 text-sm">
                  <Clock className="w-4 h-4 text-gray-400 mt-0.5" />
                  <div>
                    <p className="text-gray-600 dark:text-gray-400">Última atualização:</p>
                    <p className="font-medium">
                      {format(new Date(ticket.updatedAt), "dd/MM/yyyy 'às' HH:mm", { locale: pt })}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Status Message */}
          {ticket.status === 'aguardando_cliente' && (
            <div className="bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 rounded-xl p-4">
              <p className="text-sm font-medium text-purple-900 dark:text-purple-300">
                ⏰ Aguardando sua resposta
              </p>
              <p className="text-xs text-purple-700 dark:text-purple-400 mt-1">
                Nossa equipe está aguardando informações adicionais suas.
              </p>
            </div>
          )}

          {ticket.status === 'resolvido' && (
            <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl p-4">
              <p className="text-sm font-medium text-green-900 dark:text-green-300">
                ✓ Ticket Resolvido
              </p>
              <p className="text-xs text-green-700 dark:text-green-400 mt-1">
                Seu problema foi resolvido. Se tudo estiver OK, este ticket será fechado automaticamente.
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
