# Plano de Implementação — Onda A (Backend Core: Emails, Notificações, Tickets, Segurança, RBAC & Catálogo)

## 1. Objetivo
Corrigir todos os bugs críticos (P0) e de alto impacto (P1) no backend que degradam silenciosamente a experiência do utilizador no Portal da Organização e no Portal do Cliente, desbloqueando emails/notificações, aprovações, RBAC, edição/visibilidade de tickets, segurança e anexos/estado do Catálogo V2.

## 2. Ficheiros a Alterar / Criar
### Bloco A1 — Emails, Notificações & SLA
- `backend/src/modules/notifications/notificationService.js` — Trocar `'categoryId'` por `'catalogCategoryId'` (restaurando 100% dos cartões/reply-to nos emails); criar helper `resolveTicketRequester(ticket)` para tickets polimórficos sem `requesterId`; implementar `notifyTicketRejected` e corrigir `notifyTicketApproved`; mapear status legíveis em `notifyStatusChange`; adicionar badges `ticket_approved`/`ticket_rejected`/`ticket_closed`/`sla_breached`.
- `backend/src/services/emailLayoutBuilder.js` — Adicionar `aguardando_aprovacao` em `STATUS_META`; ler `ticket.catalogCategory?.name` e `ticket.catalogCategoryId`; suportar objeto `{ hours, minutes }` em `buildSlaHighlightHtml`.
- `backend/src/services/emailProcessor.js` — Formatar `{ hours, minutes }` de `updates.slaWarning.timeRemaining` (eliminando `"[object Object]"` nos emails de SLA).
- `backend/src/jobs/slaMonitor.js` — Pausar contagem de SLA em `aguardando_aprovacao`; corrigir `findSupervisor` para consultar `OrganizationUser` com `organizationId`; ler `metadata->'slaState'` em `getStatistics`.
- `backend/src/services/watcherNotificationService.js` — Incluir `ticketId` e `link` em `createOrgWatcherNotification`; resolver email do solicitante polimórfico (`requesterClientUser || requesterOrgUser || requester`); aceitar `authorName || author`; bloquear `'time_added_manually'` para watchers externos; mapear eventos de timer para ENUM válido `'ticket_updated'`.
- `backend/src/services/subscriptionNotificationService.js` — Usar `sendEmail` de `../config/email.js` (em vez de `emailService.sendEmail` inexistente) e `Notification` com `recipientId`/`recipientType`/`priority: 'normal'|'high'` e ENUM válido.
- `backend/src/modules/todos/todoControllerV2.js` e `backend/src/modules/projects/projectController.js` — Isolar notificações com `try/catch` e campos/ENUMs válidos (eliminando HTTP 500 ao adicionar colaborador).

