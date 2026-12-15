import { Navigate } from 'react-router-dom';
import { usePermissions } from '../hooks/usePermissions';
import AccessDenied from './AccessDenied';

/**
 * Componente para proteger rotas com base em permissões no Portal do Cliente
 */
export const ProtectedRoute = ({
  children,
  resource,
  action,
  anyPermissions,
  adminOrPerm = false,
  roles,
  redirectTo = '/',
  showDenied = false
}) => {
  const { can, canAny, hasRole, isClientAdmin, user } = usePermissions();

  // Se não estiver autenticado
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const deny = () => {
    if (showDenied) {
      return (
        <AccessDenied
          title="Acesso Restrito"
          message="Não tem permissão para aceder a esta secção do portal. Contacte o administrador da sua empresa se precisar de acesso."
          redirectPath={redirectTo}
          redirectLabel="Voltar ao Início"
        />
      );
    }
    return <Navigate to={redirectTo} replace />;
  };

  if (adminOrPerm) {
    const allowed = isClientAdmin || (Array.isArray(anyPermissions) && anyPermissions.length > 0 && canAny(anyPermissions));
    if (!allowed) {
      return deny();
    }
    return children;
  }

  // Verificar role se fornecido
  if (roles && roles.length > 0) {
    if (!hasRole(...roles)) {
      return deny();
    }
  }

  // Verificar múltiplas permissões (qualquer uma)
  if (Array.isArray(anyPermissions) && anyPermissions.length > 0) {
    if (!canAny(anyPermissions)) {
      return deny();
    }
  }

  // Verificar permissão específica
  if (resource && action) {
    if (!can(resource, action)) {
      return deny();
    }
  }

  return children;
};

/**
 * Componente para mostrar conteúdo apenas se tiver permissão
 * 
 * @example
 * <CanAccess resource="tickets" action="create">
 *   <button>Criar Ticket</button>
 * </CanAccess>
 */
export const CanAccess = ({ 
  children, 
  resource, 
  action, 
  roles,
  fallback = null 
}) => {
  const { can, hasRole } = usePermissions();

  // Verificar role se fornecido
  if (roles && roles.length > 0) {
    if (!hasRole(...roles)) {
      return fallback;
    }
  }

  // Verificar permissão se fornecido
  if (resource && action) {
    if (!can(resource, action)) {
      return fallback;
    }
  }

  return children;
};

export default ProtectedRoute;
