/**
 * Helper centralizado para regras de aprovação de solicitações/tickets.
 *
 * Regras acordadas (com segregação estrita de tenant e cliente B2B):
 * 1. Portal Organização:
 *    - Utilizadores com role de admin da organização/provider (org-admin, admin, super-admin, provider-admin)
 *      podem aprovar solicitações da sua organização.
 *    - Qualquer utilizador da organização a quem seja atribuída a permissão de aprovador
 *      (`catalog.approve`, `tickets.approve`, `catalog.manage`, `*`, ou `settings.canApprove === true`)
 *      ou designado como `catalogItem.defaultApproverId` pode aprovar.
 *    - Gestores de estrutura (`org-manager`, `gerente`, `supervisor`) com acesso estrutural ao ticket também podem aprovar.
 * 2. Portal Cliente:
 *    - Utilizadores com role `client-admin` podem aprovar solicitações da sua própria empresa cliente
 *      (`user.clientId === ticket.clientId` e mesmo `organizationId`).
 *    - Qualquer utilizador cliente a quem seja atribuída a permissão de aprovador
 *      (`catalog.approve`, `tickets.approve` em `user.permissions` ou `settings.canApprove === true`)
 *      pode aprovar solicitações da sua própria empresa cliente.
 */

const ORG_ADMIN_ROLES = ['org-admin', 'admin', 'super-admin', 'provider-admin'];
const ORG_MANAGER_ROLES = ['org-manager', 'gerente', 'supervisor'];
const CLIENT_ROLES = ['client-admin', 'client-manager', 'client-user', 'client-viewer'];

export const isClientActor = (user) => {
  if (!user) return false;
  return user.userType === 'client' || CLIENT_ROLES.includes(user.role) || String(user.role || '').startsWith('client-');
};

export const hasExplicitApproverPermission = (user) => {
  if (!user) return false;
  if (user.settings?.canApprove === true) return true;
  if (user.permissions && !Array.isArray(user.permissions) && user.permissions.canApproveRequests === true) {
    return true;
  }

  const permissions = Array.isArray(user.permissions) ? user.permissions : [];
  return permissions.some((perm) => {
    if (typeof perm === 'string') {
      return [
        '*',
        'catalog.*',
        'catalog.approve',
        'catalog.manage',
        'tickets.approve',
      ].includes(perm);
    }
    if (perm && typeof perm === 'object') {
      const resource = perm.resource;
      const action = perm.action;
      if (resource === '*' && (action === '*' || action === 'manage')) return true;
      if (resource === 'catalog' && ['approve', 'manage', '*'].includes(action)) return true;
      if (resource === 'tickets' && ['approve', '*'].includes(action)) return true;
    }
    return false;
  });
};

/**
 * Verifica se o utilizador autenticado pode aprovar/rejeitar um ticket.
 * @returns {{ allowed: boolean, actorType?: 'organization'|'client', reason?: string }}
 */
export const canUserApproveTicket = (user, ticket, { catalogItem = null, canViewStructural = null } = {}) => {
  if (!user || !ticket) {
    return { allowed: false, reason: 'missing_context' };
  }

  // 1. Segregação multi-tenant obrigatória (exceto super-admin global)
  if (
    user.role !== 'super-admin' &&
    ticket.organizationId &&
    user.organizationId !== ticket.organizationId
  ) {
    return { allowed: false, reason: 'cross_tenant' };
  }

  // 2. Utilizador do Portal Cliente
  if (isClientActor(user)) {
    // Segregação por empresa cliente B2B obrigatória
    if (!user.clientId || !ticket.clientId || user.clientId !== ticket.clientId) {
      return { allowed: false, reason: 'cross_client' };
    }

    // client-admin pode aprovar pedidos da sua empresa; outros utilizadores cliente precisam de permissão de aprovador
    if (user.role === 'client-admin' || hasExplicitApproverPermission(user)) {
      return { allowed: true, actorType: 'client' };
    }

    return { allowed: false, reason: 'client_not_approver' };
  }

  // 3. Utilizador do Portal Organização / Provider
  if (ORG_ADMIN_ROLES.includes(user.role)) {
    return { allowed: true, actorType: 'organization' };
  }

  if (hasExplicitApproverPermission(user)) {
    return { allowed: true, actorType: 'organization' };
  }

  const effectiveItem = catalogItem || ticket.catalogItem || null;
  if (effectiveItem?.defaultApproverId && effectiveItem.defaultApproverId === user.id) {
    return { allowed: true, actorType: 'organization' };
  }

  if (ORG_MANAGER_ROLES.includes(user.role)) {
    const structuralOk = typeof canViewStructural === 'function' ? canViewStructural(user, ticket) : true;
    if (structuralOk) {
      return { allowed: true, actorType: 'organization' };
    }
    return { allowed: false, reason: 'out_of_structure' };
  }

  return { allowed: false, reason: 'org_not_approver' };
};

/**
 * Constrói metadados polimórficos da decisão de aprovação/rejeição (compatível com OrgUser e ClientUser).
 */
export const buildApprovalDecisionMetadata = (currentMetadata, user, actorType, decision, text = null, now = new Date()) => {
  const prevMeta = currentMetadata && typeof currentMetadata === 'object' ? currentMetadata : {};
  return {
    ...prevMeta,
    approvalDecision: {
      decision, // 'approved' | 'rejected'
      actorType, // 'organization' | 'client'
      actorId: user.id,
      actorName: user.name || user.email || 'Aprovador',
      actorEmail: user.email || null,
      comments: text || null,
      decidedAt: now.toISOString(),
    },
  };
};
