# Plano de Implementação — Onda 2: Consertar Motores & Contratos do Backend (P0/P1)

## 1. Objetivo
Desbloquear as funcionalidades quebradas no backend identificadas na auditoria 360°:
1. Desbloquear 65+ rotas em 9 módulos corrigindo `authorize.js` (`allowedRoles.flat()` + normalização de roles equivalentes).
2. Eliminar colisões de modelos Sequelize duplicados (`AttachmentModel` legado sobrescrevendo `Attachment` polimórfico).
3. Corrigir queries legadas contra a tabela `User` e `requesterType: 'client_user'` / `requesterId` nos controllers e serviços core.
4. Reparar subsistemas inoperantes: `slaMonitor.js`, `reportsController.js`, `remoteAccessController.js`, `statusPageController.js`, `autoCloseInactiveTicketsJob.js` e `featureAccessService.js` (suporte a `trial`).

## 2. Ficheiros a Criar / Alterar
- **Autorização & Modelos**
  - `backend/src/middleware/authorize.js` — Achatar `allowedRoles.flat()` e suportar aliases de roles (`admin` ↔ `org-admin`, `technician`/`agent` ↔ `org-technician`/`agente`, `manager` ↔ `org-manager`, `super-admin`/`provider-admin`).
  - `backend/src/modules/models/index.js` — Remover `AttachmentModel` legado que sobrescrevia `Attachment` (UUID polimórfico).
- **Queries Legadas `User` / `requesterId` / `requesterType`**
  - `backend/src/modules/clients/clientUserManagementController.js` — Corrigir `requesterType: 'client_user'` → `'client'` e `requesterClientUserId: id`.
  - `backend/src/modules/timeTracking/timeTrackingController.js` — Corrigir `autoConsumeOnTicketComplete` para usar `ticket.clientId` em vez de `ticket.requesterId`.
  - `backend/src/modules/tickets/ticketHistoryHelper.js` — Procurar utilizadores em `OrganizationUser` e `ClientUser` além de `User` (eliminando `"Desconhecido"`).
  - `backend/src/modules/tickets/ticketMergeController.js` — Trocar `include: { model: User, as: 'assignee' }` para `OrganizationUser`.
  - `backend/src/modules/workflow/workflowEngine.js` — Trocar `include: { model: User, as: 'assignee' }` para `OrganizationUser`.
  - `backend/src/modules/templates/advancedTemplateController.js` — Trocar `include: { model: User, as: 'assignee' }` para `OrganizationUser`.
  - `backend/src/services/businessIntelligenceService.js` — Trocar `include: { model: User, as: 'assignee' }` para `OrganizationUser`.
  - `backend/src/modules/organizations/providerController.js` — Contar `OrganizationUser` (e `User` para provider) em `getTenants` e `getGlobalStats`.
- **Subsistemas Core**
  - `backend/src/jobs/slaMonitor.js` — Ler `responseTimeMinutes`/`resolutionTimeMinutes` (convertidos para horas com fallback), usar sala `org_${organizationId}` em vez de `org-`, remover escrita de campos inexistentes no `Ticket` e corrigir destinatários de alerta.
  - `backend/src/jobs/autoCloseInactiveTicketsJob.js` — Passar `{ silent: true }` ao atualizar `metadata.inactivityReminderSentAt` para não reiniciar `updatedAt`.
  - `backend/src/services/featureAccessService.js` — Aceitar `status: { [Op.in]: ['active', 'trial'] }` em todas as verificações de plano/limites.
  - `backend/src/modules/remoteAccess/remoteAccessController.js` — Usar `getIO()` de `socket/index.js` em vez de `req.app.get('io')` e suportar roles `client-*` em vez de `'cliente-org'`.
  - `backend/src/modules/statusPage/statusPageController.js` — Guardar `previousStatus` antes de mutar `service.status` e evitar incidentes duplicados quando o serviço já está `down`.
  - `backend/src/modules/reports/reportsController.js` — Corrigir consultas de `time_entries` vs `time_tracking`, evitar crash em `getHoursByClient` (`raw: true`) e corrigir mapeamento de parâmetros.
- **Testes Automatizados**
  - `backend/tests/unit/backendWave2.test.js` — Testes unitários para `authorize.js` (array + varargs + aliases), `slaMonitor` cálculo de minutos→horas, `statusPage` transição de estado, `featureAccessService` statuses ativos (`active`/`trial`) e verificação de ausência de `requesterType: 'client_user'` e `org-` room.
  - `backend/package.json` — Registar `tests/unit/backendWave2.test.js` em `test:unit:fast`.

## 3. Estratégia de Testes
- Executar `npm run check` (ESLint backend + Vitest + Mocha unitários rápidos + Build dos 4 portais).

## 4. Checklist Atômico de Implementação
- [x] Corrigir `backend/src/middleware/authorize.js` (`flat()` + role aliases)
- [x] Remover colisão de `AttachmentModel` em `backend/src/modules/models/index.js`
- [x] Corrigir queries legadas (`clientUserManagementController`, `timeTrackingController`, `ticketHistoryHelper`, `ticketMergeController`, `workflowEngine`, `advancedTemplateController`, `businessIntelligenceService`, `providerController`)
- [x] Consertar `slaMonitor.js`, `autoCloseInactiveTicketsJob.js`, `featureAccessService.js`
- [x] Consertar `remoteAccessController.js`, `statusPageController.js`, `reportsController.js`
- [x] Criar `backend/tests/unit/backendWave2.test.js` e registar em `backend/package.json`
- [x] Executar `npm run check` com código de saída `0`
- [x] Versionar em `feature/backend-wave2-core-fixes`, fazer merge em `QaS` e push
