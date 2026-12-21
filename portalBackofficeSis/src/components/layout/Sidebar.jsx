import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import {
  LayoutDashboard,
  Building2,
  Users,
  CreditCard,
  Activity,
  FileText,
  Settings,
  Shield,
  LogOut,
  ChevronDown,
  Globe,
  Mail,
  Lock,
  Plug,
  Receipt,
  Clock,
  Monitor,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react';
import { clsx } from 'clsx';
import useAuthStore from '../../store/authStore';

const Sidebar = ({ onNavigate, collapsed = false, onToggleCollapse }) => {
  const { user, logout } = useAuthStore();
  const location = useLocation();
  const navigate = useNavigate();
  const [settingsOpen, setSettingsOpen] = useState(location.pathname.startsWith('/settings'));

  const navigation = [
    { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { name: 'Organizações', href: '/organizations', icon: Building2 },
    { name: 'Utilizadores', href: '/users', icon: Users },
    { name: 'Planos', href: '/plans', icon: CreditCard },
    { name: 'Subscrições', href: '/subscriptions', icon: Receipt },
    { name: 'Aprovações', href: '/subscriptions/pending', icon: Clock },
    { name: 'Monitorização', href: '/monitoring', icon: Activity },
    { name: 'Relatórios', href: '/reports', icon: FileText },
    { name: 'Auditoria', href: '/audit', icon: Shield },
    { name: 'Desktop Agent', href: '/downloads/desktop-agent', icon: Monitor },
  ];

  const settingsSubmenu = [
    { name: 'Geral', href: '/settings', icon: Settings },
    { name: 'Landing Page', href: '/settings/landing-page', icon: Globe },
    { name: 'Email', href: '/settings/email', icon: Mail },
    { name: 'Segurança', href: '/settings/security', icon: Lock },
    { name: 'Integrações', href: '/settings/integrations', icon: Plug },
  ];

  return (
    <div
      className={clsx(
        'flex flex-col h-screen bg-gray-900 text-white border-r border-gray-800 transition-all duration-200',
        collapsed ? 'w-64 lg:w-20' : 'w-64'
      )}
    >
      {/* Logo + Toggle Desktop Collapse */}
      <div className="flex items-center justify-between h-16 px-3.5 border-b border-gray-800 gap-2">
        <div className={clsx('flex items-center gap-2.5 min-w-0', collapsed && 'lg:justify-center lg:w-full')}>
          <img
            src="/TDESK.png"
            alt="T-Desk"
            className="h-8 w-auto flex-shrink-0"
          />
          <span
            className={clsx(
              'text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30',
              collapsed && 'lg:hidden'
            )}
          >
            Provider
          </span>
        </div>
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
            title={collapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
            className="hidden lg:inline-flex p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition-colors flex-shrink-0"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navigation.map((item) => (
          <NavLink
            key={item.name}
            to={item.href}
            onClick={onNavigate}
            title={collapsed ? item.name : undefined}
            className={({ isActive }) =>
              clsx(
                'flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-colors',
                collapsed && 'lg:justify-center lg:px-2',
                isActive
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-gray-300 hover:bg-gray-800 hover:text-white'
              )
            }
          >
            <item.icon className={clsx('w-5 h-5 flex-shrink-0', collapsed ? 'mr-3 lg:mr-0' : 'mr-3')} />
            <span className={clsx('truncate', collapsed && 'lg:hidden')}>{item.name}</span>
          </NavLink>
        ))}

        {/* Settings with submenu */}
        <div>
          <button
            type="button"
            title={collapsed ? 'Configurações' : undefined}
            onClick={() => {
              if (collapsed && window.innerWidth >= 1024) {
                navigate('/settings');
              } else {
                setSettingsOpen(!settingsOpen);
              }
            }}
            className={clsx(
              'flex items-center justify-between w-full px-3 py-2 text-sm font-medium rounded-lg transition-colors',
              collapsed && 'lg:justify-center lg:px-2',
              location.pathname.startsWith('/settings')
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-gray-300 hover:bg-gray-800 hover:text-white'
            )}
          >
            <div className="flex items-center">
              <Settings className={clsx('w-5 h-5 flex-shrink-0', collapsed ? 'mr-3 lg:mr-0' : 'mr-3')} />
              <span className={clsx(collapsed && 'lg:hidden')}>Configurações</span>
            </div>
            <ChevronDown className={clsx('w-4 h-4 transition-transform', settingsOpen && 'rotate-180', collapsed && 'lg:hidden')} />
          </button>

          {settingsOpen && (
            <div className={clsx('mt-1 ml-4 space-y-1', collapsed && 'lg:hidden')}>
              {settingsSubmenu.map((item) => (
                <NavLink
                  key={item.name}
                  to={item.href}
                  end={item.href === '/settings'}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    clsx(
                      'flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-colors',
                      isActive
                        ? 'bg-gray-800 text-blue-400'
                        : 'text-gray-400 hover:bg-gray-800 hover:text-white'
                    )
                  }
                >
                  <item.icon className="w-4 h-4 mr-3 flex-shrink-0" />
                  <span className="truncate">{item.name}</span>
                </NavLink>
              ))}
            </div>
          )}
        </div>
      </nav>

      {/* User Info */}
      <div className="p-3.5 border-t border-gray-800">
        <div className={clsx('flex items-center mb-3', collapsed && 'lg:justify-center')}>
          <div className="flex-shrink-0" title={collapsed ? `${user?.name || 'Utilizador'} (${user?.role || 'Admin'})` : undefined}>
            <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white font-semibold">
              {user?.name?.charAt(0)?.toUpperCase() || 'U'}
            </div>
          </div>
          <div className={clsx('ml-3 flex-1 min-w-0', collapsed && 'lg:hidden')}>
            <p className="text-sm font-medium text-white truncate">
              {user?.name || 'Utilizador'}
            </p>
            <p className="text-xs text-gray-400 truncate">
              {user?.role || 'Admin'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          title={collapsed ? 'Sair' : undefined}
          className={clsx(
            'flex items-center w-full px-3 py-2 text-sm font-medium text-gray-300 rounded-lg hover:bg-gray-800 hover:text-white transition-colors',
            collapsed && 'lg:justify-center lg:px-2'
          )}
        >
          <LogOut className={clsx('w-5 h-5 flex-shrink-0', collapsed ? 'mr-3 lg:mr-0' : 'mr-3')} />
          <span className={clsx(collapsed && 'lg:hidden')}>Sair</span>
        </button>
      </div>
    </div>
  );
};

export default Sidebar;
