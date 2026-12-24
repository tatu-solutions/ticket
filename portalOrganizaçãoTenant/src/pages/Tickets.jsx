import { useEffect, useState, useRef } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import api, { ticketService } from '../services/api'
import { Plus, Search, Eye, User, UserCheck, X, LayoutGrid, FileDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, PhoneCall, CheckSquare, AlertCircle, RefreshCw, Clock, ShieldAlert } from 'lucide-react'
import AssistedTicketModal from '../components/AssistedTicketModal'
import { format } from 'date-fns'
import { pt } from 'date-fns/locale'
import { useAuthStore } from '../store/authStore'
import AdvancedSearch from '../components/AdvancedSearch'
import toast from 'react-hot-toast'
import { exportTicketsToCSV, exportTicketsToPDF } from '../utils/exportUtils'
import PermissionGate from '../components/PermissionGate'
import { confirmAction } from '../utils/alerts'
import { computeTicketSlaSnapshot, getTicketStatusMeta, normalizePriorityKey } from '../utils/ticketDisplay'

const Tickets = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuthStore()
  const [tickets, setTickets] = useState([])
  const [slas, setSlas] = useState([])
  const [priorities, setPriorities] = useState([])
  const [types, setTypes] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [showMyTickets, setShowMyTickets] = useState(false)
  const [showExportMenu, setShowExportMenu] = useState(false)
  const exportMenuRef = useRef(null)
  const [activeFilters, setActiveFilters] = useState({})
  const [savedSearches, setSavedSearches] = useState([])
  const [ticketOriginFilter, setTicketOriginFilter] = useState('all') // 'all', 'catalog', 'assigned', 'unassigned', 'pending_approval'
  const [selectedTicketIds, setSelectedTicketIds] = useState([])
  const [bulkBusy, setBulkBusy] = useState(false)
  const [claimingId, setClaimingId] = useState(null)
  const [assignableUsers, setAssignableUsers] = useState([])
  const [showAssistedModal, setShowAssistedModal] = useState(false)
  
  // Pagination states
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)
  const [totalItems, setTotalItems] = useState(0)

  useEffect(() => {
    const searchParams = new URLSearchParams(location.search)
    const unassigned = searchParams.get('unassigned')
    const status = searchParams.get('status')
    const origin = searchParams.get('origin')

    if (unassigned === 'true' || status) {
      setActiveFilters((prev) => ({
        ...prev,
        ...(unassigned === 'true' ? { assigneeId: 'null' } : {}),
        ...(status ? { status } : {}),
      }))
    }

    if (['assigned', 'catalog', 'all', 'unassigned', 'pending_approval'].includes(origin)) {
      setTicketOriginFilter(origin)
    }
  }, [location.search])

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target)) {
        setShowExportMenu(false)
      }
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setShowExportMenu(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  // Carregar metadados estáticos (SLAs, Prioridades, Tipos) apenas uma vez no mount
  useEffect(() => {
    Promise.all([loadSLAs(), loadPriorities(), loadTypes()])
  }, [])

  // Carregar lista de agentes atribuíveis para ações em massa
  useEffect(() => {
    api.get('/users/assignable')
      .then(({ data }) => setAssignableUsers(data.users || []))
      .catch(() => setAssignableUsers([]))
  }, [])

  // Carregar apenas a página/filtro atual de tickets sem refazer chamadas de metadados
  useEffect(() => {
    loadTickets()
  }, [activeFilters, showMyTickets, ticketOriginFilter, currentPage, itemsPerPage])

  useEffect(() => {
    const saved = localStorage.getItem('savedSearches');
    if (saved) {
      setSavedSearches(JSON.parse(saved));
    }
  }, [])

  const loadSLAs = async () => {
    try {
      const response = await ticketService.getSLAs()
      setSlas(response.slas || [])
    } catch (error) {
      console.error('Erro ao carregar SLAs:', error)
    }
  }

  const loadPriorities = async () => {
    try {
      const response = await ticketService.getPriorities()
      setPriorities(response.priorities || [])
    } catch (error) {
      console.error('Erro ao carregar prioridades:', error)
    }
  }

  const loadTypes = async () => {
    try {
      const response = await ticketService.getTypes()
      setTypes(response.types || [])
    } catch (error) {
      console.error('Erro ao carregar tipos:', error)
    }
  }

  const loadTickets = async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const params = { ...activeFilters }
      
      // Converter "unassigned" para "null" para o backend
      if (params.assigneeId === 'unassigned') {
        params.assigneeId = 'null'
      }
      
      // Filtro "Meus Tickets"
      if (showMyTickets) {
        params.requesterOrgUserId = user.id
      } else {
        // Remover explicitamente o filtro quando não está ativo
        delete params.requesterOrgUserId
      }
      
      // Filtrar por origem / fila rápida do ticket
      if (ticketOriginFilter === 'catalog') {
        params.hasCatalogItem = 'true' // Apenas solicitações de serviço
      } else if (ticketOriginFilter === 'assigned') {
        params.assigneeId = user.id // Apenas tickets atribuídos a mim
      } else if (ticketOriginFilter === 'unassigned') {
        params.assigneeId = 'null' // Fila de não atribuídos
      } else if (ticketOriginFilter === 'pending_approval') {
        params.status = 'aguardando_aprovacao' // Fila de aprovações pendentes
      } else {
        // Remover filtros quando 'all' - mas preservar assigneeId/status se vieram do filtro avançado
        delete params.hasCatalogItem
        if (!activeFilters.assigneeId) {
          delete params.assigneeId
        }
      }
      
      // Add pagination params
      params.page = currentPage
      params.limit = itemsPerPage
      
      const data = await ticketService.getAll(params)
      
      setTickets(data.tickets || [])
      setSelectedTicketIds([])
      // Use pagination.total from backend response
      setTotalItems(data.pagination?.total || (data.tickets || []).length)
    } catch (error) {
      console.error('Erro ao carregar tickets:', error)
      const message = error.response?.data?.error || 'Não foi possível carregar a lista de tickets.'
      setLoadError(message)
      toast.error(message)
    } finally {
      setLoading(false)
    }
  }

  const handleSearch = (filters) => {
    setActiveFilters(filters)
    setCurrentPage(1) // Reset to first page on new search
    if (Object.keys(filters || {}).length === 0 && location.search) {
      navigate('/tickets', { replace: true })
    }
  }

  const toggleSelectTicket = (ticketId) => {
    setSelectedTicketIds((prev) =>
      prev.includes(ticketId) ? prev.filter((id) => id !== ticketId) : [...prev, ticketId]
    )
  }

  const toggleSelectAllPage = () => {
    if (selectedTicketIds.length === tickets.length && tickets.length > 0) {
      setSelectedTicketIds([])
    } else {
      setSelectedTicketIds(tickets.map((t) => t.id))
    }
  }

  const handleBulkAction = async (action, value) => {
    if (selectedTicketIds.length === 0) return

    if (action === 'status' && ['fechado', 'resolvido'].includes(value)) {
      const label = value === 'fechado' ? 'Fechado' : 'Resolvido'
      const confirmed = await confirmAction(
        `Marcar ${selectedTicketIds.length} ticket(s) como ${label}?`,
        'Tickets em "Aguardando Aprovação" ou já encerrados serão preservados automaticamente pelo servidor.',
        `Sim, marcar como ${label}`,
        'Cancelar'
      )
      if (!confirmed) return
    }

    setBulkBusy(true)
    try {
      const { data } = await api.post('/tickets/bulk', {
        ticketIds: selectedTicketIds,
        action,
        value
      })
      toast.success(data.message || 'Ação em massa concluída')
      setSelectedTicketIds([])
      loadTickets()
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao executar ação em massa')
    } finally {
      setBulkBusy(false)
    }
  }

  const handleQuickClaim = async (e, ticket) => {
    e.stopPropagation()
    if (claimingId || !user?.id) return
    setClaimingId(ticket.id)
    try {
      const payload = { assigneeId: user.id }
      if (ticket.status === 'novo') {
        payload.status = 'em_progresso'
      }
      await ticketService.update(ticket.id, payload)
      toast.success(`Ticket ${ticket.ticketNumber} atribuído a si!`)
      loadTickets()
    } catch (error) {
      toast.error(error.response?.data?.message || error.response?.data?.error || 'Não foi possível assumir o ticket')
    } finally {
      setClaimingId(null)
    }
  }

  const handleOriginFilterChange = (origin) => {
    setTicketOriginFilter(origin)
    setCurrentPage(1) // Reset to first page
  }

  const handleSaveSearch = (searchData) => {
    const updated = [...savedSearches, { ...searchData, id: Date.now() }]
    setSavedSearches(updated)
    localStorage.setItem('savedSearches', JSON.stringify(updated))
    toast.success('Pesquisa salva com sucesso')
  }

  const handleDeleteSavedSearch = (id) => {
    const updated = savedSearches.filter(s => s.id !== id)
    setSavedSearches(updated)
    localStorage.setItem('savedSearches', JSON.stringify(updated))
    toast.success('Pesquisa removida')
  }

  const handleLoadSavedSearch = (filters) => {
    setActiveFilters(filters)
    setCurrentPage(1) // Reset to first page
    toast.success('Pesquisa carregada')
  }

  // Pagination functions
  const totalPages = Math.ceil(totalItems / itemsPerPage)
  
  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= totalPages) {
      setCurrentPage(newPage)
    }
  }
  
  const handleItemsPerPageChange = (e) => {
    setItemsPerPage(Number(e.target.value))
    setCurrentPage(1) // Reset to first page
  }
  
  const getPageNumbers = () => {
    const pages = []
    const maxVisible = 5
    
    if (totalPages <= maxVisible) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i)
      }
    } else {
      if (currentPage <= 3) {
        for (let i = 1; i <= 4; i++) {
          pages.push(i)
        }
        pages.push('...')
        pages.push(totalPages)
      } else if (currentPage >= totalPages - 2) {
        pages.push(1)
        pages.push('...')
        for (let i = totalPages - 3; i <= totalPages; i++) {
          pages.push(i)
        }
      } else {
        pages.push(1)
        pages.push('...')
        pages.push(currentPage - 1)
        pages.push(currentPage)
        pages.push(currentPage + 1)
        pages.push('...')
        pages.push(totalPages)
      }
    }
    
    return pages
  }

  const getStatusBadge = (status) => {
    const meta = getTicketStatusMeta(status)
    return (
      <span className={`px-2 py-1 text-xs font-medium rounded-full ${meta.badgeClass}`}>
        {meta.label}
      </span>
    )
  }

  const getPriorityBadge = (priorityName) => {
    if (!priorityName) return null
    const normalizeKey = (value) =>
      String(value)
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')

    const normalized = normalizeKey(priorityName)

    // Buscar prioridade dinâmica (ignorando acentos/capitalização)
    const priority = priorities.find(p =>
      normalizeKey(p.name) === normalized
    )

    // Cores e rótulos padrão para compatibilidade
    const defaultColors = {
      baixa: '#10B981',
      low: '#10B981',
      media: '#3B82F6',
      medium: '#3B82F6',
      alta: '#F59E0B',
      high: '#F59E0B',
      urgente: '#EF4444',
      urgent: '#EF4444',
      critica: '#DC2626',
      critical: '#DC2626'
    }

    const defaultLabels = {
      baixa: 'Baixa',
      low: 'Baixa',
      media: 'Média',
      medium: 'Média',
      alta: 'Alta',
      high: 'Alta',
      urgente: 'Urgente',
      urgent: 'Urgente',
      critica: 'Crítica',
      critical: 'Crítica'
    }

    const color = priority?.color || defaultColors[normalized] || '#6B7280'
    const displayName = priority?.name || defaultLabels[normalized] || priorityName

    return (
      <span
        className="px-2 py-1 text-xs font-semibold rounded-full"
        style={{
          backgroundColor: `${color}20`,
          color: color
        }}
      >
        {displayName}
      </span>
    )
  }

  const renderSLA = (ticket) => {
    const ticketPriorityKey = normalizePriorityKey(ticket.internalPriority || ticket.priority)
    const sla =
      ticket.sla ||
      slas.find((s) => s.id === ticket.slaId) ||
      slas.find((s) => normalizePriorityKey(s.priority) === ticketPriorityKey)

    if (!sla) {
      return <span className="text-gray-400 text-xs">—</span>
    }

    const snapshot = computeTicketSlaSnapshot(ticket, sla)
    if (!snapshot) {
      return <span className="text-gray-400 text-xs">—</span>
    }

    const toneClasses = {
      ok: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-800',
      warning: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-900/30 dark:text-orange-300 dark:border-orange-800',
      breached: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-300 dark:border-red-800 font-semibold',
      paused: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-900/30 dark:text-purple-300 dark:border-purple-800',
      completed: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800',
      neutral: 'bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:border-gray-600'
    }

    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded-full border whitespace-nowrap ${
          toneClasses[snapshot.summaryTone] || toneClasses.neutral
        }`}
        title={`SLA: ${snapshot.slaName}`}
      >
        <Clock className="w-3 h-3 shrink-0" />
        {snapshot.summaryLabel}
      </span>
    )
  }

  const handleExportCSV = () => {
    exportTicketsToCSV(tickets, `tickets-${new Date().toISOString().split('T')[0]}.csv`)
    toast.success('Tickets exportados para CSV')
    setShowExportMenu(false)
  }

  const handleExportPDF = () => {
    exportTicketsToPDF(tickets, `tickets-${new Date().toISOString().split('T')[0]}.pdf`)
    toast.success('Tickets exportados para PDF')
    setShowExportMenu(false)
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white">Tickets</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1 text-sm sm:text-base">
            Gerir todos os tickets e solicitações da organização
          </p>
        </div>

        {/* Hierarquia limpa de ações */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/tickets/kanban')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 text-sm font-medium whitespace-nowrap transition-colors"
            title="Visualização Kanban"
          >
            <LayoutGrid className="w-4 h-4 shrink-0" />
            Kanban
          </button>

          {/* Export Menu */}
          <div className="relative" ref={exportMenuRef}>
            <button
              type="button"
              onClick={() => setShowExportMenu((prev) => !prev)}
              aria-expanded={showExportMenu}
              aria-haspopup="menu"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 text-sm font-medium whitespace-nowrap transition-colors"
              title="Exportar Tickets"
            >
              <FileDown className="w-4 h-4 shrink-0" />
              Exportar
            </button>
            {showExportMenu && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-48 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 z-20 overflow-hidden"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleExportCSV}
                  className="w-full px-4 py-2.5 text-left text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors flex items-center gap-2"
                >
                  <FileDown className="w-4 h-4" />
                  Exportar como CSV
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleExportPDF}
                  className="w-full px-4 py-2.5 text-left text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors flex items-center gap-2"
                >
                  <FileDown className="w-4 h-4" />
                  Exportar como PDF
                </button>
              </div>
            )}
          </div>

          <PermissionGate permission="tickets.create">
            <button
              type="button"
              onClick={() => setShowAssistedModal(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-amber-300 dark:border-amber-600 bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-sm font-medium whitespace-nowrap transition-colors"
              title="Abrir ticket em nome de um utilizador cliente (telefone/presencial)"
            >
              <PhoneCall className="w-4 h-4 shrink-0" />
              Em Nome de Cliente
            </button>
          </PermissionGate>

          <PermissionGate permission="tickets.create">
            <button
              type="button"
              onClick={() => navigate('/tickets/new')}
              className="inline-flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors shadow-sm"
            >
              <Plus className="w-4 h-4 shrink-0" />
              Novo Ticket
            </button>
          </PermissionGate>
        </div>
      </div>

      {/* Quick Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-1 gap-1">
          <button
            type="button"
            onClick={() => {
              setShowMyTickets(false)
              handleOriginFilterChange('all')
            }}
            className={`px-3 py-1.5 rounded-md text-sm font-medium whitespace-nowrap transition-colors ${
              ticketOriginFilter === 'all' && !showMyTickets
                ? 'bg-white dark:bg-gray-700 text-primary-600 dark:text-primary-400 shadow-sm'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
            }`}
          >
            Todos
          </button>
          <button
            type="button"
            onClick={() => {
              setShowMyTickets(false)
              handleOriginFilterChange('catalog')
            }}
            className={`px-3 py-1.5 rounded-md text-sm font-medium whitespace-nowrap transition-colors ${
              ticketOriginFilter === 'catalog' && !showMyTickets
                ? 'bg-white dark:bg-gray-700 text-primary-600 dark:text-primary-400 shadow-sm'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
            }`}
          >
            Solicitações
          </button>
          <button
            type="button"
            onClick={() => {
              setShowMyTickets(false)
              handleOriginFilterChange('unassigned')
            }}
            className={`px-3 py-1.5 rounded-md text-sm font-medium whitespace-nowrap transition-colors ${
              ticketOriginFilter === 'unassigned' && !showMyTickets
                ? 'bg-white dark:bg-gray-700 text-primary-600 dark:text-primary-400 shadow-sm'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
            }`}
          >
            Não Atribuídos
          </button>
          <button
            type="button"
            onClick={() => {
              setShowMyTickets(false)
              handleOriginFilterChange('pending_approval')
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium whitespace-nowrap transition-colors ${
              ticketOriginFilter === 'pending_approval' && !showMyTickets
                ? 'bg-white dark:bg-gray-700 text-amber-600 dark:text-amber-400 shadow-sm'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            Aguardando Aprovação
          </button>
          <button
            type="button"
            onClick={() => {
              setShowMyTickets(false)
              handleOriginFilterChange('assigned')
            }}
            className={`px-3 py-1.5 rounded-md text-sm font-medium whitespace-nowrap transition-colors ${
              ticketOriginFilter === 'assigned' && !showMyTickets
                ? 'bg-white dark:bg-gray-700 text-primary-600 dark:text-primary-400 shadow-sm'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
            }`}
          >
            Atribuídos a Mim
          </button>
          <button
            type="button"
            onClick={() => {
              setTicketOriginFilter('all')
              setShowMyTickets((prev) => !prev)
              setCurrentPage(1)
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium whitespace-nowrap transition-colors ${
              showMyTickets
                ? 'bg-white dark:bg-gray-700 text-primary-600 dark:text-primary-400 shadow-sm'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
            }`}
          >
            <User className="w-3.5 h-3.5 shrink-0" />
            Criados por Mim
          </button>
        </div>
      </div>

      {/* Advanced Search */}
      <AdvancedSearch
        onSearch={handleSearch}
        onSaveSearch={handleSaveSearch}
        externalFilters={activeFilters}
      />

      {/* Saved Searches */}
      {savedSearches.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {savedSearches.map((saved) => (
            <div
              key={saved.id}
              className="group inline-flex items-center gap-1 px-3 py-1.5 bg-primary-50 dark:bg-primary-900/20 text-primary-700 dark:text-primary-300 rounded-lg hover:bg-primary-100 dark:hover:bg-primary-900/30 transition-colors"
            >
              <button
                type="button"
                onClick={() => handleLoadSavedSearch(saved.filters)}
                className="flex items-center gap-2 text-sm font-medium"
              >
                <Search className="w-3 h-3" />
                <span>{saved.name}</span>
              </button>
              <button
                type="button"
                onClick={() => handleDeleteSavedSearch(saved.id)}
                className="opacity-70 group-hover:opacity-100 ml-1 p-0.5 rounded hover:bg-primary-200 dark:hover:bg-primary-800/50"
                title="Remover pesquisa guardada"
                aria-label={`Remover pesquisa ${saved.name}`}
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}


      {/* Barra Flutuante de Ações em Massa (Onda 10) */}
      {selectedTicketIds.length > 0 && (
        <div className="bg-primary-50 dark:bg-primary-900/30 border border-primary-200 dark:border-primary-700 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-primary-800 dark:text-primary-200">
            <CheckSquare className="w-4 h-4" />
            <span>{selectedTicketIds.length} ticket(s) selecionado(s)</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkAction('assign', user?.id)}
              className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50"
            >
              Atribuir a Mim
            </button>
            {assignableUsers.length > 0 && (
              <select
                disabled={bulkBusy}
                defaultValue=""
                aria-label="Atribuir tickets selecionados a um agente"
                onChange={(e) => {
                  if (e.target.value) {
                    handleBulkAction('assign', e.target.value)
                    e.target.value = ''
                  }
                }}
                className="px-2.5 py-1.5 text-xs border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800"
              >
                <option value="">Atribuir a agente...</option>
                {assignableUsers.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.name}
                  </option>
                ))}
              </select>
            )}
            <select
              disabled={bulkBusy}
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) {
                  handleBulkAction('status', e.target.value)
                  e.target.value = ''
                }
              }}
              className="px-2.5 py-1.5 text-xs border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800"
            >
              <option value="">Mudar Status...</option>
              <option value="em_progresso">Em Progresso</option>
              <option value="aguardando_cliente">Aguardando Cliente</option>
              <option value="resolvido">Resolvido</option>
              <option value="fechado">Fechado</option>
            </select>
            <select
              disabled={bulkBusy}
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) {
                  handleBulkAction('priority', e.target.value)
                  e.target.value = ''
                }
              }}
              className="px-2.5 py-1.5 text-xs border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800"
            >
              <option value="">Mudar Prioridade...</option>
              <option value="baixa">Baixa</option>
              <option value="media">Média</option>
              <option value="alta">Alta</option>
              <option value="urgente">Urgente</option>
            </select>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => {
                const subset = tickets.filter((t) => selectedTicketIds.includes(t.id))
                exportTicketsToCSV(subset, `tickets-selecionados-${new Date().toISOString().split('T')[0]}.csv`)
              }}
              className="px-3 py-1.5 text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg"
            >
              Exportar CSV
            </button>
            <button
              type="button"
              onClick={() => setSelectedTicketIds([])}
              className="px-2.5 py-1.5 text-xs text-gray-600 dark:text-gray-300 hover:underline"
            >
              Limpar
            </button>
          </div>
        </div>
      )}

      {/* Tickets Table */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
        {loadError && !loading ? (
          <div className="p-8 text-center space-y-3">
            <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
            <p className="text-sm font-medium text-gray-900 dark:text-white">{loadError}</p>
            <button
              type="button"
              onClick={loadTickets}
              className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Tentar novamente
            </button>
          </div>
        ) : loading ? (
          <div className="p-6 space-y-3 animate-pulse" aria-busy="true" aria-label="A carregar tickets">
            {[...Array(6)].map((_, idx) => (
              <div key={idx} className="h-12 bg-gray-100 dark:bg-gray-700/60 rounded-lg" />
            ))}
          </div>
        ) : tickets.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-gray-500 dark:text-gray-400">Nenhum ticket encontrado</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 dark:bg-gray-700/50 border-b border-gray-200 dark:border-gray-700">
                <tr>
                  <th className="px-4 py-3 text-left" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={tickets.length > 0 && selectedTicketIds.length === tickets.length}
                      onChange={toggleSelectAllPage}
                      aria-label="Selecionar todos os tickets da página"
                      className="rounded border-gray-300"
                    />
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    Número
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    Assunto
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    Solicitante
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    Responsável
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    Prioridade
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    SLA
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    Data
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    Ações
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                {tickets.map((ticket) => (
                  <tr
                    key={ticket.id}
                    className="hover:bg-gray-50 dark:hover:bg-gray-700/30 cursor-pointer"
                    onClick={() => navigate(`/tickets/${ticket.id}`)}
                  >
                    <td className="px-4 py-4" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selectedTicketIds.includes(ticket.id)}
                        onChange={() => toggleSelectTicket(ticket.id)}
                        aria-label={`Selecionar ticket ${ticket.ticketNumber}`}
                        className="rounded border-gray-300"
                      />
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                      {ticket.ticketNumber}
                    </td>
                    <td className="px-6 py-4 max-w-xs">
                      <div className="flex items-center gap-2">
                        {ticket.catalogItemId && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300" title="Solicitação de Serviço">
                            📋
                          </span>
                        )}
                        <span className="truncate">{ticket.subject}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      {ticket.requester?.name || <span className="text-gray-400">-</span>}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      {ticket.assignee?.name || <span className="text-gray-400 italic">Não atribuído</span>}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {getStatusBadge(ticket.status)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {getPriorityBadge(ticket.priority)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                      {renderSLA(ticket)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                      {format(new Date(ticket.createdAt), 'dd/MM/yyyy', { locale: pt })}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                      <div className="inline-flex items-center justify-end gap-2">
                        {!ticket.assigneeId && !['fechado', 'resolvido', 'cancelado', 'aguardando_aprovacao'].includes(ticket.status) && (
                          <button
                            type="button"
                            disabled={claimingId === ticket.id}
                            onClick={(e) => handleQuickClaim(e, ticket)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-900/30 dark:text-emerald-300 dark:hover:bg-emerald-900/50 border border-emerald-200 dark:border-emerald-800 transition-colors disabled:opacity-50"
                            title="Assumir este ticket"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            {claimingId === ticket.id ? '...' : 'Assumir'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            navigate(`/tickets/${ticket.id}`)
                          }}
                          className="text-primary-600 hover:text-primary-700 dark:text-primary-400"
                          title="Abrir detalhes"
                          aria-label={`Abrir ticket ${ticket.ticketNumber}`}
                        >
                          <Eye className="w-5 h-5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination */}
      {!loading && tickets.length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 px-6 py-4">
          <div className="flex items-center justify-between">
            {/* Items per page selector */}
            <div className="flex items-center gap-3">
              <span className="text-sm text-gray-600 dark:text-gray-400">
                Mostrar
              </span>
              <select
                value={itemsPerPage}
                onChange={handleItemsPerPageChange}
                className="px-3 py-1.5 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
              <span className="text-sm text-gray-600 dark:text-gray-400">
                por página
              </span>
            </div>

            {/* Page info */}
            <div className="text-sm text-gray-600 dark:text-gray-400">
              Mostrando {((currentPage - 1) * itemsPerPage) + 1} a {Math.min(currentPage * itemsPerPage, totalItems)} de {totalItems} registros
            </div>

            {/* Page navigation */}
            <div className="flex items-center gap-2">
              {/* First page */}
              <button
                onClick={() => handlePageChange(1)}
                disabled={currentPage === 1}
                className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                title="Primeira página"
              >
                <ChevronsLeft className="w-5 h-5" />
              </button>

              {/* Previous page */}
              <button
                onClick={() => handlePageChange(currentPage - 1)}
                disabled={currentPage === 1}
                className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                title="Página anterior"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              {/* Page numbers */}
              <div className="flex items-center gap-1">
                {getPageNumbers().map((page, index) => (
                  page === '...' ? (
                    <span key={`ellipsis-${index}`} className="px-3 py-1.5 text-gray-400">
                      ...
                    </span>
                  ) : (
                    <button
                      key={page}
                      onClick={() => handlePageChange(page)}
                      className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                        currentPage === page
                          ? 'bg-primary-600 text-white'
                          : 'hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300'
                      }`}
                    >
                      {page}
                    </button>
                  )
                ))}
              </div>

              {/* Next page */}
              <button
                onClick={() => handlePageChange(currentPage + 1)}
                disabled={currentPage === totalPages}
                className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                title="Próxima página"
              >
                <ChevronRight className="w-5 h-5" />
              </button>

              {/* Last page */}
              <button
                onClick={() => handlePageChange(totalPages)}
                disabled={currentPage === totalPages}
                className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                title="Última página"
              >
                <ChevronsRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Abertura Assistida (Em Nome de Cliente) */}
      <AssistedTicketModal
        isOpen={showAssistedModal}
        onClose={() => setShowAssistedModal(false)}
        onCreated={() => loadTickets()}
      />
    </div>
  )
}

export default Tickets