### Bloco A2 — Integridade de Tickets, Anexos, Comentários, Tempo & Segurança
- `backend/src/middleware/validate.js` — Completar `schemas.updateTicket` com os 7 campos descartados silenciosamente (`catalogCategoryId`, `categoryId`, `type`, `directionId`, `sectionId`, `internalPriority`, `resolutionStatus`, `""`/`null`); aceitar `'telefone'` no `source`; permitir `phone: '' | null` em `updateProfile`; tornar `directionId` opcional em `updateDepartment`.
- `backend/src/services/globalSearchService.js` — Corrigir SQL Injection + HTTP 500 usando `plainto_tsquery('portuguese', :query)` parametrizado.
- `backend/src/modules/tickets/ticketController.js` — Corrigir chamadas `notifyTicketApproved`/`notifyTicketRejected`; corrigir `getMyTickets` (`Op.and` na busca); impedir bypass de `aguardando_aprovacao` enquanto `approvalStatus === 'pending'`; incluir `catalogItem`, `approvedByUser` e `rejectedByUser` em `getTickets`/`getTicketById`; corrigir `addComment` (todos `client-*`, `canViewTicketAsync`, `org-technician`/`technician`/`tecnico`); preencher `uploadedById`/`uploadedByType`/polimórfico em `uploadAttachments`; filtrar anexos de comentários internos para clientes e incluir `requesterClientUser` em `getAttachments`/`downloadAttachment`/`viewAttachment`; corrigir `'update'` -> `'updated'` em `updateTicketWatchers`; incluir `aguardando_aprovacao` e `parseEndOfDay` em `getStatistics`; normalizar `source` (`phone -> telefone`, `in_person -> portal`).
- `backend/src/modules/tickets/ticketHistoryHelper.js` — Serializar objetos com `JSON.stringify` (eliminando `"[object Object]"` no histórico).
- `backend/src/services/ticketVisibilityService.js` — Permitir `requesterOrgUserId === user.id` e `super-admin`/`provider-admin` em `canViewTicket`.
- `backend/src/services/clientTicketVisibilityService.js` — Comparar `clientUser.email` (lowercase) contra `ticket.clientWatchers`.
- `backend/src/modules/comments/commentController.js` — Usar `commentData.author*` (corrigindo corrupção de `author`) e validar `content` antes de `.trim()`.
- `backend/src/modules/tickets/ticketMergeController.js` — Remover `'cancelado'` inexistente do ENUM (HTTP 500), transferir `TimeEntry`, adicionar `rollback()` e corrigir agrupamento com `requesterId: null`.
- `backend/src/modules/timeTracking/timeTrackingController.js` — Remover auto-stop que mata timers pausados >50%; garantir idempotência em `autoConsumeOnTicketComplete`; permitir que clientes visualizem o timer ativo do técnico no ticket (sem filtrar `userId: req.user.id`).
- `backend/src/modules/hours/hoursController.js` — Isolar `/api/hours-banks*` por `clientId` quando chamado por utilizadores cliente.
- `backend/src/modules/clients/clientUserManagementController.js` — Permitir `'org-admin'` em `changePassword`.

### Bloco A3 — RBAC Unificado & Catálogo V2 Split-Brain + Anexos
- `backend/src/middleware/validateHierarchy.js` — Aceitar `tickets.assign` em `checkAssignmentPermission`.
- `backend/src/services/permissionService.js` e `backend/src/middleware/smartPermission.js` — Equivalência bidirecional `read <-> view`, `manage` em `create/update/delete/approve`, respeitar revogações `granted: false` e `expiresAt` em `getUserPermissions`.
- `backend/src/routes/index.js`, `backend/src/modules/catalog/catalogRoutes.js`, `backend/src/modules/reports/reportsRoutes.js` — Usar `requireSmartPermission('tickets', 'update')`, aceitar `catalog.approve`/`catalog.manage`/`tickets.update` em aprovações, `catalog.manage` no CRUD de catálogo e `reports.view` nas rotas de relatórios.
- `backend/src/services/catalogService.js`, `backend/src/modules/catalog/catalogControllerV2.js`, `backend/src/modules/catalog/catalogOrganizationController.js` — Preservar `.data` base64 até `saveAttachmentsFromBase64`; processar `req.files` + notificações em `catalogOrganizationController`; corrigir `requesterType = 'organization'` para org users; corrigir `createServiceRequest` (`requiresApproval`/`autoCreated`), `getServiceRequests` (`approvalStatus`/`formData`), `getServiceRequestById`, `approveServiceRequest` e `getCatalogStatistics`.

### Testes Unitários
- **Criar:** `backend/tests/unit/waveAUxCoreFixes.test.js`
- **Alterar:** `backend/package.json` (incluir no `test:unit:fast`)

## 3. Estratégia de Testes
- `npm --prefix backend run test:unit:fast` (Mocha + Chai)
- `npm run lint:backend` (ESLint)
- `npm run check` na raiz (ESLint + Vitest + Mocha + 4 builds dos portais) com exit code `0`.

## 4. Checklist Atómico
- [x] Aplicar Bloco A1 (emails, notificações, SLA, watchers, subscrição, todos/projetos).
- [x] Aplicar Bloco A2 (validação, SQLi search, tickets, visibilidade, comentários, merge, timers, isolamento hours-banks).
- [x] Aplicar Bloco A3 (RBAC unificado + Catálogo V2 split-brain + anexos).
- [x] Criar `backend/tests/unit/waveAUxCoreFixes.test.js` e registar no `backend/package.json`.
- [x] Executar `npm run check` até 100% verde (exit code `0`).
- [x] Commit na branch `fix/wave-a-backend-core-rbac-emails`, push, merge em `QaS` e push em `QaS`.
