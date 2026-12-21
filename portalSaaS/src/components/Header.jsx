import { useState, useRef, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X, ChevronDown, Building2, Users } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import ThemeToggle from './ThemeToggle';

const Header = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [showLoginOptions, setShowLoginOptions] = useState(false);
  const loginDropdownRef = useRef(null);
  const location = useLocation();

  const orgPortalUrl =
    import.meta.env.VITE_ORGANIZATION_PORTAL_URL || 'https://tdesk-organizacao.tatusolutions.com';
  const clientPortalUrl =
    import.meta.env.VITE_CLIENT_PORTAL_URL || 'https://tdesk-cliente.tatusolutions.com';

  const navigation = [
    { name: 'Início', href: '/' },
    { name: 'Funcionalidades', href: '/features' },
    { name: 'Preços', href: '/pricing' },
    { name: 'Produtos', href: '/produtos' },
    { name: 'Sobre', href: '/about' },
    { name: 'Contacto', href: '/contact' }
  ];

  const isActive = (path) => location.pathname === path;

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (loginDropdownRef.current && !loginDropdownRef.current.contains(event.target)) {
        setShowLoginOptions(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setShowLoginOptions(false);
        setIsMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <header className="bg-white/85 dark:bg-slate-900/90 backdrop-blur-lg border-b border-gray-200/70 dark:border-slate-700/70 sticky top-0 z-50 transition-colors">
      <nav className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          {/* Logo */}
          <Link to="/" className="flex items-center space-x-2 flex-shrink-0">
            <img
              src="/TDESK.png"
              alt="T-Desk"
              className="h-9 sm:h-10 w-auto"
            />
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center space-x-6 lg:space-x-8">
            {navigation.map((item) => (
              <Link
                key={item.name}
                to={item.href}
                className={`text-sm font-medium transition-colors ${
                  isActive(item.href)
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-gray-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400'
                }`}
              >
                {item.name}
              </Link>
            ))}
          </div>

          {/* CTA Buttons */}
          <div className="hidden md:flex items-center gap-3 relative">
            <ThemeToggle />
            <div className="relative" ref={loginDropdownRef}>
              <button
                type="button"
                onClick={() => setShowLoginOptions((prev) => !prev)}
                aria-expanded={showLoginOptions}
                aria-haspopup="menu"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-gray-700 dark:text-slate-200 border border-gray-200 dark:border-slate-700 rounded-lg hover:border-blue-300 dark:hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
              >
                Entrar no Portal
                <ChevronDown className={`w-4 h-4 transition-transform ${showLoginOptions ? 'rotate-180' : ''}`} />
              </button>

              {showLoginOptions && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-64 bg-white dark:bg-slate-800 rounded-xl shadow-2xl border border-gray-100 dark:border-slate-700 p-2.5 z-50"
                >
                  <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-400">
                    Escolher portal
                  </p>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowLoginOptions(false);
                      window.location.href = orgPortalUrl;
                    }}
                    className="w-full flex items-center gap-2.5 text-left px-3 py-2.5 rounded-lg text-sm font-medium text-gray-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-slate-700 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                  >
                    <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400 flex-shrink-0" />
                    <span>Portal de Organizações</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowLoginOptions(false);
                      window.location.href = clientPortalUrl;
                    }}
                    className="w-full flex items-center gap-2.5 text-left mt-1 px-3 py-2.5 rounded-lg text-sm font-medium text-gray-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-slate-700 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                  >
                    <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
                    <span>Portal de Clientes</span>
                  </button>
                </div>
              )}
            </div>
            <Link
              to="/onboarding"
              className="px-5 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-sm font-medium rounded-lg hover:from-blue-700 hover:to-indigo-700 transition-all duration-200 shadow-md hover:shadow-lg"
            >
              Começar Agora
            </Link>
          </div>

          {/* Mobile Controls */}
          <div className="md:hidden flex items-center gap-2">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className="p-2 rounded-lg text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
              aria-label={isMenuOpen ? 'Fechar menu' : 'Abrir menu'}
            >
              {isMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        <AnimatePresence>
          {isMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="md:hidden border-t border-gray-200 dark:border-slate-700 py-4 overflow-hidden"
            >
              <div className="space-y-3">
                {navigation.map((item) => (
                  <Link
                    key={item.name}
                    to={item.href}
                    onClick={() => setIsMenuOpen(false)}
                    className={`block py-1 text-base font-medium transition-colors ${
                      isActive(item.href)
                        ? 'text-blue-600 dark:text-blue-400'
                        : 'text-gray-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400'
                    }`}
                  >
                    {item.name}
                  </Link>
                ))}

                {/* Mobile CTA */}
                <div className="pt-4 border-t border-gray-200 dark:border-slate-700">
                  <div className="mb-3 space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-400">
                      Entrar / Login
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        window.location.href = orgPortalUrl;
                      }}
                      className="w-full flex items-center gap-2.5 text-left px-4 py-3 rounded-lg text-sm font-medium text-gray-700 dark:text-slate-200 border border-gray-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400"
                    >
                      <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      Portal de Organizações
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        window.location.href = clientPortalUrl;
                      }}
                      className="w-full flex items-center gap-2.5 text-left px-4 py-3 rounded-lg text-sm font-medium text-gray-700 dark:text-slate-200 border border-gray-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400"
                    >
                      <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                      Portal de Clientes
                    </button>
                  </div>
                  <Link
                    to="/onboarding"
                    onClick={() => setIsMenuOpen(false)}
                    className="block text-center px-6 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-medium rounded-lg hover:from-blue-700 hover:to-indigo-700 transition-all duration-200"
                  >
                    Começar Agora
                  </Link>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </nav>
    </header>
  );
};

export default Header;
