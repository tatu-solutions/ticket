# Plano de Implementação — Onda 1: Blindagem de Segurança & Isolamento Multi-Tenant (P0)

## 1. Objetivo
Corrigir todas as vulnerabilidades críticas (P0) identificadas na auditoria 360° do T-Desk, garantindo isolamento multi-tenant rigoroso, integridade de JWT, validação de webhooks e renovação de subscrições, proteção RBAC, bloqueio de escalada de privilégios em clientes/projetos/tickets/WebSockets, proteção de uploads/downloads e sanitização não-bloqueante do Audit Log.

## 2. Ficheiros a Criar / Alterar
- **Configuração & Infraestrutura**
  - `backend/ecosystem.config.cjs` — Remover `JWT_SECRET` hardcoded e `env_file` não suportado pelo PM2.
  - `backend/src/app.js` — Restringir `/uploads` estático apenas a `/uploads/logos`.
  - `backend/src/config/multer.js` — Validar allowlist rigorosa de extensões + MIME types e gerar nomes UUID seguros.
  - `backend/src/middleware/audit.js` — Tornar `AuditLog.create` não-bloqueante quando MongoDB está offline e redatar campos sensíveis (`password`, `smtpPassword`, `imapPassword`, `apiKey`, `token`, `secret`, etc.).
- **Autenticação, Contextos & Senhas**
  - `backend/src/utils/passwordSync.js` — Exigir `organizationId` (nunca sincronizar senhas cross-tenant sem escopo organizacional).
  - `backend/src/modules/auth/authController.js` — Impedir que utilizadores não-provider listem/troquem para contextos `provider` ou de outra `organizationId`; restringir `getContextAudit` por organização/utilizador; passar `{ organizationId }` ao `syncPasswordAcrossContexts`.
  - `backend/src/modules/users/userController.js` — Passar `{ organizationId }` ao `syncPasswordAcrossContexts`.
  - `backend/src/modules/clients/clientUserManagementController.js` — Passar `{ organizationId }` ao `syncPasswordAcrossContexts`, bloquear auto-promoção de `role`/`permissions`/`isActive` por `client-user`/`client-viewer` e impor isolamento por `clientId`.
- **Pagamentos & Subscrições**
  - `backend/src/modules/payments/webhookController.js` — Tornar `x-webhook-signature` obrigatória com `crypto.timingSafeEqual` e garantir idempotência + validação de montante em `handlePaymentCompleted`.
  - `backend/src/modules/subscriptions/subscriptionController.js` — Impedir renovação gratuita sem pagamento verificado em `renewSubscription` (apenas `super-admin`/`provider-admin` pode ativar manualmente; `org-admin` requer `paymentReference` de transação `completed`).
- **RBAC, Clientes, Projetos, Tickets, Downloads & WebSockets**
  - `backend/src/modules/rbac/rbacController.js` — Impedir `org-admin` de alterar papéis globais (`isSystem: true`); validar pertença à `organizationId` em `getUserPermissions`, `grantUserPermission` e `revokeUserPermission`.
  - `backend/src/routes/clientUserRoutes.js` — Adicionar `validateContext, injectContext`.
  - `backend/src/middleware/projectPermission.js` — Remover `client-admin` de `adminRoles` e bloquear utilizadores do tipo `client`.
  - `backend/src/modules/projects/projectRoutes.js` — Bloquear acesso de utilizadores `client` a rotas de projetos internos.
  - `backend/src/modules/tickets/ticketController.js` — Filtrar notas internas (`isInternal: false`) para clientes em `getTicketById`, corrigir `isOrgUser` em anexos (download/view/upload/delete), impedir spoofing de `clientId` em `createTicket`, validar `organizationId` em `removeRelationship` e cobrir `client-manager`/`client-viewer`.
  - `backend/src/modules/comments/commentController.js` — Filtrar `isInternal: false` e validar visibilidade/tenant do ticket em `getTicketComments`.
  - `backend/src/routes/index.js` — Proteger rotas internas (`/subscription/renew`, `/tickets/:ticketId/transfer`, `/internal-priority`, `/resolution-status`, `/relationships`, `/organization/todos/available-users`, `/auth/users`, `/templates`) contra acesso por `client-*`.
  - `backend/src/socket/index.js` — Validar acesso ao ticket (tenant + client) antes de `socket.join('ticket_' + ticketId)` e guardar `clientId`/`userType` no socket.
  - `backend/src/modules/downloads/downloadController.js` — Prevenir Path Traversal em `deleteFile` com `path.basename` + validação de diretório base.
- **Testes Automatizados**
  - `backend/tests/unit/securityWave1.test.js` — Testes unitários cobrindo ausência de `JWT_SECRET` hardcoded no `ecosystem.config.cjs`, verificação obrigatória de assinatura HMAC de webhooks, redação de segredos no middleware de auditoria, bloqueio de extensões XSS no Multer e prevenção de path traversal em downloads.
  - `backend/package.json` — Registar `tests/unit/securityWave1.test.js` em `test:unit:fast`.

## 3. Estratégia de Testes
- Executar `npm run check` (ESLint backend + Vitest Portal Organização + Mocha unitários rápidos + Build dos 4 portais).
- Confirmar 0 erros de lint, 100% dos testes unitários aprovados (incluindo `securityWave1.test.js`) e 4/4 builds OK.

## 4. Checklist Atômico de Implementação
- [x] Remover `JWT_SECRET` hardcoded e `env_file` de `backend/ecosystem.config.cjs`
- [x] Isolar `passwordSync.js` por `organizationId` e atualizar todos os callers
- [x] Blindar `switchContext`, `listUserContexts` e `getContextAudit` em `authController.js`
- [x] Blindar `webhookController.js` (HMAC obrigatório + `timingSafeEqual` + idempotência) e `subscriptionController.js` (`renewSubscription`)
- [x] Blindar `rbacController.js` (papéis `isSystem` e escopo multi-tenant de utilizadores)
- [x] Blindar `clientUserRoutes.js` e `clientUserManagementController.js` (anti auto-promoção + `clientId`)
- [x] Blindar `projectPermission.js` e `projectRoutes.js` (remover `client-admin` e bloquear clientes)
- [x] Blindar `ticketController.js`, `commentController.js`, `routes/index.js` e `socket/index.js`
- [x] Blindar `app.js` (`/uploads/logos`), `multer.js` (extensão+MIME+UUID), `downloadController.js` (path traversal) e `audit.js` (non-blocking + redaction)
- [x] Criar `backend/tests/unit/securityWave1.test.js` e registar em `backend/package.json`
- [x] Executar `npm run check` com código de saída `0`
- [x] Versionar em `feature/security-wave1-p0-hardening`, fazer merge em `QaS` e push
