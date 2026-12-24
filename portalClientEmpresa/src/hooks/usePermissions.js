import { useMemo } from 'react';
import { useAuthStore } from '../store/authStore';

const expandActionAliases = (action) => {
  if (!action) return [];
  const aliases = new Set([action, 'manage', '*']);
  if (action === 'view') aliases.add('read');
  if (action === 'read') aliases.add('view');
  return Array.from(aliases);
};

/**
 * Hook para verificar permissões do utilizador no Portal do Cliente.
 * Suporta equivalência bidirecional read <-> view, wildcards manage/* e permissões em string ou objeto.
 */
export const usePermissions = () => {
  const { user } = useAuthStore();

  const hasRole = useMemo(() => {
    return (...roles) => {
      if (!user) return false;
      return roles.includes(user.role);
    };
  }, [user]);

  const can = useMemo(() => {
    return (resource, action) => {
      if (!user) return false;

      // client-admin tem acesso pleno aos recursos da sua empresa cliente
      if (user.role === 'client-admin' && ['client_users', 'directions', 'departments', 'sections', 'tickets', 'catalog', 'knowledge', 'assets', 'hours_bank'].includes(resource)) {
        return true;
      }

      if (!user.permissions || !Array.isArray(user.permissions)) {
        return false;
      }

      const acceptedActions = expandActionAliases(action);

      return user.permissions.some((p) => {
        if (typeof p === 'string') {
          if (p === '*' || p === `${resource}.*`) return true;
          const [pRes, pAct] = p.split('.');
          return (pRes === resource || pRes === '*') && acceptedActions.includes(pAct);
        }
        if (p && typeof p === 'object') {
          return (p.resource === resource || p.resource === '*') && acceptedActions.includes(p.action);
        }
        return false;
      });
    };
  }, [user]);

  // Alias compatível com chamadas no formato "resource.action"
  const hasPermission = useMemo(() => {
    return (permission) => {
      if (!permission) return true;
      if (typeof permission === 'string' && permission.includes('.')) {
        const [resource, action] = permission.split('.');
        return can(resource, action);
      }
      if (Array.isArray(permission) && permission.length === 2) {
        return can(permission[0], permission[1]);
      }
      return false;
    };
  }, [can]);

  const canAny = useMemo(() => {
    return (permissions) => {
      if (!user || !Array.isArray(permissions)) return false;
      return permissions.some(([resource, action]) => can(resource, action));
    };
  }, [user, can]);

  const canAll = useMemo(() => {
    return (permissions) => {
      if (!user || !Array.isArray(permissions)) return false;
      return permissions.every(([resource, action]) => can(resource, action));
    };
  }, [user, can]);

  const isLevel = useMemo(() => {
    return (...levels) => {
      if (!user) return false;
      
      const roleLevelMap = {
        'super-admin': 'organization',
        'provider-admin': 'organization',
        'admin': 'organization',
        'org-admin': 'organization',
        'admin-org': 'organization',
        'org-manager': 'organization',
        'gerente': 'organization',
        'supervisor': 'organization',
        'org-technician': 'organization',
        'agent': 'organization',
        'agente': 'organization',
        'client-admin': 'client',
        'client-manager': 'client',
        'client-user': 'user',
        'client-viewer': 'user'
      };
      
      const userLevel = roleLevelMap[user.role] || 'user';
      return levels.includes(userLevel);
    };
  }, [user]);

  const getPermissions = useMemo(() => {
    return () => {
      if (!user || !user.permissions) return [];
      return user.permissions.map((p) => {
        if (typeof p === 'string') {
          const [resource, action] = p.split('.');
          return { resource, action, displayName: p };
        }
        return {
          resource: p.resource,
          action: p.action,
          displayName: p.displayName || `${p.resource}.${p.action}`,
          scope: p.scope
        };
      });
    };
  }, [user]);

  const isAdmin = useMemo(() => {
    return (
      hasRole('super-admin', 'provider-admin', 'admin', 'org-admin', 'admin-org') ||
      can('settings', 'update') ||
      can('users', 'delete')
    );
  }, [hasRole, can]);

  const isClientAdmin = useMemo(() => {
    return (
      hasRole('client-admin') ||
      can('client_users', 'create') ||
      can('client_users', 'delete') ||
      can('client_users', 'manage')
    );
  }, [hasRole, can]);

  const isClientApprover = useMemo(() => {
    if (!user) return false;
    if (isClientAdmin) return true;
    if (user.settings?.canApprove === true || user.canApprove === true) return true;
    if (user.permissions && typeof user.permissions === 'object' && !Array.isArray(user.permissions)) {
      if (user.permissions.canApproveRequests === true) return true;
    }
    return can('catalog', 'approve') || can('tickets', 'approve');
  }, [user, isClientAdmin, can]);

  const canAccessSettings = useMemo(() => {
    return isClientAdmin || can('settings', 'view') || can('settings', 'update');
  }, [isClientAdmin, can]);

  return {
    can,
    hasPermission,
    canAny,
    canAll,
    hasRole,
    isLevel,
    getPermissions,
    isAdmin,
    isClientAdmin,
    isClientApprover,
    canAccessSettings,
    user
  };
};

export default usePermissions;
