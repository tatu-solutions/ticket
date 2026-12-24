import { useState, useEffect, useMemo } from 'react'
import {
  Plus,
  Edit2,
  Trash2,
  ShoppingCart,
  Settings,
  TrendingUp,
  X,
  Box,
  FileText,
  Clock,
  AlertCircle,
  Search,
  Copy,
  Coins,
  Tag,
  ShieldCheck,
  ChevronLeft,
  ChevronRight
} from 'lucide-react'
import api from '../services/api'
import toast from 'react-hot-toast'
import Modal from '../components/Modal'
import { confirmDelete } from '../utils/alerts'
import PermissionGate from '../components/PermissionGate'
import CategoryTreeSelect from '../components/CategoryTreeSelect'
import DynamicIcon from '../components/DynamicIcon'
import CatalogFormBuilder, { normalizeCustomFields } from '../components/CatalogFormBuilder'

const ICON_SUGGESTIONS = [
  'Box', 'Laptop', 'Monitor', 'Smartphone', 'Key', 'Shield',
  'Wifi', 'Mail', 'Database', 'Cloud', 'Wrench', 'Printer',
  'Users', 'FileText', 'CreditCard', 'Headphones', 'HardDrive', 'Settings'
]

const ITEM_TYPE_OPTIONS = [
  { value: 'service', label: 'Serviço' },
  { value: 'request', label: 'Requisição' },
  { value: 'incident', label: 'Incidente' },
  { value: 'support', label: 'Suporte' }
]

const ITEMS_PER_PAGE = 10

