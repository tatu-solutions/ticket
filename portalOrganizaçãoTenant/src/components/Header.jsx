import { Menu, LogOut, User, ChevronDown, Search, ChevronRight } from 'lucide-react'
import { useAuthStore } from '../store/authStore'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useState, useRef, useEffect, useMemo } from 'react'
import NotificationBell from './NotificationBell'
import ContextSwitcher from './ContextSwitcher'
import ThemeToggle from './ThemeToggle'
import GlobalTimerWidget from './GlobalTimerWidget'

const ROUTE_SEGMENT_LABELS = {
  tickets: 'Tickets',
  new: 'Novo',
  kanban: 'Kanban',
  gantt: 'Cronograma',
  problems: 'Problemas (ITIL)',
  changes: 'Mudanças / RFC',
  projects: 'Projetos',
  reports: 'Relatórios',
  dashboard: 'Dashboard',
  analytics: 'Analytics',
  time: 'Horas',
  catalog: 'Catálogo',
  categories: 'Categorias',
  approvals: 'Aprovações',
  inventory: 'Inventário',
  organization: 'Organização',
  clients: 'Clientes',
  assets: 'Ativos',
  licenses: 'Licenças',
  users: 'Utilizadores',
  directions: 'Direções',
  departments: 'Departamentos',
  sections: 'Secções',
  system: 'Sistema',
  slas: 'SLAs',
  priorities: 'Prioridades',
  types: 'Tipos',
  roles: 'Permissões',
  todos: 'Minhas Tarefas',
  'hours-bank': 'Bolsa de Horas',
  knowledge: 'Base de Conhecimento',
  tags: 'Tags',
  templates: 'Templates',
  'desktop-agent': 'Desktop Agent',
  settings: 'Configurações',
  subscription: 'Subscrição',
  profile: 'Perfil',
  edit: 'Editar',
}

const isDynamicId = (segment) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(segment) || /^\d+$/.test(segment)

const Header = ({ toggleSidebar }) => {
  const { user, logout } = useAuthStore()
  const navigate = useNavigate()
  const location = useLocation()
  const [showUserMenu, setShowUserMenu] = useState(false)
  const menuRef = useRef(null)

  const breadcrumbs = useMemo(() => {
    const parts = location.pathname.split('/').filter(Boolean)
    if (parts.length === 0) {
      return [{ label: 'Dashboard', path: '/' }]
    }

    const items = []
    let accPath = ''
    for (const part of parts) {
      accPath += `/${part}`
      const label = isDynamicId(part)
        ? 'Detalhe'
        : ROUTE_SEGMENT_LABELS[part] || part.charAt(0).toUpperCase() + part.slice(1)
      items.push({ label, path: accPath })
    }
    return items
  }, [location.pathname])

  // Fechar menu ao clicar fora ou com ESC
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setShowUserMenu(false)
      }
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setShowUserMenu(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  const handleOpenCommandPalette = () => {
    window.dispatchEvent(new CustomEvent('tdesk:open-command-palette'))
  }

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <header className="h-14 sm:h-16 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-3 sm:px-4 md:px-6 flex items-center justify-between gap-2 sticky top-0 z-10">
      {/* Left: Mobile Menu + Breadcrumbs */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={toggleSidebar}
          className="lg:hidden p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors flex-shrink-0"
          aria-label="Abrir menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <nav aria-label="Navegação estrutural" className="hidden sm:flex items-center gap-1 text-sm min-w-0">
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1
            return (
              <div key={crumb.path} className="flex items-center gap-1 min-w-0">
                {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />}
                {isLast ? (
                  <span className="font-semibold text-gray-900 dark:text-white truncate max-w-[180px] md:max-w-[240px]">
                    {crumb.label}
                  </span>
                ) : (
                  <Link
                    to={crumb.path}
                    className="text-gray-500 dark:text-gray-400 hover:text-primary-600 dark:hover:text-primary-400 transition-colors truncate max-w-[140px]"
                  >
                    {crumb.label}
                  </Link>
                )}
              </div>
            )
          })}
        </nav>
      </div>

      {/* Right */}
      <div className="ml-auto flex items-center gap-1 sm:gap-2 md:gap-3">
        {/* Command Palette Trigger (Ctrl+K) */}
        <button
          type="button"
          onClick={handleOpenCommandPalette}
          aria-label="Pesquisa rápida (Ctrl+K)"
          title="Pesquisa rápida (Ctrl+K)"
          className="inline-flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700/60 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-300 text-xs sm:text-sm transition-colors"
        >
          <Search className="w-4 h-4 flex-shrink-0" />
          <span className="hidden md:inline">Pesquisar...</span>
          <kbd className="hidden lg:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-semibold text-gray-500 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded">
            Ctrl+K
          </kbd>
        </button>

        {/* Global Active Timer */}
        <GlobalTimerWidget />

        {/* Theme Toggle */}
        <ThemeToggle />

        {/* Notifications */}
        <NotificationBell />

        {/* Context Switcher - Hidden on small mobile */}
        <div className="hidden sm:block">
          <ContextSwitcher />
        </div>

        {/* User Menu */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setShowUserMenu(!showUserMenu)}
            className="flex items-center gap-2 p-1.5 sm:p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            aria-label="Menu do utilizador"
          >
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-primary-500 flex items-center justify-center text-white font-semibold text-xs sm:text-sm">
              {user?.name?.charAt(0).toUpperCase()}
            </div>
            <div className="hidden md:block text-left">
              <p className="text-sm font-medium max-w-[120px] truncate">{user?.name}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {(() => {
                  if (!user?.role) return 'Utilizador'

                  const roleLabels = {
                    'super-admin': 'Super Admin',
                    'provider-admin': 'Admin Provider',
                    'admin': 'Admin Org',
                    'org-admin': 'Admin Org',
                    'org-manager': 'Gestor',
                    'org-technician': 'Técnico',
                    'supervisor': 'Supervisor',
                    'gerente': 'Gestor',
                    'technician': 'Técnico',
                    'tecnico': 'Técnico',
                    'agent': 'Agente',
                    'agente': 'Agente',
                    'client-admin': 'Admin Cliente',
                    'client-manager': 'Gestor Cliente',
                    'client-user': 'Utilizador Cliente'
                  }

                  return roleLabels[user.role] || user.role || 'Utilizador'
                })()}
              </p>
            </div>
            <ChevronDown className="hidden md:block w-4 h-4" />
          </button>

          {/* Dropdown Menu */}
          {showUserMenu && (
            <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 py-2 animate-fadeIn">
              <div className="px-4 py-2 border-b border-gray-200 dark:border-gray-700">
                <p className="text-sm font-medium truncate">{user?.name}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{user?.email}</p>
              </div>

              {/* Context Switcher on mobile */}
              <div className="sm:hidden px-4 py-2 border-b border-gray-200 dark:border-gray-700">
                <ContextSwitcher />
              </div>

              <button
                type="button"
                onClick={() => {
                  navigate('/profile')
                  setShowUserMenu(false)
                }}
                className="w-full flex items-center gap-2 px-4 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
              >
                <User className="w-4 h-4" />
                Perfil
              </button>

              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-2 px-4 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                Sair
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}

export default Header
