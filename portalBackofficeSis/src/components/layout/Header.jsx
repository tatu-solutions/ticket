import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, Search, Menu, Building2, Users, Clock, X, Loader2, CheckCircle2, ChevronRight } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import organizationService from '../../services/organizationService';
import userService from '../../services/userService';
import subscriptionService from '../../services/subscriptionService';
import ThemeToggle from './ThemeToggle';

const ROUTE_SEGMENT_LABELS = {
  dashboard: 'Dashboard',
  organizations: 'Organizações',
  users: 'Utilizadores',
  plans: 'Planos',
  subscriptions: 'Subscrições',
  pending: 'Aprovações',
  monitoring: 'Monitorização',
  logs: 'Logs',
  performance: 'Performance',
  reports: 'Relatórios',
  financial: 'Financeiro',
  support: 'Suporte',
  settings: 'Configurações',
  email: 'Email',
  security: 'Segurança',
  integrations: 'Integrações',
  'landing-page': 'Landing Page',
  audit: 'Auditoria',
  history: 'Histórico',
  downloads: 'Downloads',
  'desktop-agent': 'Desktop Agent',
  new: 'Novo',
  edit: 'Editar',
};

const isDynamicId = (segment) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(segment) || /^\d+$/.test(segment);

const Header = ({ onToggleSidebar }) => {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();

  const breadcrumbs = useMemo(() => {
    const parts = location.pathname.split('/').filter(Boolean);
    if (parts.length === 0) return [{ label: 'Dashboard', path: '/dashboard' }];
    const items = [];
    let accPath = '';
    for (const part of parts) {
      accPath += `/${part}`;
      const label = isDynamicId(part)
        ? 'Detalhe'
        : ROUTE_SEGMENT_LABELS[part] || part.charAt(0).toUpperCase() + part.slice(1);
      items.push({ label, path: accPath });
    }
    return items;
  }, [location.pathname]);

  // Pesquisa global
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchCache, setSearchCache] = useState({ loaded: false, organizations: [], users: [] });
  const searchRef = useRef(null);

  // Notificações reais (aprovações pendentes)
  const [notifOpen, setNotifOpen] = useState(false);
  const [loadingNotifs, setLoadingNotifs] = useState(false);
  const [pendingApprovals, setPendingApprovals] = useState([]);
  const notifRef = useRef(null);

  const loadPendingApprovals = useCallback(async () => {
    try {
      setLoadingNotifs(true);
      const data = await subscriptionService.getPending({ limit: 5 });
      const list = data?.subscriptions || data?.pending || data?.data || [];
      setPendingApprovals(Array.isArray(list) ? list : []);
    } catch {
      setPendingApprovals([]);
    } finally {
      setLoadingNotifs(false);
    }
  }, []);

  useEffect(() => {
    loadPendingApprovals();
  }, [loadPendingApprovals]);

  const ensureSearchData = useCallback(async () => {
    if (searchCache.loaded) return;
    try {
      setSearching(true);
      const [orgsRes, usersRes] = await Promise.allSettled([
        organizationService.getAll(),
        userService.getAll()
      ]);
      const organizations =
        orgsRes.status === 'fulfilled' ? (orgsRes.value?.organizations || []) : [];
      const users =
        usersRes.status === 'fulfilled' ? (usersRes.value?.users || []) : [];
      setSearchCache({ loaded: true, organizations, users });
    } finally {
      setSearching(false);
    }
  }, [searchCache.loaded]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (searchRef.current && !searchRef.current.contains(event.target)) {
        setSearchOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setNotifOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const matchedOrgs = normalizedQuery
    ? searchCache.organizations
        .filter(
          (org) =>
            org.name?.toLowerCase().includes(normalizedQuery) ||
            org.email?.toLowerCase().includes(normalizedQuery)
        )
        .slice(0, 5)
    : [];

  const matchedUsers = normalizedQuery
    ? searchCache.users
        .filter(
          (u) =>
            u.name?.toLowerCase().includes(normalizedQuery) ||
            u.email?.toLowerCase().includes(normalizedQuery)
        )
        .slice(0, 5)
    : [];

  const hasResults = matchedOrgs.length > 0 || matchedUsers.length > 0;

  const handleSelectResult = (path) => {
    setSearchOpen(false);
    setSearchQuery('');
    navigate(path);
  };

  const handleToggleNotifs = () => {
    const nextOpen = !notifOpen;
    setNotifOpen(nextOpen);
    if (nextOpen) {
      loadPendingApprovals();
    }
  };

  return (
    <header className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 h-16 flex items-center justify-between px-3 sm:px-6 gap-2 sm:gap-3 sticky top-0 z-20">
      {/* Mobile menu button */}
      {onToggleSidebar && (
        <button
          type="button"
          onClick={onToggleSidebar}
          className="lg:hidden p-2 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 flex-shrink-0"
          aria-label="Abrir menu"
        >
          <Menu className="w-6 h-6" />
        </button>
      )}

      {/* Breadcrumbs estruturais (Desktop) */}
      <nav aria-label="Navegação estrutural" className="hidden xl:flex items-center gap-1 text-sm min-w-0 shrink-0">
        {breadcrumbs.map((crumb, idx) => {
          const isLast = idx === breadcrumbs.length - 1;
          return (
            <div key={crumb.path} className="flex items-center gap-1 min-w-0">
              {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />}
              {isLast ? (
                <span className="font-semibold text-gray-900 dark:text-white truncate max-w-[180px]">
                  {crumb.label}
                </span>
              ) : (
                <Link
                  to={crumb.path}
                  className="text-gray-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 truncate max-w-[140px] transition-colors"
                >
                  {crumb.label}
                </Link>
              )}
            </div>
          );
        })}
      </nav>

      {/* Pesquisa Global Funcional */}
      <div className="flex-1 max-w-xl relative" ref={searchRef}>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-gray-500 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => {
              setSearchOpen(true);
              ensureSearchData();
            }}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchOpen(true);
              ensureSearchData();
            }}
            placeholder="Pesquisar organizações ou utilizadores..."
            aria-label="Pesquisar organizações ou utilizadores"
            className="w-full pl-9 pr-8 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-400"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Limpar pesquisa"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {searchOpen && normalizedQuery.length > 0 && (
          <div className="absolute left-0 right-0 mt-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl overflow-hidden z-50">
            {searching ? (
              <div className="flex items-center justify-center gap-2 p-4 text-sm text-gray-500 dark:text-gray-400">
                <Loader2 className="w-4 h-4 animate-spin" />
                A pesquisar...
              </div>
            ) : !hasResults ? (
              <div className="p-4 text-center text-sm text-gray-500 dark:text-gray-400">
                Nenhum resultado encontrado para &ldquo;{searchQuery}&rdquo;
              </div>
            ) : (
              <div className="max-h-80 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-700">
                {matchedOrgs.length > 0 && (
                  <div className="p-2">
                    <p className="px-2 py-1 text-xs font-semibold uppercase tracking-wider text-gray-400">
                      Organizações
                    </p>
                    {matchedOrgs.map((org) => (
                      <button
                        key={org.id}
                        type="button"
                        onClick={() => handleSelectResult(`/organizations/${org.id}`)}
                        className="w-full flex items-center gap-3 px-2 py-2 text-left rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                      >
                        <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400 flex-shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                            {org.name}
                          </p>
                          <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                            {org.email}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {matchedUsers.length > 0 && (
                  <div className="p-2">
                    <p className="px-2 py-1 text-xs font-semibold uppercase tracking-wider text-gray-400">
                      Utilizadores Provider
                    </p>
                    {matchedUsers.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => handleSelectResult(`/users/${u.id}/edit`)}
                        className="w-full flex items-center gap-3 px-2 py-2 text-left rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                      >
                        <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                            {u.name}
                          </p>
                          <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                            {u.email}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right Section */}
      <div className="flex items-center gap-1.5 sm:gap-3 flex-shrink-0">
        {/* Theme Toggle */}
        <ThemeToggle />

        {/* Notificações Reais */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={handleToggleNotifs}
            aria-label="Notificações e aprovações pendentes"
            className="relative p-2 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
          >
            <Bell className="w-5 h-5" />
            {pendingApprovals.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full bg-red-500 text-white text-[10px] font-bold">
                {pendingApprovals.length > 9 ? '9+' : pendingApprovals.length}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                  Aprovações & Alertas
                </h3>
                {pendingApprovals.length > 0 && (
                  <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
                    {pendingApprovals.length} pendente(s)
                  </span>
                )}
              </div>

              {loadingNotifs ? (
                <div className="p-6 flex items-center justify-center gap-2 text-sm text-gray-500 dark:text-gray-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  A verificar...
                </div>
              ) : pendingApprovals.length === 0 ? (
                <div className="p-6 text-center">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                  <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
                    Tudo em dia
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    Sem subscrições pendentes de aprovação.
                  </p>
                </div>
              ) : (
                <div className="max-h-72 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-700">
                  {pendingApprovals.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('/subscriptions/pending');
                      }}
                      className="w-full px-4 py-3 text-left hover:bg-gray-50 dark:hover:bg-gray-700/60 transition-colors flex items-start gap-3"
                    >
                      <Clock className="w-4 h-4 text-amber-500 mt-0.5 flex-shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                          {sub.organization?.name || 'Organização'}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                          Plano {sub.plan?.displayName || sub.planFormatted || 'N/A'} — aguarda aprovação
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              <div className="px-4 py-2.5 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false);
                    navigate('/subscriptions/pending');
                  }}
                  className="w-full text-center text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Ver todas as aprovações pendentes
                </button>
              </div>
            </div>
          )}
        </div>

        {/* User Info */}
        <div className="flex items-center gap-2.5 pl-1">
          <div className="hidden md:block text-right max-w-[160px]">
            <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
              {user?.name}
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
              {user?.email}
            </p>
          </div>
          <div className="w-9 h-9 rounded-full bg-blue-600 flex items-center justify-center text-white font-semibold text-sm flex-shrink-0">
            {user?.name?.charAt(0)?.toUpperCase() || 'U'}
          </div>
        </div>
      </div>
    </header>
  );
};

export default Header;
