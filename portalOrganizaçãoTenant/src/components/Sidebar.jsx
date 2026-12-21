import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useState, useMemo } from 'react'
import {
  Home,
  Ticket,
  Users,
  UserCog,
  Building2,
  FolderTree,
  Tag,
  BookOpen,
  Clock,
  AlertCircle,
  FileType,
  Timer,
  Settings as SettingsIcon,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  LayoutDashboard,
  BarChart3,
  ShoppingCart,
  Tags as TagsIcon,
  FileText,
  HardDrive,
  FolderOpen,
  ThumbsUp,
  TrendingUp,
  Package,
  Shield,
  Cog,
  Monitor,
  Download,
  Key,
  FolderKanban,
  Kanban,
  GanttChart,
  ListTodo,
  FileBarChart,
  CheckSquare,
  FilePlus,
  CreditCard,
  Bug,
  GitPullRequest,
} from 'lucide-react'
import { usePermissions } from '../hooks/usePermissions'
import { useAuthStore } from '../store/authStore'

const Sidebar = ({ isOpen, setIsOpen, isMobile, onClose }) => {
  const { t } = useTranslation()
  const location = useLocation()
  const { hasPermission, canAccess, isAdmin, filterByPermission } = usePermissions()
  const { user } = useAuthStore()
  
  // Verificar se é admin (pode ver subscrição)
  const canViewSubscription = user && ['admin', 'super-admin', 'org-admin'].includes(user.role)
  
  // Estados para controlar menus expansíveis
  const [inventoryOpen, setInventoryOpen] = useState(location.pathname.startsWith('/inventory'))
  const [catalogOpen, setCatalogOpen] = useState(location.pathname.startsWith('/catalog'))
  const [structureOpen, setStructureOpen] = useState(
    location.pathname.startsWith('/users') ||
    location.pathname.startsWith('/directions') ||
    location.pathname.startsWith('/departments') ||
    location.pathname.startsWith('/sections')
  )
  const [systemOpen, setSystemOpen] = useState(
    location.pathname.startsWith('/system/')
  )
  const [projectsOpen, setProjectsOpen] = useState(
    location.pathname.startsWith('/projects')
  )
  const [reportsOpen, setReportsOpen] = useState(
    location.pathname.startsWith('/reports')
  )

  // Menus principais (não agrupados) - com permissões
  const mainMenuItems = [
    { path: '/', icon: LayoutDashboard, label: t('nav.dashboard'), permission: 'dashboard.view' },
    { path: '/tickets/new', icon: FilePlus, label: 'Novo Ticket', permission: 'tickets.create' },
    { path: '/tickets', icon: Ticket, label: t('nav.tickets'), permission: 'tickets.view' },
    { path: '/problems', icon: Bug, label: 'Problemas (ITIL)', permission: 'tickets.view' },
    { path: '/changes', icon: GitPullRequest, label: 'Mudanças / RFC', permission: 'tickets.view' },
  ]

  // Submenu: Projetos - com permissões
  const projectsSubmenu = [
    { path: '/projects', icon: ListTodo, label: 'Lista de Projetos', permission: 'projects.view' },
    { path: '/projects/reports', icon: FileBarChart, label: 'Relatórios', permission: 'projects.view' },
  ]

  // Submenu: Catálogo de Serviços - com permissões
  const catalogSubmenu = [
    { path: '/catalog', icon: Package, label: 'Itens/Serviços', permission: 'catalog.view' },
    { path: '/catalog/categories', icon: FolderOpen, label: 'Categorias', permission: 'catalog.view' },
    { path: '/catalog/approvals', icon: ThumbsUp, label: 'Aprovações', permission: 'catalog.approve' },
    { path: '/catalog/analytics', icon: TrendingUp, label: 'Analytics', permission: 'catalog.view' },
  ]

  // Submenu: Inventário - com permissões
  const inventorySubmenu = [
    { path: '/inventory', icon: LayoutDashboard, label: 'Dashboard', permission: 'inventory.view' },
    { path: '/inventory/organization', icon: Building2, label: 'Inventário Organização', permission: 'inventory.view' },
    { path: '/inventory/clients', icon: Users, label: 'Inventário Clientes', permission: 'inventory.view' },
    { path: '/inventory/assets', icon: HardDrive, label: 'Todos os Inventários', permission: 'inventory.view' },
    { path: '/inventory/licenses', icon: Key, label: 'Licenças', permission: 'licenses.view' },
  ]

  // Menu Clientes (individual)
  const clientsMenuItem = { path: '/clients', icon: Users, label: t('nav.clients'), permission: 'clients.view' }

  // Submenu: Estrutura Organizacional - com permissões
  const structureSubmenu = [
    { path: '/users', icon: UserCog, label: 'Utilizadores', permission: 'users.view' },
    { path: '/directions', icon: Building2, label: 'Direções', permission: 'directions.view' },
    { path: '/departments', icon: Building2, label: 'Departamentos', permission: 'departments.view' },
    { path: '/sections', icon: FolderTree, label: 'Secções', permission: 'sections.view' },
  ]

  // Submenu: Sistema (Configurações Técnicas Globais) - com permissões
  const systemSubmenu = [
    { path: '/system/slas', icon: Clock, label: 'SLAs', permission: 'slas.view' },
    { path: '/system/priorities', icon: AlertCircle, label: 'Prioridades', permission: 'priorities.view' },
    { path: '/system/types', icon: FileType, label: 'Tipos', permission: 'types.view' },
    { path: '/system/roles', icon: Shield, label: 'Permissões (RBAC)', permission: 'roles.view' },
  ]

  // Submenu de Relatórios
  const reportsSubmenu = [
    { path: '/reports/dashboard', icon: LayoutDashboard, label: 'Dashboard', permission: 'reports.view' },
    { path: '/reports/analytics', icon: TrendingUp, label: 'Análises Avançadas', permission: 'reports.view' },
    { path: '/reports/time', icon: Clock, label: 'Relatórios de Horas', permission: 'reports.view' },
    { path: '/reports', icon: BarChart3, label: 'Relatórios Avançados', permission: 'reports.view' },
  ]

  // Outros menus - com permissões
  const otherMenuItems = [
    { path: '/todos', icon: CheckSquare, label: 'Minhas Tarefas', permission: null }, // Sem permissão específica - todos podem acessar
    { path: '/hours-bank', icon: Timer, label: 'Bolsa de Horas', permission: 'hours_bank.view' },
    { path: '/knowledge', icon: BookOpen, label: 'Base de Conhecimento', permission: 'knowledge.view' },
    { path: '/tags', icon: TagsIcon, label: 'Tags', permission: 'tags.view' },
    { path: '/templates', icon: FileText, label: 'Templates', permission: 'templates.view' },
    { path: '/desktop-agent', icon: Monitor, label: 'Desktop Agent', permission: 'desktop_agent.view' },
  ]

  // Menu inferior (Configurações da Organização: Email, CSAT, Triagem, DNS, etc.)
  const bottomMenuItems = [
    { path: '/settings', icon: SettingsIcon, label: 'Configurações', permission: 'settings.view' },
  ]

  // Filtrar menus por permissão
  const filteredMainMenuItems = useMemo(() => filterByPermission(mainMenuItems), [filterByPermission])
  const filteredProjectsSubmenu = useMemo(() => filterByPermission(projectsSubmenu), [filterByPermission])
  const filteredReportsSubmenu = useMemo(() => filterByPermission(reportsSubmenu), [filterByPermission])
  const filteredCatalogSubmenu = useMemo(() => filterByPermission(catalogSubmenu), [filterByPermission])
  const filteredInventorySubmenu = useMemo(() => filterByPermission(inventorySubmenu), [filterByPermission])
  const filteredStructureSubmenu = useMemo(() => filterByPermission(structureSubmenu), [filterByPermission])
  const filteredSystemSubmenu = useMemo(() => filterByPermission(systemSubmenu), [filterByPermission])
  const filteredOtherMenuItems = useMemo(() => filterByPermission(otherMenuItems), [filterByPermission])
  const filteredBottomMenuItems = useMemo(() => filterByPermission(bottomMenuItems), [filterByPermission])
  const canViewClients = useMemo(() => hasPermission(clientsMenuItem.permission), [hasPermission])

  // Ao clicar num grupo quando a sidebar desktop está recolhida, expande e abre o grupo
  const toggleGroup = (isGroupOpen, setGroupOpen) => {
    if (!isOpen && !isMobile) {
      setIsOpen(true)
      setGroupOpen(true)
      return
    }
    setGroupOpen(!isGroupOpen)
  }

  const isActive = (path) => {
    if (path === '/') return location.pathname === '/'
    // Para /tickets, não marcar se estiver em /tickets/new
    if (path === '/tickets') {
      return location.pathname === '/tickets' || 
             (location.pathname.startsWith('/tickets/') && !location.pathname.startsWith('/tickets/new'))
    }
    // Para outras rotas, verificar se começa com o path
    return location.pathname === path || location.pathname.startsWith(path + '/')
  }

  const isGroupActive = (paths) => {
    return paths.some(item => location.pathname.startsWith(item.path))
  }

  const handleLinkClick = () => {
    if (isMobile) {
      onClose()
    }
  }

  return (
    <>
      {/* Sidebar */}
      <aside
        className={`fixed left-0 top-0 z-30 h-screen bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 transition-all duration-300 flex flex-col ${
          isOpen ? 'w-64' : isMobile ? '-translate-x-full w-64' : 'w-20'
        } ${isMobile && isOpen ? 'translate-x-0' : ''}`}
      >
        {/* Logo */}
        <div className={`h-16 flex items-center ${isOpen || isMobile ? 'justify-between px-4' : 'justify-center px-2'} border-b border-gray-200 dark:border-gray-700 flex-shrink-0`}>
          {isOpen && (
            <img 
              src="/TDESK.png" 
              alt="T-Desk" 
              className="h-8 sm:h-10 w-auto"
            />
          )}
          {!isMobile && (
            <button
              type="button"
              onClick={() => setIsOpen(!isOpen)}
              className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
              aria-label={isOpen ? 'Recolher menu' : 'Expandir menu'}
              title={isOpen ? 'Recolher menu' : 'Expandir menu'}
            >
              {isOpen ? (
                <ChevronLeft className="w-5 h-5" />
              ) : (
                <ChevronRight className="w-5 h-5" />
              )}
            </button>
          )}
          {isMobile && (
            <button
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors lg:hidden"
              aria-label="Fechar menu"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Menu - Com Scroll */}
        <nav className="flex-1 overflow-y-auto sidebar-scroll p-3 sm:p-4 space-y-2" style={{ maxHeight: 'calc(100vh - 4rem)' }}>
          
          {/* 1. Dashboard e Tickets */}
          {filteredMainMenuItems.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              onClick={handleLinkClick}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${
                isActive(item.path)
                  ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
              }`}
              title={!isOpen && !isMobile ? item.label : ''}
            >
              <item.icon className="w-5 h-5 flex-shrink-0" />
              {(isOpen || isMobile) && <span className="font-medium text-sm sm:text-base">{item.label}</span>}
            </Link>
          ))}

          {/* 2. Projetos - Grupo Expansível */}
          {filteredProjectsSubmenu.length > 0 && (
          <div className="space-y-1">
            <button
              onClick={() => toggleGroup(projectsOpen, setProjectsOpen)}
              title={!isOpen && !isMobile ? 'Projetos' : ''}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${
                location.pathname.startsWith('/projects')
                  ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
              }`}
            >
              <FolderKanban className="w-5 h-5 flex-shrink-0" />
              {isOpen && (
                <>
                  <span className="font-medium flex-1 text-left">Projetos</span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${projectsOpen ? 'rotate-180' : ''}`} />
                </>
              )}
            </button>

            {projectsOpen && isOpen && (
              <div className="ml-8 space-y-1">
                {filteredProjectsSubmenu.map((item) => (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={handleLinkClick}
                    className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                      location.pathname === item.path
                        ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400 font-medium'
                        : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'
                    }`}
                  >
                    <item.icon className="w-4 h-4 flex-shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
          )}

          {/* 3. Relatórios - Grupo Expansível */}
          {filteredReportsSubmenu.length > 0 && (
          <div className="space-y-1">
            <button
              onClick={() => toggleGroup(reportsOpen, setReportsOpen)}
              title={!isOpen && !isMobile ? 'Relatórios' : ''}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${
                location.pathname.startsWith('/reports')
                  ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
              }`}
            >
              <BarChart3 className="w-5 h-5 flex-shrink-0" />
              {isOpen && (
                <>
                  <span className="font-medium flex-1 text-left">Relatórios</span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${reportsOpen ? 'rotate-180' : ''}`} />
                </>
              )}
            </button>

            {reportsOpen && isOpen && (
              <div className="ml-8 space-y-1">
                {filteredReportsSubmenu.map((item) => (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={handleLinkClick}
                    className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                      location.pathname === item.path
                        ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400 font-medium'
                        : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'
                    }`}
                  >
                    <item.icon className="w-4 h-4 flex-shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
          )}

          {/* 4. Catálogo de Serviços - Grupo Expansível */}
          {filteredCatalogSubmenu.length > 0 && (
          <div className="space-y-1">
            <button
              onClick={() => toggleGroup(catalogOpen, setCatalogOpen)}
              title={!isOpen && !isMobile ? 'Catálogo de Serviços' : ''}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${
                isGroupActive(filteredCatalogSubmenu)
                  ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
              }`}
            >
              <ShoppingCart className="w-5 h-5 flex-shrink-0" />
              {isOpen && (
                <>
                  <span className="font-medium flex-1 text-left">Catálogo de Serviços</span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${catalogOpen ? 'rotate-180' : ''}`} />
                </>
              )}
            </button>

            {catalogOpen && isOpen && (
              <div className="ml-8 space-y-1">
                {filteredCatalogSubmenu.map((item) => (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={handleLinkClick}
                    className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                      location.pathname === item.path
                        ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400 font-medium'
                        : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'
                    }`}
                  >
                    <item.icon className="w-4 h-4 flex-shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
          )}

          {/* 4. Inventário - Grupo Expansível */}
          {filteredInventorySubmenu.length > 0 && (
          <div className="space-y-1">
            <button
              onClick={() => toggleGroup(inventoryOpen, setInventoryOpen)}
              title={!isOpen && !isMobile ? 'Inventário' : ''}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${
                isGroupActive(filteredInventorySubmenu)
                  ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
              }`}
            >
              <HardDrive className="w-5 h-5 flex-shrink-0" />
              {isOpen && (
                <>
                  <span className="font-medium flex-1 text-left">Inventário</span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${inventoryOpen ? 'rotate-180' : ''}`} />
                </>
              )}
            </button>

            {inventoryOpen && isOpen && (
              <div className="ml-8 space-y-1">
                {filteredInventorySubmenu.map((item) => (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={handleLinkClick}
                    className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                      location.pathname === item.path
                        ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400 font-medium'
                        : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'
                    }`}
                  >
                    <item.icon className="w-4 h-4 flex-shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
          )}

          {/* 5. Clientes */}
          {canViewClients && (
            <Link
              to={clientsMenuItem.path}
              onClick={handleLinkClick}
              title={!isOpen && !isMobile ? clientsMenuItem.label : ''}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${
                isActive(clientsMenuItem.path)
                  ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
              }`}
            >
              <clientsMenuItem.icon className="w-5 h-5 flex-shrink-0" />
              {(isOpen || isMobile) && <span className="font-medium">{clientsMenuItem.label}</span>}
            </Link>
          )}

          {/* 6. Estrutura Organizacional - Grupo Expansível */}
          {filteredStructureSubmenu.length > 0 && (
          <div className="space-y-1">
            <button
              onClick={() => toggleGroup(structureOpen, setStructureOpen)}
              title={!isOpen && !isMobile ? 'Estrutura Organizacional' : ''}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${
                isGroupActive(filteredStructureSubmenu)
                  ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
              }`}
            >
              <Building2 className="w-5 h-5 flex-shrink-0" />
              {isOpen && (
                <>
                  <span className="font-medium flex-1 text-left">Estrutura Organizacional</span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${structureOpen ? 'rotate-180' : ''}`} />
                </>
              )}
            </button>

            {structureOpen && isOpen && (
              <div className="ml-8 space-y-1">
                {filteredStructureSubmenu.map((item) => (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={handleLinkClick}
                    className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                      isActive(item.path)
                        ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400 font-medium'
                        : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'
                    }`}
                  >
                    <item.icon className="w-4 h-4 flex-shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
          )}

          {/* Divider */}
          <div className="border-t border-gray-200 dark:border-gray-700 my-2"></div>

          {/* Outros Menus */}
          {filteredOtherMenuItems.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              onClick={handleLinkClick}
              title={!isOpen && !isMobile ? item.label : ''}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${
                isActive(item.path)
                  ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
              }`}
            >
              <item.icon className="w-5 h-5 flex-shrink-0" />
              {(isOpen || isMobile) && <span className="font-medium">{item.label}</span>}
            </Link>
          ))}

          {/* Divider */}
          <div className="border-t border-gray-200 dark:border-gray-700 my-2"></div>

          {/* Subscrição - Apenas para Admins */}
          {canViewSubscription && (
            <Link
              to="/subscription"
              onClick={handleLinkClick}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${
                isActive('/subscription')
                  ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
              }`}
              title={!isOpen && !isMobile ? 'Subscrição' : ''}
            >
              <CreditCard className="w-5 h-5 flex-shrink-0" />
              {(isOpen || isMobile) && <span className="font-medium">Subscrição</span>}
            </Link>
          )}

          {/* Divider */}
          <div className="border-t border-gray-200 dark:border-gray-700 my-2"></div>

          {/* Sistema - Grupo Expansível (Configurações Técnicas) */}
          {filteredSystemSubmenu.length > 0 && (
          <div className="space-y-1">
            <button
              onClick={() => toggleGroup(systemOpen, setSystemOpen)}
              title={!isOpen && !isMobile ? 'Sistema' : ''}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${
                isGroupActive(filteredSystemSubmenu)
                  ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
              }`}
            >
              <Cog className="w-5 h-5 flex-shrink-0" />
              {isOpen && (
                <>
                  <span className="font-medium flex-1 text-left">Sistema</span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${systemOpen ? 'rotate-180' : ''}`} />
                </>
              )}
            </button>

            {systemOpen && isOpen && (
              <div className="ml-8 space-y-1">
                {filteredSystemSubmenu.map((item) => (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={handleLinkClick}
                    className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                      isActive(item.path)
                        ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400 font-medium'
                        : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'
                    }`}
                  >
                    <item.icon className="w-4 h-4 flex-shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
          )}

          {/* Menu Inferior (Configurações) */}
          {filteredBottomMenuItems.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              onClick={handleLinkClick}
              title={!isOpen && !isMobile ? item.label : ''}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${
                isActive(item.path)
                  ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
              }`}
            >
              <item.icon className="w-5 h-5 flex-shrink-0" />
              {(isOpen || isMobile) && <span className="font-medium">{item.label}</span>}
            </Link>
          ))}
        </nav>
      </aside>
    </>
  )
}

export default Sidebar
