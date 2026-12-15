import { useState, useRef, useEffect } from 'react';
import { Building2, Users, ChevronDown, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import api from '../services/api';
import toast from 'react-hot-toast';

/**
 * ContextSwitcher Component
 * 
 * Displays current context in header/navbar and allows switching between contexts
 * Used during active session to switch between organizations and client companies
 * 
 * Features:
 * - Display current context (organization or client name)
 * - Dropdown with available contexts
 * - Visual indicator for active context
 * - Handle context switch action and API call
 * - Show loading state during switch
 * - Handle errors and display user feedback
 * - Redirect to appropriate portal if switching between organization and client contexts
 */
const ContextSwitcher = () => {
  const { user, organization, setAuth, updateUser } = useAuthStore();
  const [isOpen, setIsOpen] = useState(false);
  const [contexts, setContexts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState(null);
  const dropdownRef = useRef(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Carregar nome da organização se ainda não estiver presente no store
  useEffect(() => {
    if (user && !user.organization?.name && !user.organizationName && !organization?.name && contexts.length === 0) {
      fetchContexts(true);
    }
  }, [user?.organizationId]);

  // Fetch available contexts when dropdown opens
  useEffect(() => {
    if (isOpen && contexts.length === 0) {
      fetchContexts(false);
    }
  }, [isOpen]);

  const fetchContexts = async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const response = await api.get('/auth/contexts');
      const allContexts = response.data.contexts || [];
      const filteredContexts = allContexts.filter(
        (ctx) => (ctx.contextType || ctx.type) === 'organization'
      );
      setContexts(filteredContexts);

      // Enriquecer o nome da organização ativa no authStore para exibir no botão
      if (user?.organizationId && !user.organization?.name && !user.organizationName) {
        const activeCtx = filteredContexts.find(
          (ctx) => ctx.organizationId === user.organizationId || ctx.contextId === user.organizationId
        );
        if (activeCtx?.organizationName) {
          updateUser({
            organizationName: activeCtx.organizationName,
            organization: {
              ...(user.organization || {}),
              id: activeCtx.organizationId || user.organizationId,
              name: activeCtx.organizationName,
            },
          });
        }
      }
    } catch (err) {
      if (!silent) {
        console.error('Error fetching contexts:', err);
        setError('Erro ao carregar contextos disponíveis');
        toast.error('Erro ao carregar contextos disponíveis');
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  };

  const handleContextSwitch = async (context) => {
    if (switching) return;

    const isCurrent = isCurrentContext(context);
    if (isCurrent) {
      setIsOpen(false);
      return;
    }

    setSwitching(true);
    setError(null);

    try {
      const ctxType = context.contextType || context.type || 'organization';
      const response = await api.post('/auth/switch-context', {
        contextId: context.contextId || context.id,
        contextType: ctxType
      });

      const { token: newToken, user: newUser, context: newContext } = response.data;
      const mergedUser = {
        ...newUser,
        organizationId: newUser?.organizationId || newContext?.organizationId || context.organizationId,
        organizationName: newUser?.organizationName || newContext?.organizationName || context.organizationName,
        organization: newUser?.organization || (
          (newContext?.organizationName || context.organizationName)
            ? {
                id: newContext?.organizationId || context.organizationId,
                name: newContext?.organizationName || context.organizationName,
              }
            : undefined
        ),
      };

      // Update auth store with new token and user data
      setAuth(mergedUser, newToken);

      toast.success(`Contexto alterado para ${ctxType === 'organization' ? context.organizationName : context.clientName}`);

      // Este componente pertence exclusivamente ao Portal da Organização
      const currentPortal = 'organization';
      const targetPortal = ctxType === 'organization' ? 'organization' : 'client';

      if (currentPortal !== targetPortal) {
        const targetUrl = targetPortal === 'organization' 
          ? import.meta.env.VITE_ORGANIZATION_PORTAL_URL || 'http://localhost:5173'
          : import.meta.env.VITE_CLIENT_PORTAL_URL || 'http://localhost:5174';
        
        window.location.href = targetUrl;
      } else {
        window.location.reload();
      }
    } catch (err) {
      console.error('Error switching context:', err);
      const errorMessage = err.response?.data?.error || 'Erro ao trocar contexto';
      setError(errorMessage);
      toast.error(errorMessage);
      setSwitching(false);
    }
  };

  const isCurrentContext = (context) => {
    if (!user) return false;
    const ctxType = context.contextType || context.type;
    
    if (ctxType === 'organization') {
      return user.organizationId === context.organizationId || user.organizationId === context.contextId;
    } else {
      return user.clientId === context.clientId || user.clientId === context.contextId;
    }
  };

  const getCurrentContextName = () => {
    if (!user) return 'Organização';
    
    if (user.organization?.name) return user.organization.name;
    if (user.organizationName) return user.organizationName;
    if (organization?.name) return organization.name;

    const matchedOrg = contexts.find(
      (ctx) => ctx.organizationId === user.organizationId || ctx.contextId === user.organizationId
    );
    if (matchedOrg?.organizationName) return matchedOrg.organizationName;

    if (user.clientId && user.client?.name) {
      return user.client.name;
    }
    
    return 'Organização';
  };

  const getCurrentContextType = () => {
    if (!user) return 'organization';
    return user.organizationId ? 'organization' : 'client';
  };

  // Group contexts by type
  const organizationContexts = contexts.filter(ctx => (ctx.contextType || ctx.type) === 'organization');
  const clientContexts = contexts.filter(ctx => (ctx.contextType || ctx.type) === 'client');

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Current Context Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        disabled={switching}
        className={`flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors ${
          switching ? 'opacity-50 cursor-not-allowed' : ''
        }`}
        aria-label="Trocar contexto"
      >
        {getCurrentContextType() === 'organization' ? (
          <Building2 className="w-4 h-4 text-red-600 dark:text-red-400" />
        ) : (
          <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />
        )}
        <span className="text-sm font-medium hidden md:inline">
          {getCurrentContextName()}
        </span>
        {switching ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        )}
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 py-2 max-h-96 overflow-y-auto z-50">
          {/* Header */}
          <div className="px-4 py-2 border-b border-gray-200 dark:border-gray-700">
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
              Trocar Contexto
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Selecione uma organização ou empresa
            </p>
          </div>

          {/* Loading State */}
          {loading && (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
            </div>
          )}

          {/* Error State */}
          {error && !loading && (
            <div className="px-4 py-3 mx-2 my-2 bg-red-50 dark:bg-red-900/20 rounded-lg">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
              </div>
            </div>
          )}

          {/* Contexts List */}
          {!loading && !error && contexts.length === 0 && (
            <div className="px-4 py-8 text-center">
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Nenhum contexto adicional disponível
              </p>
            </div>
          )}

          {!loading && !error && contexts.length > 0 && (
            <div className="py-2">
              {/* Organization Contexts */}
              {organizationContexts.length > 0 && (
                <div className="mb-2">
                  <div className="px-4 py-2">
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-gray-500 dark:text-gray-400" />
                      <span className="text-xs font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wide">
                        Organizações
                      </span>
                    </div>
                  </div>
                  {organizationContexts.map((context) => {
                    const isCurrent = isCurrentContext(context);
                    return (
                      <button
                        key={context.contextId || context.id || context.organizationId}
                        onClick={() => handleContextSwitch(context)}
                        disabled={switching || isCurrent}
                        className={`w-full text-left px-4 py-2.5 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors ${
                          isCurrent ? 'bg-red-50 dark:bg-red-900/20' : ''
                        } ${switching ? 'opacity-50 cursor-not-allowed' : ''}`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              {isCurrent && (
                                <CheckCircle2 className="w-4 h-4 text-red-600 dark:text-red-400 flex-shrink-0" />
                              )}
                              <span className="text-sm font-medium text-gray-900 dark:text-white truncate">
                                {context.organizationName}
                              </span>
                            </div>
                            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                              isCurrent
                                ? 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300'
                                : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400'
                            }`}>
                              {context.role}
                            </span>
                          </div>
                          {isCurrent && (
                            <span className="text-xs font-medium text-red-600 dark:text-red-400 whitespace-nowrap">
                              Ativo
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Client Contexts */}
              {clientContexts.length > 0 && (
                <div>
                  {organizationContexts.length > 0 && (
                    <div className="border-t border-gray-200 dark:border-gray-700 my-2" />
                  )}
                  <div className="px-4 py-2">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-gray-500 dark:text-gray-400" />
                      <span className="text-xs font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wide">
                        Empresas Cliente
                      </span>
                    </div>
                  </div>
                  {clientContexts.map((context) => {
                    const isCurrent = isCurrentContext(context);
                    return (
                      <button
                        key={context.contextId || context.id || context.organizationId}
                        onClick={() => handleContextSwitch(context)}
                        disabled={switching || isCurrent}
                        className={`w-full text-left px-4 py-2.5 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors ${
                          isCurrent ? 'bg-blue-50 dark:bg-blue-900/20' : ''
                        } ${switching ? 'opacity-50 cursor-not-allowed' : ''}`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              {isCurrent && (
                                <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 flex-shrink-0" />
                              )}
                              <span className="text-sm font-medium text-gray-900 dark:text-white truncate">
                                {context.clientName}
                              </span>
                            </div>
                            <span className="text-xs text-gray-600 dark:text-gray-400">
                              Cliente de: {context.organizationName}
                            </span>
                          </div>
                          {isCurrent && (
                            <span className="text-xs font-medium text-blue-600 dark:text-blue-400 whitespace-nowrap">
                              Ativo
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ContextSwitcher;
