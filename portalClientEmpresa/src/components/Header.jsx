import { Menu, LogOut, User, ChevronDown, Plus, Search, ChevronRight } from 'lucide-react'
import { useAuthStore } from '../store/authStore'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useState, useRef, useEffect, useMemo } from 'react'
import NotificationBell from './NotificationBell'
import ContextSwitcher from './ContextSwitcher'
import ThemeToggle from './ThemeToggle'

const ROUTE_SEGMENT_LABELS = {
  'service-catalog': 'Catálogo de Serviços',
  'my-requests': 'Minhas Solicitações',
  tickets: 'Solicitações',
  approvals: 'Aprovações',
  knowledge: 'Base de Conhecimento',
  'hours-bank': 'Bolsa de Horas',
  'my-assets': 'Meus Equipamentos',
  'my-projects': 'Meus Projetos',
  todos: 'Minhas Tarefas',
  organization: 'Minha Organização',
  'desktop-agent': 'Desktop Agent',
  profile: 'Meu Perfil',
  catalog: 'Catálogo',
  'access-denied': 'Acesso Restrito',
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
      // Segmento /tickets redireciona para /my-requests para evitar link quebrado no breadcrumb
      const targetPath = accPath === '/tickets' ? '/my-requests' : accPath
      items.push({ label, path: targetPath })
    }
    return items
  }, [location.pathname])

  const handleOpenCommandPalette = () => {
    window.dispatchEvent(new CustomEvent('tdesk-client:open-command-palette'))
  }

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
                    className="text-gray-500 dark:text-gray-400 hover:text-primary-600 dark:hover:text-primary-400 truncate max-w-[140px] transition-colors"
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
        {/* Trigger visível do Command Palette (Ctrl+K) */}
        <button
          type="button"
          onClick={handleOpenCommandPalette}
          aria-label="Abrir pesquisa rápida (Ctrl+K)"
          title="Pesquisa rápida (Ctrl+K)"
          className="hidden md:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700/60 hover:bg-gray-100 dark:hover:bg-gray-700 text-xs text-gray-500 dark:text-gray-300 transition-colors"
        >
          <Search className="w-3.5 h-3.5" />
          <span>Ir para...</span>
          <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded">
            Ctrl+K
          </kbd>
        </button>

        {/* Ação rápida: Nova Solicitação */}
        <button
          type="button"
          onClick={() => navigate('/service-catalog')}
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-xs sm:text-sm font-medium transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span className="hidden md:inline">Nova Solicitação</span>
          <span className="md:hidden">Nova</span>
        </button>

        {/* Context Switcher - Hidden on small mobile */}
        <div className="hidden sm:block">
          <ContextSwitcher />
        </div>

        {/* Theme Toggle */}
        <ThemeToggle />

        {/* Notifications */}
        <NotificationBell />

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
            <span className="hidden md:inline text-sm font-medium max-w-[120px] truncate">{user?.name}</span>
            <ChevronDown className="hidden md:block w-4 h-4" />
          </button>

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
                Meu Perfil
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