const ServiceCatalog = () => {
  const [activeTab, setActiveTab] = useState('items') // items, statistics
  const [categories, setCategories] = useState([])
  const [items, setItems] = useState([])
  const [statistics, setStatistics] = useState(null)
  const [loading, setLoading] = useState(true)

  // Filtros e paginação na tabela de itens
  const [searchQuery, setSearchQuery] = useState('')
  const [filterCategory, setFilterCategory] = useState('')
  const [filterStatus, setFilterStatus] = useState('all') // 'all' | 'active' | 'inactive'
  const [currentPage, setCurrentPage] = useState(1)

  // Dados configuráveis (SLAs, Prioridades, Tipos, Aprovadores)
  const [slas, setSlas] = useState([])
  const [priorities, setPriorities] = useState([])
  const [types, setTypes] = useState([])
  const [approvers, setApprovers] = useState([])

  // Estrutura organizacional
  const [directions, setDirections] = useState([])
  const [departments, setDepartments] = useState([])
  const [sections, setSections] = useState([])

  // Modal Item
  const [showItemModal, setShowItemModal] = useState(false)
  const [editingItem, setEditingItem] = useState(null)

  const formatSLATime = (minutes) => {
    if (!minutes) return '-'
    if (minutes < 60) return `${minutes}min`
    if (minutes < 1440) return `${Math.floor(minutes / 60)}h`
    return `${Math.floor(minutes / 1440)}d`
  }

  const formatSLALabel = (sla) => {
    const response = formatSLATime(sla.responseTimeMinutes)
    const resolution = formatSLATime(sla.resolutionTimeMinutes)
    return `${sla.name} (${response} resposta / ${resolution} resolução)`
  }

  const emptyItemForm = () => ({
    categoryId: categories[0]?.id || '',
    name: '',
    shortDescription: '',
    fullDescription: '',
    icon: 'Box',
    itemType: 'service',
    slaId: '',
    priorityId: '',
    typeId: '',
    defaultDirectionId: '',
    defaultDepartmentId: '',
    defaultSectionId: '',
    defaultTicketCategoryId: '',
    defaultPriority: 'media',
    requiresApproval: false,
    defaultApproverId: '',
    assignedDepartmentId: '',
    estimatedCost: '',
    costCurrency: 'AOA',
    estimatedDeliveryTime: '',
    keywordsText: '',
    customFields: [],
    isPublic: true,
    isActive: true,
    order: 0
  })

  const [itemForm, setItemForm] = useState(emptyItemForm)

  useEffect(() => {
    loadData()
    loadConfigOptions()
  }, [activeTab])

  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, filterCategory, filterStatus])

  const loadConfigOptions = async () => {
    try {
      const [slasRes, prioritiesRes, typesRes, directionsRes, departmentsRes, sectionsRes, usersRes] = await Promise.all([
        api.get('/slas'),
        api.get('/priorities'),
        api.get('/types'),
        api.get('/organizational-structure/directions'),
        api.get('/organizational-structure/departments'),
        api.get('/organizational-structure/sections'),
        api.get('/users/assignable').catch(() => ({ data: { users: [] } }))
      ])
      setSlas(slasRes.data.slas || [])
      setPriorities(prioritiesRes.data.priorities || [])
      setTypes(typesRes.data.types || [])
      setDirections(directionsRes.data.directions || [])
      setDepartments(departmentsRes.data.departments || [])
      setSections(sectionsRes.data.sections || [])
      setApprovers(usersRes.data.users || [])
    } catch (error) {
      console.error('Erro ao carregar opções de configuração:', error)
    }
  }

  const loadData = async () => {
    setLoading(true)
    try {
      if (activeTab === 'items') {
        const [catRes, itemsRes] = await Promise.all([
          api.get('/catalog/categories?includeInactive=true'),
          api.get('/catalog/items?includeInactive=true')
        ])
        setCategories(catRes.data.categories || [])
        setItems(itemsRes.data.items || [])
      } else if (activeTab === 'statistics') {
        const statsRes = await api.get('/catalog/statistics')
        setStatistics(statsRes.data.statistics)
      }
    } catch (error) {
      console.error('Erro ao carregar dados:', error)
      toast.error('Erro ao carregar dados')
    } finally {
      setLoading(false)
    }
  }

  // Filtros encadeados Direção -> Departamento -> Secção
  const filteredDepartments = useMemo(() => {
    if (!itemForm.defaultDirectionId) return departments
    return departments.filter((d) => d.directionId === itemForm.defaultDirectionId)
  }, [departments, itemForm.defaultDirectionId])

  const filteredSections = useMemo(() => {
    if (!itemForm.defaultDepartmentId) return sections
    return sections.filter((s) => s.departmentId === itemForm.defaultDepartmentId)
  }, [sections, itemForm.defaultDepartmentId])

  // Filtros e paginação dos itens na listagem
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return items.filter((item) => {
      if (filterCategory && item.categoryId !== filterCategory) return false
      if (filterStatus === 'active' && !item.isActive) return false
      if (filterStatus === 'inactive' && item.isActive) return false
      if (q) {
        const hay = `${item.name || ''} ${item.shortDescription || ''} ${item.category?.name || ''} ${(item.keywords || []).join(' ')}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [items, searchQuery, filterCategory, filterStatus])

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / ITEMS_PER_PAGE))
  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE
    return filteredItems.slice(start, start + ITEMS_PER_PAGE)
  }, [filteredItems, currentPage])

  // ==================== AÇÕES DE ITENS ====================

  const handleCreateItem = () => {
    setItemForm(emptyItemForm())
    setEditingItem(null)
    setShowItemModal(true)
  }

  const handleEditItem = (item) => {
    setItemForm({
      categoryId: item.categoryId || '',
      name: item.name || '',
      shortDescription: item.shortDescription || '',
      fullDescription: item.fullDescription || '',
      icon: item.icon || 'Box',
      itemType: item.itemType || 'service',
      slaId: item.slaId || '',
      priorityId: item.priorityId || '',
      typeId: item.typeId || '',
      defaultTicketCategoryId: item.defaultTicketCategoryId || '',
      defaultPriority: item.defaultPriority || 'media',
      requiresApproval: Boolean(item.requiresApproval),
      defaultApproverId: item.defaultApproverId || '',
      defaultDirectionId: item.defaultDirectionId || '',
      defaultDepartmentId: item.defaultDepartmentId || '',
      defaultSectionId: item.defaultSectionId || '',
      assignedDepartmentId: item.assignedDepartmentId || '',
      estimatedCost: item.estimatedCost ?? '',
      costCurrency: item.costCurrency || 'AOA',
      estimatedDeliveryTime: item.estimatedDeliveryTime ?? '',
      keywordsText: Array.isArray(item.keywords) ? item.keywords.join(', ') : '',
      customFields: Array.isArray(item.customFields) ? item.customFields : [],
      isPublic: item.isPublic !== false,
      isActive: item.isActive !== false,
      order: item.order || 0
    })
    setEditingItem(item)
    setShowItemModal(true)
  }

  const handleDuplicateItem = (item) => {
    setItemForm({
      categoryId: item.categoryId || '',
      name: `${item.name} (Cópia)`,
      shortDescription: item.shortDescription || '',
      fullDescription: item.fullDescription || '',
      icon: item.icon || 'Box',
      itemType: item.itemType || 'service',
      slaId: item.slaId || '',
      priorityId: item.priorityId || '',
      typeId: item.typeId || '',
      defaultTicketCategoryId: item.defaultTicketCategoryId || '',
      defaultPriority: item.defaultPriority || 'media',
      requiresApproval: Boolean(item.requiresApproval),
      defaultApproverId: item.defaultApproverId || '',
      defaultDirectionId: item.defaultDirectionId || '',
      defaultDepartmentId: item.defaultDepartmentId || '',
      defaultSectionId: item.defaultSectionId || '',
      assignedDepartmentId: item.assignedDepartmentId || '',
      estimatedCost: item.estimatedCost ?? '',
      costCurrency: item.costCurrency || 'AOA',
      estimatedDeliveryTime: item.estimatedDeliveryTime ?? '',
      keywordsText: Array.isArray(item.keywords) ? item.keywords.join(', ') : '',
      customFields: Array.isArray(item.customFields) ? item.customFields.map((f) => ({ ...f })) : [],
      isPublic: item.isPublic !== false,
      isActive: true,
      order: (item.order || 0) + 1
    })
    setEditingItem(null)
    setShowItemModal(true)
  }

  const handleToggleItemActive = async (item) => {
    try {
      await api.put(`/catalog/items/${item.id}`, { isActive: !item.isActive })
      toast.success(item.isActive ? 'Item desativado!' : 'Item reativado!')
      loadData()
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao alterar estado do item')
    }
  }

  const handleSaveItem = async (e) => {
    e.preventDefault()
    try {
      const keywords = String(itemForm.keywordsText || '')
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean)

      const data = {
        ...itemForm,
        keywords,
        customFields: normalizeCustomFields(itemForm.customFields),
        estimatedCost: itemForm.estimatedCost !== '' ? parseFloat(itemForm.estimatedCost) : null,
        estimatedDeliveryTime: itemForm.estimatedDeliveryTime !== '' ? parseInt(itemForm.estimatedDeliveryTime, 10) : null,
        defaultApproverId: itemForm.requiresApproval ? (itemForm.defaultApproverId || null) : null
      }
      delete data.keywordsText

      if (editingItem) {
        await api.put(`/catalog/items/${editingItem.id}`, data)
        toast.success('Item atualizado!')
      } else {
        await api.post('/catalog/items', data)
        toast.success('Item criado!')
      }
      setShowItemModal(false)
      loadData()
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao salvar item')
    }
  }

  const handleDeleteItem = async (id) => {
    const confirmed = await confirmDelete(
      'Eliminar item?',
      'Deseja realmente eliminar este item? Se já tiver tickets associados, será desativado.'
    )
    if (!confirmed) return
    try {
      await api.delete(`/catalog/items/${id}`)
      toast.success('Item eliminado!')
      loadData()
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao eliminar item')
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600" />
      </div>
    )
  }

  const popularItems = statistics?.mostPopular || statistics?.mostRequested || []

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Catálogo de Serviços</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1 text-sm">
            Gerir itens, formulários dinâmicos, SLAs e roteamento organizacional
          </p>
        </div>
        {activeTab === 'items' && (
          <PermissionGate permission="catalog.create">
            <button
              type="button"
              onClick={handleCreateItem}
              className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium transition-colors"
            >
              <Plus className="w-4 h-4" />
              Novo Item
            </button>
          </PermissionGate>
        )}
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200 dark:border-gray-700 overflow-x-auto">
        <nav className="flex space-x-6 sm:space-x-8 min-w-max">
          <button
            type="button"
            onClick={() => setActiveTab('items')}
            className={`py-4 px-1 border-b-2 font-medium text-sm whitespace-nowrap ${
              activeTab === 'items'
                ? 'border-primary-600 text-primary-600 dark:text-primary-400'
                : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 hover:border-gray-300'
            }`}
          >
            <ShoppingCart className="w-5 h-5 inline mr-2" />
            Itens do Catálogo ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('statistics')}
            className={`py-4 px-1 border-b-2 font-medium text-sm whitespace-nowrap ${
              activeTab === 'statistics'
                ? 'border-primary-600 text-primary-600 dark:text-primary-400'
                : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 hover:border-gray-300'
            }`}
          >
            <TrendingUp className="w-5 h-5 inline mr-2" />
            Estatísticas
          </button>
        </nav>
      </div>

      {/* Content */}
      {activeTab === 'items' && (
        <div className="space-y-4">
          {/* Barra de pesquisa e filtros */}
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Pesquisar item, descrição ou palavra-chave..."
                className="w-full pl-9 pr-8 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpar pesquisa"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            >
              <option value="">Todas as categorias</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            >
              <option value="all">Todos os estados ({items.length})</option>
              <option value="active">Apenas ativos ({items.filter((i) => i.isActive).length})</option>
              <option value="inactive">Apenas inativos ({items.filter((i) => !i.isActive).length})</option>
            </select>
          </div>

          {/* Tabela */}
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
              <thead className="bg-gray-50 dark:bg-gray-900">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    Item
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    Categoria
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    Formulário
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    Solicitações
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    Estado
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    Ações
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                {paginatedItems.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="px-6 py-10 text-center text-sm text-gray-500 dark:text-gray-400">
                      Nenhum item encontrado com os filtros atuais.
                    </td>
                  </tr>
                ) : (
                  paginatedItems.map((item) => (
                    <tr key={item.id} className={!item.isActive ? 'opacity-65' : ''}>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-lg bg-primary-50 dark:bg-primary-900/30 flex items-center justify-center shrink-0 text-primary-600 dark:text-primary-400">
                            <DynamicIcon icon={item.icon || 'Box'} className="w-5 h-5" fallback="Box" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-medium text-gray-900 dark:text-white">
                                {item.name}
                              </span>
                              {item.requiresApproval && (
                                <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                                  Aprovação
                                </span>
                              )}
                              {!item.isPublic && (
                                <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300">
                                  Interno
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-gray-500 dark:text-gray-400 truncate max-w-md">
                              {item.shortDescription || '—'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="text-sm text-gray-800 dark:text-gray-200">
                          {item.category?.name || '—'}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="px-2 py-0.5 text-xs rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 font-medium">
                          {Array.isArray(item.customFields) ? item.customFields.length : 0} campo(s)
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="text-sm font-medium text-gray-900 dark:text-white">
                          {item.requestCount || 0}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleToggleItemActive(item)}
                          title="Clique para ativar/desativar"
                          className={`px-2.5 py-1 inline-flex text-xs leading-4 font-semibold rounded-full transition-colors ${
                            item.isActive
                              ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300'
                              : 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300'
                          }`}
                        >
                          {item.isActive ? 'Ativo' : 'Inativo'}
                        </button>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <div className="inline-flex items-center gap-2">
                          <PermissionGate permission="catalog.create">
                            <button
                              type="button"
                              onClick={() => handleDuplicateItem(item)}
                              className="p-1.5 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg"
                              title="Duplicar item"
                            >
                              <Copy className="w-4 h-4" />
                            </button>
                          </PermissionGate>
                          <PermissionGate permission="catalog.update">
                            <button
                              type="button"
                              onClick={() => handleEditItem(item)}
                              className="p-1.5 text-primary-600 dark:text-primary-400 hover:bg-primary-50 dark:hover:bg-primary-900/20 rounded-lg"
                              title="Editar item"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          </PermissionGate>
                          <PermissionGate permission="catalog.delete">
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(item.id)}
                              className="p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg"
                              title="Eliminar item"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </PermissionGate>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Paginação */}
          {filteredItems.length > ITEMS_PER_PAGE && (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 px-4 py-3 text-sm">
              <span className="text-gray-600 dark:text-gray-400">
                A mostrar {(currentPage - 1) * ITEMS_PER_PAGE + 1} a{' '}
                {Math.min(currentPage * ITEMS_PER_PAGE, filteredItems.length)} de {filteredItems.length} itens
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg border border-gray-300 dark:border-gray-600 disabled:opacity-40 hover:bg-gray-50 dark:hover:bg-gray-700"
                  aria-label="Página anterior"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-medium">
                  {currentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded-lg border border-gray-300 dark:border-gray-600 disabled:opacity-40 hover:bg-gray-50 dark:hover:bg-gray-700"
                  aria-label="Página seguinte"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'statistics' && statistics && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600 dark:text-gray-400">Categorias Ativas</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
                  {statistics.totalCategories || 0}
                </p>
              </div>
              <Tag className="w-8 h-8 text-indigo-600" />
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600 dark:text-gray-400">Total de Serviços</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
                  {statistics.totalItems || 0}
                </p>
              </div>
              <ShoppingCart className="w-8 h-8 text-primary-600" />
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600 dark:text-gray-400">Total Solicitações</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
                  {statistics.totalRequests || 0}
                </p>
              </div>
              <TrendingUp className="w-8 h-8 text-green-600" />
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600 dark:text-gray-400">Aguardando Aprovação</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
                  {statistics.pendingApprovals || 0}
                </p>
              </div>
              <Settings className="w-8 h-8 text-yellow-600" />
            </div>
          </div>

          {/* Mais solicitados (corrigido para statistics.mostPopular) */}
          <div className="col-span-full bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
            <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-white">Serviços Mais Solicitados</h3>
            {popularItems.length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-gray-400 py-4 text-center">
                Ainda não existem solicitações registadas no catálogo.
              </p>
            ) : (
              <div className="space-y-3">
                {popularItems.map((item, index) => (
                  <div key={item.id || index} className="flex items-center justify-between p-3 rounded-lg bg-gray-50 dark:bg-gray-900/40">
                    <div className="flex items-center gap-3">
                      <span className="text-lg font-bold text-primary-600 dark:text-primary-400">#{index + 1}</span>
                      <DynamicIcon icon={item.icon || 'ShoppingCart'} className="w-5 h-5 text-primary-600" fallback="ShoppingCart" />
                      <span className="text-sm font-medium text-gray-900 dark:text-white">
                        {item.name}
                      </span>
                    </div>
                    <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">
                      {item.requestCount || 0} solicitações
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Item Completo + Construtor Visual de customFields */}
      <Modal isOpen={showItemModal} onClose={() => setShowItemModal(false)}>
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl max-w-5xl w-full max-h-[90vh] overflow-hidden flex flex-col">
          {/* Header */}
          <div className="sticky top-0 bg-blue-600 text-white px-6 py-4 shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-white/20 rounded-lg">
                  <DynamicIcon icon={itemForm.icon || 'Box'} className="w-6 h-6 text-white" fallback="Box" />
                </div>
                <div>
                  <h2 className="text-xl font-bold">
                    {editingItem ? 'Editar Item do Catálogo' : 'Novo Item do Catálogo'}
                  </h2>
                  <p className="text-blue-100 text-sm mt-0.5">
                    Configure detalhes, roteamento, aprovação e o formulário dinâmico do serviço
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowItemModal(false)}
                className="p-1.5 hover:bg-white/20 rounded-lg transition-colors"
                title="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Scrollable Content */}
          <div className="overflow-y-auto flex-1 bg-gray-50 dark:bg-gray-900 p-6">
            <form id="itemForm" onSubmit={handleSaveItem} className="space-y-5">
              {/* Card 1: Informações Básicas */}
              <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-5 space-y-4">
                <h3 className="font-semibold flex items-center gap-2 text-blue-600 dark:text-blue-400">
                  <FileText className="w-5 h-5" />
                  Informações Básicas
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                      Categoria *
                    </label>
                    <CategoryTreeSelect
                      categories={categories}
                      value={itemForm.categoryId}
                      onChange={(categoryId) => setItemForm({ ...itemForm, categoryId })}
                      placeholder="Selecione uma categoria..."
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                      Natureza do Item (ITIL)
                    </label>
                    <select
                      value={itemForm.itemType}
                      onChange={(e) => setItemForm({ ...itemForm, itemType: e.target.value })}
                      className="w-full px-3 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    >
                      {ITEM_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                      Nome do Item *
                    </label>
                    <input
                      type="text"
                      value={itemForm.name}
                      onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                      required
                      className="w-full px-3.5 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                      placeholder="Ex: Solicitar Novo Computador"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                      Palavras-chave de Pesquisa (separadas por vírgula)
                    </label>
                    <input
                      type="text"
                      value={itemForm.keywordsText}
                      onChange={(e) => setItemForm({ ...itemForm, keywordsText: e.target.value })}
                      className="w-full px-3.5 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                      placeholder="Ex: portátil, laptop, hardware, computador"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                    Descrição Curta
                  </label>
                  <input
                    type="text"
                    value={itemForm.shortDescription}
                    onChange={(e) => setItemForm({ ...itemForm, shortDescription: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    placeholder="Resumo breve exibido nos cartões do catálogo"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                    Descrição Completa
                  </label>
                  <textarea
                    value={itemForm.fullDescription}
                    onChange={(e) => setItemForm({ ...itemForm, fullDescription: e.target.value })}
                    rows={3}
                    className="w-full px-3.5 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    placeholder="Instruções, requisitos e escopo do serviço..."
                  />
                </div>

                {/* Seletor de Ícone */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Ícone do Serviço
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {ICON_SUGGESTIONS.map((iconName) => (
                      <button
                        key={iconName}
                        type="button"
                        onClick={() => setItemForm({ ...itemForm, icon: iconName })}
                        className={`p-2 rounded-lg border transition-colors ${
                          itemForm.icon === iconName
                            ? 'border-primary-600 bg-primary-50 dark:bg-primary-900/40 text-primary-600 dark:text-primary-300'
                            : 'border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300'
                        }`}
                        title={iconName}
                      >
                        <DynamicIcon icon={iconName} className="w-4 h-4" fallback="Box" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Card 2: Classificação, SLA, Custo & Roteamento */}
              <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-5 space-y-4">
                <h3 className="font-semibold flex items-center gap-2 text-blue-600 dark:text-blue-400">
                  <Settings className="w-5 h-5" />
                  Classificação, Prazos & Roteamento
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                      Prioridade *
                    </label>
                    <select
                      value={itemForm.priorityId}
                      onChange={(e) => setItemForm({ ...itemForm, priorityId: e.target.value })}
                      className="w-full px-3 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                      required
                    >
                      <option value="">Selecione a prioridade...</option>
                      {priorities.map((priority) => (
                        <option key={priority.id} value={priority.id}>
                          {priority.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                      SLA *
                    </label>
                    <select
                      value={itemForm.slaId}
                      onChange={(e) => setItemForm({ ...itemForm, slaId: e.target.value })}
                      className="w-full px-3 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                      required
                    >
                      <option value="">Selecione o SLA...</option>
                      {slas.map((sla) => (
                        <option key={sla.id} value={sla.id}>
                          {formatSLALabel(sla)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                      Tipo de Ticket *
                    </label>
                    <select
                      value={itemForm.typeId}
                      onChange={(e) => setItemForm({ ...itemForm, typeId: e.target.value })}
                      className="w-full px-3 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                      required
                    >
                      <option value="">Selecione o tipo...</option>
                      {types.map((type) => (
                        <option key={type.id} value={type.id}>
                          {type.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Roteamento Organizacional Encadeado (Direção -> Dept -> Secção) */}
                <div className="pt-4 border-t border-gray-200 dark:border-gray-700">
                  <h4 className="font-medium text-sm text-gray-900 dark:text-white mb-2">
                    Roteamento Organizacional (Direção → Departamento → Secção)
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                        Direção <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={itemForm.defaultDirectionId}
                        onChange={(e) =>
                          setItemForm({
                            ...itemForm,
                            defaultDirectionId: e.target.value,
                            defaultDepartmentId: '',
                            defaultSectionId: ''
                          })
                        }
                        className="w-full px-3 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm"
                        required
                      >
                        <option value="">Selecione a direção...</option>
                        {directions.map((direction) => (
                          <option key={direction.id} value={direction.id}>
                            {direction.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                        Departamento (opcional)
                      </label>
                      <select
                        value={itemForm.defaultDepartmentId}
                        onChange={(e) =>
                          setItemForm({
                            ...itemForm,
                            defaultDepartmentId: e.target.value,
                            defaultSectionId: ''
                          })
                        }
                        className="w-full px-3 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm"
                      >
                        <option value="">Todos / Nenhum</option>
                        {filteredDepartments.map((department) => (
                          <option key={department.id} value={department.id}>
                            {department.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                        Secção (opcional)
                      </label>
                      <select
                        value={itemForm.defaultSectionId}
                        onChange={(e) => setItemForm({ ...itemForm, defaultSectionId: e.target.value })}
                        className="w-full px-3 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm"
                      >
                        <option value="">Nenhuma</option>
                        {filteredSections.map((section) => (
                          <option key={section.id} value={section.id}>
                            {section.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Tempo estimado & Custo estimado */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-gray-200 dark:border-gray-700">
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                      <Clock className="w-3.5 h-3.5 text-gray-400" />
                      Prazo Estimado (horas)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={itemForm.estimatedDeliveryTime}
                      onChange={(e) => setItemForm({ ...itemForm, estimatedDeliveryTime: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm"
                      placeholder="Ex: 24"
                    />
                  </div>

                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                      <Coins className="w-3.5 h-3.5 text-gray-400" />
                      Custo Estimado (opcional)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={itemForm.estimatedCost}
                      onChange={(e) => setItemForm({ ...itemForm, estimatedCost: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm"
                      placeholder="Ex: 15000"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                      Moeda
                    </label>
                    <select
                      value={itemForm.costCurrency}
                      onChange={(e) => setItemForm({ ...itemForm, costCurrency: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm"
                    >
                      <option value="AOA">AOA (Kwanza)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="USD">USD ($)</option>
                    </select>
                  </div>
                </div>

                {/* Aprovação, Visibilidade e Ativo */}
                <div className="pt-3 border-t border-gray-200 dark:border-gray-700 space-y-3">
                  <div className="flex flex-wrap items-center gap-6">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={itemForm.requiresApproval}
                        onChange={(e) => setItemForm({ ...itemForm, requiresApproval: e.target.checked })}
                        className="w-4 h-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                      />
                      <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                        Requer Aprovação
                      </span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={itemForm.isPublic}
                        onChange={(e) => setItemForm({ ...itemForm, isPublic: e.target.checked })}
                        className="w-4 h-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                      />
                      <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                        Público (visível no Portal Cliente)
                      </span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={itemForm.isActive}
                        onChange={(e) => setItemForm({ ...itemForm, isActive: e.target.checked })}
                        className="w-4 h-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                      />
                      <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                        Item Ativo
                      </span>
                    </label>
                  </div>

                  {itemForm.requiresApproval && (
                    <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 space-y-2">
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
                        <ShieldCheck className="w-4 h-4" />
                        Aprovador Designado da Organização (opcional)
                      </label>
                      <select
                        value={itemForm.defaultApproverId}
                        onChange={(e) => setItemForm({ ...itemForm, defaultApproverId: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-amber-300 dark:border-amber-700 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
                      >
                        <option value="">Qualquer Admin / Aprovador autorizado</option>
                        {approvers.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} ({u.email})
                          </option>
                        ))}
                      </select>
                      <p className="text-xs text-amber-800 dark:text-amber-300 flex items-start gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>
                          Administradores e utilizadores com permissão de <strong>Aprovador</strong> (na Organização ou na empresa Cliente) também podem aprovar dentro do respetivo portal.
                        </span>
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Card 3: Construtor Visual de Formulário Dinâmico (customFields) */}
              <CatalogFormBuilder
                fields={itemForm.customFields}
                onChange={(nextFields) => setItemForm({ ...itemForm, customFields: nextFields })}
              />
            </form>
          </div>

          {/* Footer sticky */}
          <div className="sticky bottom-0 bg-gray-50 dark:bg-gray-900 border-t border-gray-200 dark:border-gray-700 px-6 py-4 shrink-0">
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowItemModal(false)}
                className="flex-1 px-4 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 font-medium transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                form="itemForm"
                className="flex-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold transition-colors"
              >
                {editingItem ? 'Guardar Alterações' : 'Criar Item'}
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  )
}

export default ServiceCatalog
