import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Search,
  ShoppingCart,
  Clock,
  ArrowRight,
  Home,
  ChevronRight,
  FolderOpen,
  Lock,
  AlertTriangle,
  AlertCircle,
  Settings,
  FileText,
  Paperclip,
  Upload,
  X,
  Mail,
  Calendar,
  Coins,
  PenSquare,
  Send
} from 'lucide-react'
import toast from 'react-hot-toast'
import catalogService from '../services/catalogService'
import api, { ticketService } from '../services/api'
import { useAuthStore } from '../store/authStore'
import Swal from 'sweetalert2'
import DynamicIcon from '../components/DynamicIcon'
import RichTextEditor from '../components/RichTextEditor'
import WatchersField from '../components/WatchersField'
import CategoryTreeSelect from '../components/CategoryTreeSelect'
import { formatEstimatedDelivery } from '../utils/ticketDisplay'

/**
 * NewTicket Component - Catálogo de Serviços + Abertura Manual Livre (Onda Q)
 */
const NewTicket = () => {
  const navigate = useNavigate()
  const { user } = useAuthStore()

  // Modo de abertura: 'catalog' | 'manual'
  const [creationMode, setCreationMode] = useState('catalog')

  // Estado do Catálogo
  const [categories, setCategories] = useState([])
  const [items, setItems] = useState([])
  const [currentCategory, setCurrentCategory] = useState(null)
  const [breadcrumb, setBreadcrumb] = useState([])
  const [selectedItem, setSelectedItem] = useState(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [showRequestModal, setShowRequestModal] = useState(false)
  const [formData, setFormData] = useState({})
  const [isDraggingCatalogFiles, setIsDraggingCatalogFiles] = useState(false)

  // Campos adicionais do catálogo
  const [additionalDetails, setAdditionalDetails] = useState('')
  const [attachments, setAttachments] = useState([])
  const [userPriority, setUserPriority] = useState('')
  const [expectedResolutionTime, setExpectedResolutionTime] = useState('')
  const [watchers, setWatchers] = useState([])

  // Access control
  const [effectiveAccess, setEffectiveAccess] = useState(null)
  const [hasNoAccess, setHasNoAccess] = useState(false)
  const [categoryTree, setCategoryTree] = useState([])

  // Estado da Abertura Manual Livre
  const [manualForm, setManualForm] = useState({
    subject: '',
    description: '',
    type: 'incidente',
    priority: 'media',
    catalogCategoryId: '',
    departmentId: '',
    assigneeId: ''
  })
  const [manualAttachments, setManualAttachments] = useState([])
  const [isDraggingManualFiles, setIsDraggingManualFiles] = useState(false)
  const [departments, setDepartments] = useState([])
  const [assignableUsers, setAssignableUsers] = useState([])

  useEffect(() => {
    loadEffectiveAccess()
    loadManualOptions()
  }, [])

  useEffect(() => {
    if (effectiveAccess !== null) {
      loadCatalog()
    }
  }, [effectiveAccess])

  useEffect(() => {
    if (categoryTree.length > 0) {
      if (currentCategory) {
        const current = findCategoryById(categoryTree, currentCategory.id)
        setCategories(current?.subcategories || [])
        loadItems(currentCategory.id)
      } else {
        setCategories(categoryTree)
        setItems([])
      }
    }
  }, [currentCategory, categoryTree])

  useEffect(() => {
    if (effectiveAccess === null || hasNoAccess) return

    const timer = setTimeout(() => {
      if (searchTerm.trim()) {
        loadItems(currentCategory?.id)
      } else if (currentCategory) {
        loadItems(currentCategory.id)
      } else {
        setItems([])
      }
    }, 250)

    return () => clearTimeout(timer)
  }, [searchTerm])

  const loadManualOptions = async () => {
    try {
      const [deptsRes, usersRes] = await Promise.all([
        api.get('/departments').catch(() => ({ data: { departments: [] } })),
        api.get('/users/assignable').catch(() => ({ data: { users: [] } }))
      ])
      setDepartments(deptsRes.data.departments || [])
      setAssignableUsers(usersRes.data.users || [])
    } catch {
      // Silencioso - campos opcionais
    }
  }

  const findCategoryById = (cats, id) => {
    for (const cat of cats) {
      if (cat.id === id) return cat
      if (cat.subcategories?.length > 0) {
        const found = findCategoryById(cat.subcategories, id)
        if (found) return found
      }
    }
    return null
  }

  const buildBreadcrumb = (cats, targetId, path = []) => {
    for (const cat of cats) {
      if (cat.id === targetId) return [...path, cat]
      if (cat.subcategories?.length > 0) {
        const found = buildBreadcrumb(cat.subcategories, targetId, [...path, cat])
        if (found) return found
      }
    }
    return null
  }

  const loadEffectiveAccess = async () => {
    try {
      const response = await catalogService.getEffectiveAccess()
      const accessData = response.data || response
      setEffectiveAccess(accessData)

      if (accessData?.accessMode === 'none') {
        setHasNoAccess(true)
        setCreationMode('manual')
        setLoading(false)
      }
    } catch (error) {
      console.error('Erro ao carregar permissões:', error)
      setEffectiveAccess({})
    }
  }

  const loadCatalog = async () => {
    if (hasNoAccess) {
      setLoading(false)
      return
    }

    setLoading(true)
    try {
      catalogService.clearCache()
      const categoriesRes = await catalogService.getCategories(false)
      const cats = categoriesRes.categories || []

      setCategoryTree(cats)
      setCategories(cats)
    } catch (error) {
      console.error('Erro ao carregar catálogo:', error)
      if (error.response?.status === 403) {
        handleAccessDenied(error.response?.data)
      } else {
        toast.error('Não foi possível carregar o catálogo. Pode abrir um ticket manual.')
      }
    } finally {
      setLoading(false)
    }
  }

  const loadItems = async (categoryId = null) => {
    if (hasNoAccess) return

    try {
      const params = {}
      if (categoryId) params.categoryId = categoryId
      if (searchTerm) params.search = searchTerm

      const response = await catalogService.getItems(params, false)
      setItems(response.items || [])
    } catch (error) {
      console.error('Erro ao carregar itens:', error)
      if (error.response?.status === 403) {
        handleAccessDenied(error.response?.data)
      }
    }
  }

  const navigateToCategory = (category) => {
    setCurrentCategory(category)
    if (category) {
      const path = buildBreadcrumb(categoryTree, category.id) || []
      setBreadcrumb(path)
    } else {
      setBreadcrumb([])
    }
    setSearchTerm('')
  }

  const navigateToRoot = () => {
    setCurrentCategory(null)
    setBreadcrumb([])
    setCategories(categoryTree)
    setItems([])
    setSearchTerm('')
  }

  const handleAccessDenied = (errorData) => {
    const message = errorData?.message || 'Não tem permissão para aceder a este recurso'
    Swal.fire({
      icon: 'error',
      title: 'Acesso Negado',
      text: message,
      confirmButtonColor: '#6366f1'
    })
  }

  const resetCatalogModal = () => {
    setShowRequestModal(false)
    setSelectedItem(null)
    setFormData({})
    setAdditionalDetails('')
    setAttachments([])
    setUserPriority('')
    setExpectedResolutionTime('')
    setWatchers([])
  }

  const handleRequestService = async (item) => {
    try {
      const hasAccess = await catalogService.hasAccessToItem(item.id)
      if (!hasAccess) {
        handleAccessDenied({ message: 'Não tem permissão para solicitar este serviço' })
        return
      }
    } catch (error) {
      console.warn('Não foi possível verificar acesso ao item:', error)
    }

    setSelectedItem(item)
    setFormData({})
    setAdditionalDetails('')
    setAttachments([])
    setUserPriority('')
    setExpectedResolutionTime('')
    setWatchers([])
    setShowRequestModal(true)
  }

  const handleSubmitRequest = async (e) => {
    e.preventDefault()
    if (submitting || !selectedItem) return

    setSubmitting(true)
    try {
      const requestData = {
        ...formData,
        additionalDetails,
        userPriority,
        expectedResolutionTime,
        watchers: watchers.map((w) => w.email)
      }

      const response = await catalogService.createTicketFromItem(selectedItem.id, requestData, attachments)

      toast.success(
        response.requiresApproval
          ? 'Solicitação enviada para aprovação!'
          : 'Ticket criado com sucesso!'
      )

      resetCatalogModal()

      if (response.ticket?.id) {
        navigate(`/tickets/${response.ticket.id}`)
      }
    } catch (error) {
      if (error.response?.status === 403) {
        handleAccessDenied(error.response?.data)
        resetCatalogModal()
      } else {
        toast.error(error.response?.data?.error || 'Erro ao criar ticket')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const validateAndFilterFiles = (fileList) => {
    const files = Array.from(fileList || [])
    const maxSize = 10 * 1024 * 1024
    return files.filter((file) => {
      if (file.size > maxSize) {
        toast.error(`${file.name} excede o tamanho máximo de 10MB`)
        return false
      }
      return true
    })
  }

  const handleFileUpload = (e) => {
    const valid = validateAndFilterFiles(e.target.files)
    setAttachments((prev) => [...prev, ...valid])
    e.target.value = ''
  }

  const handleManualFileUpload = (e) => {
    const valid = validateAndFilterFiles(e.target.files)
    setManualAttachments((prev) => [...prev, ...valid].slice(0, 5))
    e.target.value = ''
  }

  const handleSubmitManualTicket = async (e) => {
    e.preventDefault()
    if (submitting) return

    const plainDesc = String(manualForm.description || '').replace(/<[^>]*>/g, '').trim()
    if (manualForm.subject.trim().length < 5) {
      toast.error('O assunto deve ter pelo menos 5 caracteres')
      return
    }
    if (plainDesc.length < 10) {
      toast.error('A descrição deve ter pelo menos 10 caracteres')
      return
    }

    setSubmitting(true)
    try {
      const response = await ticketService.create({
        subject: manualForm.subject.trim(),
        description: manualForm.description,
        type: manualForm.type,
        priority: manualForm.priority,
        catalogCategoryId: manualForm.catalogCategoryId || undefined,
        departmentId: manualForm.departmentId || undefined,
        assigneeId: manualForm.assigneeId || undefined,
        source: 'portal'
      })

      const createdTicket = response.ticket
      if (manualAttachments.length > 0 && createdTicket?.id) {
        try {
          await ticketService.uploadAttachments(createdTicket.id, manualAttachments)
        } catch {
          toast.error('Ticket criado, mas houve erro ao enviar anexos.')
        }
      }

      toast.success(`Ticket ${createdTicket?.ticketNumber || ''} criado com sucesso!`)
      if (createdTicket?.id) {
        navigate(`/tickets/${createdTicket.id}`)
      } else {
        navigate('/tickets')
      }
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao criar ticket manual')
    } finally {
      setSubmitting(false)
    }
  }

  const renderFormField = (field) => {
    const commonClasses =
      'w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500'

    switch (field.type) {
      case 'text':
      case 'email':
      case 'url':
      case 'tel':
        return (
          <input
            type={field.type}
            value={formData[field.name] || ''}
            onChange={(e) => setFormData({ ...formData, [field.name]: e.target.value })}
            required={field.required}
            placeholder={field.placeholder}
            className={commonClasses}
          />
        )
      case 'textarea':
        return (
          <textarea
            value={formData[field.name] || ''}
            onChange={(e) => setFormData({ ...formData, [field.name]: e.target.value })}
            required={field.required}
            placeholder={field.placeholder}
            rows={field.rows || 4}
            className={commonClasses}
          />
        )
      case 'number':
        return (
          <input
            type="number"
            value={formData[field.name] ?? ''}
            onChange={(e) => setFormData({ ...formData, [field.name]: e.target.value })}
            required={field.required}
            min={field.min}
            max={field.max}
            className={commonClasses}
          />
        )
      case 'select':
        return (
          <select
            value={formData[field.name] || ''}
            onChange={(e) => setFormData({ ...formData, [field.name]: e.target.value })}
            required={field.required}
            className={commonClasses}
          >
            <option value="">Selecione...</option>
            {(field.options || []).map((option, idx) => {
              const val = typeof option === 'object' ? option.value : option
              const lbl = typeof option === 'object' ? option.label : option
              return (
                <option key={val || idx} value={val}>
                  {lbl}
                </option>
              )
            })}
          </select>
        )
      case 'checkbox':
        return (
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(formData[field.name])}
              onChange={(e) => setFormData({ ...formData, [field.name]: e.target.checked })}
              className="rounded text-primary-600"
            />
            <span className="text-sm">{field.placeholder || field.label}</span>
          </label>
        )
      case 'date':
      case 'datetime-local':
        return (
          <input
            type={field.type}
            value={formData[field.name] || ''}
            onChange={(e) => setFormData({ ...formData, [field.name]: e.target.value })}
            required={field.required}
            className={commonClasses}
          />
        )
      default:
        return (
          <input
            type="text"
            value={formData[field.name] || ''}
            onChange={(e) => setFormData({ ...formData, [field.name]: e.target.value })}
            required={field.required}
            placeholder={field.placeholder}
            className={commonClasses}
          />
        )
    }
  }

  const renderBreadcrumb = () => {
    if (breadcrumb.length === 0 && !currentCategory) return null

    return (
      <nav className="flex items-center gap-2 text-sm mb-4 flex-wrap">
        <button
          type="button"
          onClick={navigateToRoot}
          className="flex items-center gap-1 text-primary-600 hover:text-primary-700 font-medium"
        >
          <Home className="w-4 h-4" />
          <span>Catálogo</span>
        </button>
        {breadcrumb.map((cat, index) => (
          <div key={cat.id} className="flex items-center gap-2">
            <ChevronRight className="w-4 h-4 text-gray-400" />
            {index === breadcrumb.length - 1 ? (
              <span className="text-gray-900 dark:text-white font-medium">{cat.name}</span>
            ) : (
              <button
                type="button"
                onClick={() => navigateToCategory(cat)}
                className="text-primary-600 hover:text-primary-700"
              >
                {cat.name}
              </button>
            )}
          </div>
        ))}
      </nav>
    )
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600" />
      </div>
    )
  }

  const hasSubcategories = categories.length > 0
  const hasItems = items.length > 0

  return (
    <div className="space-y-6">
      {/* Header + Mode Switcher (Catálogo vs Abertura Manual Livre) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white">Novo Ticket</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1 text-sm sm:text-base">
            {creationMode === 'catalog'
              ? 'Selecione um serviço do catálogo ou mude para abertura manual livre'
              : 'Registe diretamente um incidente ou pedido interno sem restrição de catálogo'}
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-1 self-start">
          <button
            type="button"
            disabled={hasNoAccess}
            onClick={() => setCreationMode('catalog')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
              creationMode === 'catalog'
                ? 'bg-white dark:bg-gray-700 text-primary-600 dark:text-primary-400 shadow-sm'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
            }`}
          >
            <ShoppingCart className="w-4 h-4" />
            Catálogo de Serviços
          </button>
          <button
            type="button"
            onClick={() => setCreationMode('manual')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              creationMode === 'manual'
                ? 'bg-white dark:bg-gray-700 text-primary-600 dark:text-primary-400 shadow-sm'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
            }`}
          >
            <PenSquare className="w-4 h-4" />
            Ticket Manual Livre
          </button>
        </div>
      </div>

      {/* MODO MANUAL LIVRE */}
      {creationMode === 'manual' ? (
        <form
          onSubmit={handleSubmitManualTicket}
          className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6 space-y-5 max-w-4xl"
        >
          {hasNoAccess && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0" />
              O acesso ao catálogo está restrito para a sua conta — pode registar o ticket diretamente abaixo.
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
              Assunto *
            </label>
            <input
              type="text"
              required
              minLength={5}
              value={manualForm.subject}
              onChange={(e) => setManualForm({ ...manualForm, subject: e.target.value })}
              placeholder="Ex: Falha de ligação ao servidor de faturação"
              className="w-full px-4 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                Tipo
              </label>
              <select
                value={manualForm.type}
                onChange={(e) => setManualForm({ ...manualForm, type: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm"
              >
                <option value="incidente">Incidente</option>
                <option value="suporte">Suporte</option>
                <option value="requisicao">Requisição</option>
                <option value="problema">Problema</option>
                <option value="mudanca">Mudança</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                Prioridade
              </label>
              <select
                value={manualForm.priority}
                onChange={(e) => setManualForm({ ...manualForm, priority: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm"
              >
                <option value="baixa">Baixa</option>
                <option value="media">Média</option>
                <option value="alta">Alta</option>
                <option value="urgente">Urgente</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                Departamento
              </label>
              <select
                value={manualForm.departmentId}
                onChange={(e) => setManualForm({ ...manualForm, departmentId: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm"
              >
                <option value="">Selecionar...</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                Responsável
              </label>
              <select
                value={manualForm.assigneeId}
                onChange={(e) => setManualForm({ ...manualForm, assigneeId: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm"
              >
                <option value="">Não atribuído</option>
                {user?.id && <option value={user.id}>Atribuir a mim ({user.name})</option>}
                {assignableUsers
                  .filter((u) => u.id !== user?.id)
                  .map((u) => (
                    <option key={u.id} value={u.id}>{u.name}</option>
                  ))}
              </select>
            </div>
          </div>

          {categoryTree.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                Categoria (opcional)
              </label>
              <CategoryTreeSelect
                categories={categoryTree}
                value={manualForm.catalogCategoryId}
                onChange={(value) => setManualForm({ ...manualForm, catalogCategoryId: value })}
                placeholder="Selecionar categoria..."
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
              Descrição Detalhada *
            </label>
            <RichTextEditor
              value={manualForm.description}
              onChange={(val) => setManualForm({ ...manualForm, description: val })}
              placeholder="Descreva o incidente, passos para reproduzir, impacto ou pedido..."
              minHeight="200px"
            />
          </div>

          {/* Anexos com Drag-and-Drop real */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
              Anexos (opcional, máx. 5 ficheiros)
            </label>
            <label
              onDragOver={(e) => {
                e.preventDefault()
                setIsDraggingManualFiles(true)
              }}
              onDragLeave={() => setIsDraggingManualFiles(false)}
              onDrop={(e) => {
                e.preventDefault()
                setIsDraggingManualFiles(false)
                const valid = validateAndFilterFiles(e.dataTransfer.files)
                setManualAttachments((prev) => [...prev, ...valid].slice(0, 5))
              }}
              className={`flex items-center justify-center gap-2 w-full p-4 border-2 border-dashed rounded-lg transition-colors cursor-pointer ${
                isDraggingManualFiles
                  ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                  : 'border-gray-300 dark:border-gray-600 hover:border-primary-500'
              }`}
            >
              <Upload className="w-5 h-5 text-gray-400" />
              <span className="text-sm text-gray-600 dark:text-gray-400">
                Clique para selecionar ficheiros ou arraste para aqui (máx. 10MB)
              </span>
              <input
                type="file"
                multiple
                onChange={handleManualFileUpload}
                className="hidden"
                accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
              />
            </label>
            {manualAttachments.length > 0 && (
              <div className="space-y-2">
                {manualAttachments.map((file, idx) => (
                  <div key={`${file.name}-${idx}`} className="flex items-center justify-between p-2 bg-gray-50 dark:bg-gray-700 rounded-lg">
                    <div className="flex items-center gap-2 min-w-0">
                      <Paperclip className="w-4 h-4 text-gray-400 shrink-0" />
                      <span className="text-sm truncate">{file.name}</span>
                      <span className="text-xs text-gray-500">({(file.size / 1024).toFixed(1)} KB)</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setManualAttachments((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1 hover:bg-gray-200 dark:hover:bg-gray-600 rounded"
                    >
                      <X className="w-4 h-4 text-gray-500" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-gray-200 dark:border-gray-700">
            <button
              type="button"
              onClick={() => navigate('/tickets')}
              className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm font-medium hover:bg-gray-50 dark:hover:bg-gray-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-semibold disabled:opacity-50 transition-colors"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'A criar...' : 'Criar Ticket'}
            </button>
          </div>
        </form>
      ) : (
        /* MODO CATÁLOGO DE SERVIÇOS */
        <>
          {renderBreadcrumb()}

          {/* Search com Clear X */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Buscar serviços no catálogo..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-10 py-3 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Limpar pesquisa"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Categories Grid */}
          {hasSubcategories && !searchTerm && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {categories.map((category) => {
                const hasChildren = category.subcategories?.length > 0
                const baseColor = category.color && /^#[0-9A-Fa-f]{6}$/.test(category.color)
                  ? category.color
                  : '#3B82F6'
                return (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => navigateToCategory(category)}
                    style={{
                      background: `linear-gradient(135deg, ${baseColor}, ${baseColor}dd)`
                    }}
                    className="rounded-2xl min-h-[190px] p-6 text-white flex flex-col justify-between text-center hover:shadow-lg hover:-translate-y-0.5 transition-all group"
                  >
                    <div className="flex flex-col items-center">
                      <div className="w-14 h-14 bg-white/20 rounded-full flex items-center justify-center mb-3 group-hover:bg-white/30 transition-colors">
                        <DynamicIcon
                          icon={category.icon}
                          className="w-7 h-7 text-white"
                          fallback="FolderOpen"
                        />
                      </div>
                      <h3 className="text-lg font-bold mb-1">{category.name}</h3>
                      <p className="text-sm opacity-90 line-clamp-2">
                        {category.description || `Serviços de ${category.name.toLowerCase()}`}
                      </p>
                    </div>
                    <div className="text-xs font-medium mt-4 pt-3 border-t border-white/20 flex items-center justify-center gap-2 opacity-95">
                      {hasChildren ? (
                        <>
                          <FolderOpen className="w-4 h-4" />
                          <span>
                            {category.subcategories.length} subcategoria{category.subcategories.length !== 1 ? 's' : ''}
                          </span>
                        </>
                      ) : category.totalItemCount > 0 || category.itemCount > 0 ? (
                        <span>
                          {category.totalItemCount || category.itemCount} serviço{(category.totalItemCount || category.itemCount) !== 1 ? 's' : ''}
                        </span>
                      ) : (
                        <span>Ver serviços</span>
                      )}
                      <ChevronRight className="w-4 h-4" />
                    </div>
                  </button>
                )
              })}
            </div>
          )}

          {/* Empty State - No categories */}
          {!hasSubcategories && !hasItems && !searchTerm && !currentCategory && (
            <div className="text-center py-12 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
              <ShoppingCart className="w-14 h-14 mx-auto text-gray-400 mb-3" />
              <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-1">
                Nenhuma categoria disponível no catálogo
              </h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
                Pode abrir diretamente um ticket manual sem depender do catálogo.
              </p>
              <button
                type="button"
                onClick={() => setCreationMode('manual')}
                className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium"
              >
                <PenSquare className="w-4 h-4" />
                Abrir Ticket Manual
              </button>
            </div>
          )}

          {/* Items Grid */}
          {(currentCategory || searchTerm) && (
            <>
              {items.length === 0 ? (
                <div className="text-center py-12 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
                  <ShoppingCart className="w-14 h-14 mx-auto text-gray-400 mb-3" />
                  <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-1">
                    Nenhum serviço encontrado
                  </h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
                    {searchTerm
                      ? 'Não encontrámos serviços para esta pesquisa.'
                      : hasSubcategories
                        ? 'Navegue pelas subcategorias acima ou abra um ticket manual.'
                        : 'Não existem serviços nesta categoria.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setCreationMode('manual')}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium"
                  >
                    <PenSquare className="w-4 h-4" />
                    Abrir Ticket Manual Livre
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {items.map((item) => {
                    const deliveryLabel = formatEstimatedDelivery(item.estimatedDeliveryTime)
                    return (
                      <div
                        key={item.id}
                        className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden hover:shadow-lg transition-shadow flex flex-col"
                      >
                        <div className="p-6 flex-1 flex flex-col">
                          <div className="flex items-start justify-between mb-3">
                            <div className="flex items-center gap-3">
                              <div
                                className="p-2 rounded-lg"
                                style={{ backgroundColor: item.category?.color ? `${item.category.color}20` : '#3B82F620' }}
                              >
                                <DynamicIcon
                                  icon={item.icon || item.category?.icon || 'ShoppingCart'}
                                  className="w-6 h-6"
                                  style={{ color: item.category?.color || '#3B82F6' }}
                                  fallback="ShoppingCart"
                                />
                              </div>
                              <div>
                                <h3 className="font-semibold text-gray-900 dark:text-white">
                                  {item.name}
                                </h3>
                                {item.category && (
                                  <span className="text-xs text-gray-500">{item.category.name}</span>
                                )}
                              </div>
                            </div>
                          </div>

                          <p className="text-sm text-gray-600 dark:text-gray-400 mb-4 line-clamp-2 flex-1">
                            {item.shortDescription}
                          </p>

                          <div className="space-y-1.5 mb-4">
                            {deliveryLabel && (
                              <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-400">
                                <Clock className="w-4 h-4" />
                                <span>Prazo estimado: {deliveryLabel}</span>
                              </div>
                            )}
                            {item.requiresApproval && (
                              <div className="flex items-center gap-2 text-xs text-amber-600 dark:text-amber-400 font-medium">
                                <AlertTriangle className="w-4 h-4" />
                                <span>Requer aprovação</span>
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRequestService(item)}
                            className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium transition-colors"
                          >
                            <span>Solicitar</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* Request Modal (Catálogo) */}
      {showRequestModal && selectedItem && (
        <div className="modal-overlay" onClick={() => !submitting && resetCatalogModal()}>
          <div
            className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-primary-600 px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 bg-white/20 rounded-lg shrink-0">
                  <DynamicIcon
                    icon={selectedItem.icon || selectedItem.category?.icon || 'ShoppingCart'}
                    className="w-6 h-6 text-white"
                    fallback="ShoppingCart"
                  />
                </div>
                <div className="min-w-0">
                  <h2 className="text-xl font-bold text-white truncate">{selectedItem.name}</h2>
                  {selectedItem.shortDescription && (
                    <p className="text-sm text-blue-100 mt-0.5 line-clamp-1">
                      {selectedItem.shortDescription}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={resetCatalogModal}
                aria-label="Fechar modal"
                className="p-1.5 hover:bg-white/20 rounded-lg transition-colors shrink-0"
              >
                <X className="w-5 h-5 text-white" />
              </button>
            </div>

            {/* Body com form vinculado ao botão submit no footer */}
            <div className="flex-1 overflow-y-auto">
              <form id="catalog-request-form" onSubmit={handleSubmitRequest} className="p-6 space-y-6">
                {selectedItem.fullDescription && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-primary-600 dark:text-primary-400">
                      <AlertCircle className="w-5 h-5" />
                      <h3 className="font-semibold">Sobre este serviço</h3>
                    </div>
                    <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed pl-7">
                      {selectedItem.fullDescription}
                    </p>
                  </div>
                )}

                {(selectedItem.estimatedDeliveryTime || Number(selectedItem.estimatedCost) > 0) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pl-7">
                    {selectedItem.estimatedDeliveryTime && (
                      <div className="p-3 bg-gray-50 dark:bg-gray-700 rounded-lg border border-gray-200 dark:border-gray-600">
                        <div className="flex items-center gap-2 text-gray-600 dark:text-gray-400 mb-1">
                          <Clock className="w-4 h-4" />
                          <span className="text-xs font-medium">Prazo de Entrega</span>
                        </div>
                        <div className="text-lg font-bold text-gray-900 dark:text-white">
                          {formatEstimatedDelivery(selectedItem.estimatedDeliveryTime)}
                        </div>
                      </div>
                    )}

                    {Number(selectedItem.estimatedCost) > 0 && (
                      <div className="p-3 bg-gray-50 dark:bg-gray-700 rounded-lg border border-gray-200 dark:border-gray-600">
                        <div className="flex items-center gap-2 text-gray-600 dark:text-gray-400 mb-1">
                          <Coins className="w-4 h-4" />
                          <span className="text-xs font-medium">Custo Estimado</span>
                        </div>
                        <div className="text-lg font-bold text-gray-900 dark:text-white">
                          {Number(selectedItem.estimatedCost).toLocaleString('pt-PT', { minimumFractionDigits: 2 })}{' '}
                          {selectedItem.costCurrency || 'AOA'}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Custom Fields */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-primary-600 dark:text-primary-400 mb-3">
                    <Settings className="w-5 h-5" />
                    <h3 className="font-semibold">Informações da Solicitação</h3>
                  </div>

                  {selectedItem.customFields && selectedItem.customFields.length > 0 ? (
                    <div className="space-y-4 pl-7">
                      {selectedItem.customFields.map((field) => (
                        <div key={field.name}>
                          <label className="block text-sm font-medium mb-2 text-gray-700 dark:text-gray-300">
                            {field.label}
                            {field.required && <span className="text-red-500 ml-1">*</span>}
                          </label>
                          {field.description && (
                            <p className="text-xs text-gray-500 mb-2">{field.description}</p>
                          )}
                          {renderFormField(field)}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="ml-7 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg text-center">
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        ✓ Este serviço não requer campos obrigatórios adicionais
                      </p>
                    </div>
                  )}
                </div>

                {/* Detalhes Adicionais */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-primary-600 dark:text-primary-400">
                    <FileText className="w-5 h-5" />
                    <h3 className="font-semibold">Detalhes Adicionais</h3>
                  </div>
                  <div className="pl-7">
                    <RichTextEditor
                      value={additionalDetails}
                      onChange={setAdditionalDetails}
                      placeholder="Descreva detalhadamente a sua necessidade..."
                      minHeight="160px"
                    />
                  </div>
                </div>

                {/* Upload de Ficheiros com Drag-and-Drop real */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-primary-600 dark:text-primary-400">
                    <Paperclip className="w-5 h-5" />
                    <h3 className="font-semibold">Anexos</h3>
                  </div>
                  <div className="pl-7 space-y-3">
                    <label
                      onDragOver={(e) => {
                        e.preventDefault()
                        setIsDraggingCatalogFiles(true)
                      }}
                      onDragLeave={() => setIsDraggingCatalogFiles(false)}
                      onDrop={(e) => {
                        e.preventDefault()
                        setIsDraggingCatalogFiles(false)
                        const valid = validateAndFilterFiles(e.dataTransfer.files)
                        setAttachments((prev) => [...prev, ...valid])
                      }}
                      className={`flex items-center justify-center gap-2 w-full p-4 border-2 border-dashed rounded-lg transition-colors cursor-pointer ${
                        isDraggingCatalogFiles
                          ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                          : 'border-gray-300 dark:border-gray-600 hover:border-primary-500'
                      }`}
                    >
                      <Upload className="w-5 h-5 text-gray-400" />
                      <span className="text-sm text-gray-600 dark:text-gray-400">
                        Clique para selecionar ficheiros ou arraste aqui
                      </span>
                      <input
                        type="file"
                        multiple
                        onChange={handleFileUpload}
                        className="hidden"
                        accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
                      />
                    </label>

                    {attachments.length > 0 && (
                      <div className="space-y-2">
                        {attachments.map((file, index) => (
                          <div key={index} className="flex items-center justify-between p-2 bg-gray-50 dark:bg-gray-700 rounded-lg">
                            <div className="flex items-center gap-2 flex-1 min-w-0">
                              <Paperclip className="w-4 h-4 text-gray-400 flex-shrink-0" />
                              <span className="text-sm text-gray-700 dark:text-gray-300 truncate">{file.name}</span>
                              <span className="text-xs text-gray-500">({(file.size / 1024).toFixed(1)} KB)</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== index))}
                              className="p-1 hover:bg-gray-200 dark:hover:bg-gray-600 rounded"
                            >
                              <X className="w-4 h-4 text-gray-500" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Urgência e Prazo */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pl-7">
                  <div>
                    <label className="block text-sm font-medium mb-1.5 flex items-center gap-1.5 text-gray-700 dark:text-gray-300">
                      <AlertTriangle className="w-4 h-4 text-primary-600" />
                      Urgência
                    </label>
                    <select
                      value={userPriority}
                      onChange={(e) => setUserPriority(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm"
                    >
                      <option value="">Padrão do serviço</option>
                      <option value="baixa">🟢 Baixa</option>
                      <option value="media">🟡 Média</option>
                      <option value="alta">🟠 Alta</option>
                      <option value="critica">🔴 Crítica</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1.5 flex items-center gap-1.5 text-gray-700 dark:text-gray-300">
                      <Calendar className="w-4 h-4 text-primary-600" />
                      Prazo Esperado
                    </label>
                    <input
                      type="date"
                      value={expectedResolutionTime}
                      onChange={(e) => setExpectedResolutionTime(e.target.value)}
                      min={new Date().toISOString().split('T')[0]}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm"
                    />
                  </div>
                </div>

                {/* Notificar Outras Pessoas */}
                <div className="border-t border-gray-200 dark:border-gray-700 pt-4 bg-primary-50 dark:bg-primary-900/10 p-4 rounded-lg">
                  <h3 className="text-sm font-semibold text-primary-800 dark:text-primary-200 flex items-center gap-2 mb-2">
                    <Mail className="w-4 h-4" />
                    Notificar Outras Pessoas (Observadores)
                  </h3>
                  <WatchersField
                    watchers={watchers}
                    onChange={setWatchers}
                    placeholder="Digite emails de pessoas que devem ser notificadas..."
                  />
                </div>
              </form>
            </div>

            {/* Footer — Submit ligado via form="catalog-request-form" para validação HTML5 real */}
            <div className="border-t border-gray-200 dark:border-gray-700 p-5 bg-gray-50 dark:bg-gray-800">
              {selectedItem.requiresApproval && (
                <div className="mb-3 p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg">
                  <p className="text-xs sm:text-sm text-amber-800 dark:text-amber-300 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    Esta solicitação será enviada para aprovação antes de iniciar o atendimento.
                  </p>
                </div>
              )}

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={resetCatalogModal}
                  className="flex-1 px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors text-sm font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  form="catalog-request-form"
                  disabled={submitting}
                  className="flex-1 px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg transition-colors text-sm font-semibold"
                >
                  {submitting
                    ? 'A enviar...'
                    : selectedItem.requiresApproval
                      ? 'Enviar para Aprovação'
                      : 'Criar Ticket'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default NewTicket
