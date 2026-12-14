# Plano de Implementação — Onda B (Portal da Organização P0: Aprovações no Ticket, Crashes, Perfil, Pagamentos, Catálogo & Relatórios)

## 1. Objetivo
Corrigir todos os problemas P0 críticos do Portal da Organização identificados na auditoria consolidada, incluindo o fluxo direto de aprovação/rejeição dentro da página de detalhes do ticket, os 2 crashes de ecrã branco, sessão/perfil, pagamentos, encaminhamento no catálogo, `Ctrl+K` e contratos quebrados de relatórios/analytics.

## 2. Ficheiros a Alterar / Criar
### Bloco B1 — Aprovação no TicketDetail + Crashes + RBAC/RemoteAccess
- `portalOrganizaçãoTenant/src/pages/TicketDetail.jsx` — Adicionar banner destacado com ações **Aprovar** (comentário opcional) e **Rejeitar** (motivo obrigatório) diretamente no detalhe do ticket quando `status === 'aguardando_aprovacao'`, além do histórico visual de decisão (`Aprovado por` / `Rejeitado por`); corrigir permissões RBAC (`tickets.assign`, `tickets.update`, `catalog.approve`/`catalog.manage`); corrigir typo `'admin-org'` -> `'org-admin'` (+ `agent`, `org-manager`, `supervisor`, `technician`, `org-technician`); desacoplar `RemoteAccessButton` de `canAssignTicket`; sanitizar HTML de `ticket.description` contra XSS.
- `portalOrganizaçãoTenant/src/components/StatusManager.jsx` — Adicionar `'aguardando_aprovacao'`, sincronizar `selectedStatus` com `useEffect([currentStatus])`, bloquear alteração manual quando pendente de aprovação orientando para o banner acima, e substituir classes Tailwind dinâmicas purgadas por mapa estático.
- `portalOrganizaçãoTenant/src/components/RemoteAccessButton.jsx` — Exibir botão para todos os clientes B2B (`requesterType === 'client'`, roles `client-*` e `cliente-org`).
- `portalOrganizaçãoTenant/src/pages/CatalogApprovals.jsx` — Corrigir crash `setApprovalComment('')` -> `setApprovalComments('')` na linha 431.
- `portalOrganizaçãoTenant/src/pages/Categories.jsx` — Importar ícone `Tag` de `lucide-react` (corrigindo `ReferenceError: Tag is not defined`).
- `portalOrganizaçãoTenant/src/hooks/usePermissions.js` — Adicionar alias `reports.read` -> `reports.view`, `catalog.approve` -> `catalog.approve`/`catalog.manage`, `tickets.assign` -> `tickets.assign`/`tickets.assign_all` e equivalências `read <-> view`.

### Bloco B2 — Perfil/Sessão, Pagamentos, Catálogo & Command Palette
- `backend/src/modules/auth/authController.js` — Retornar HTTP `400` para senha atual incorreta (evitando logout forçado pelo interceptor `401`); persistir `avatar` e `settings` também em `OrganizationUser` e `ClientUser` (não só `provider`).
- `portalOrganizaçãoTenant/src/services/api.js` — Não forçar logout em `401` vindos de `/users/password` ou `/auth/change-password`.
- `portalOrganizaçãoTenant/src/pages/Profile.jsx` — Enviar `{ settings: preferences }` ao atualizar preferências, aplicar tema no `useThemeStore`, e mostrar erro real (`error.response?.data?.error || error.response?.data?.message`).
- `backend/src/modules/payments/paymentController.js` — Aceitar e encaminhar `newPlanId` nos metadados de criação de pagamento e devolver tanto `referenceCode` quanto `reference` (alias retrocompatível).
- `portalOrganizaçãoTenant/src/components/subscription/UpgradeModal.jsx` e `RenewModal.jsx` — Ler `transaction.referenceCode || transaction.reference`; enviar `newPlanId: selectedPlan.id` no upgrade; usar nome/email do utilizador autenticado em vez de hardcoded `'Cliente'`/`'cliente@example.com'`; remover IBAN fictício `AO06.0000...`.
- `portalOrganizaçãoTenant/src/pages/ServiceCatalog.jsx` — Preservar `defaultDirectionId`, `defaultDepartmentId` e `defaultSectionId` em `handleCreateItem` e `handleEditItem` (evitando apagar o encaminhamento ao editar!).
- `portalOrganizaçãoTenant/src/pages/CatalogCategories.jsx` — Alinhar tabela (adicionar `<th>Descrição</th>` e `colSpan="7"`), remover `maxLength={2}` no emoji e filtrar Departamento/Secção em cascata.
- `portalOrganizaçãoTenant/src/components/CommandPalette.jsx` — Corrigir `/service-catalog` -> `/catalog` e filtrar comandos com `usePermissions()`.

### Bloco B3 — Relatórios & Analytics
- `portalOrganizaçãoTenant/src/pages/Reports.jsx` — Mapear chaves camelCase (`emProgresso`, `aguardandoCliente`, `aguardandoAprovacao`) e ler `bank.totalHours`/`bank.usedHours` sem `.dataValues`.
- `portalOrganizaçãoTenant/src/services/reportsService.js` e `portalOrganizaçãoTenant/src/pages/TimeReports.jsx` — Aceitar chaves `by-ticket`, `by-user`, `by-client`, `daily` e `summary` no CSV e PDF; renderizar tabela dedicada para `client-summary` (estruturas aninhadas `tickets.*` e `timeTracking.*`).
- `backend/src/modules/reports/reportsController.js` — Corrigir `getTicketDetailedReport` para suportar `:userId` (além de `:ticketId`) e corrigir cálculo de `totalUsers` + `endDate` inclusivo.
- `portalOrganizaçãoTenant/src/pages/CatalogAnalytics.jsx` — Usar `stats.summary?.totalRequests` com guarda contra divisão por zero (`NaN%`).
- `portalOrganizaçãoTenant/src/pages/ProjectReports.jsx` — Ler `project.startDate || project.start_date` e `project.endDate || project.end_date`; corrigir destaque do cartão selecionado (`selectedReportType === reportType.id`).

### Testes
- **Criar:** `portalOrganizaçãoTenant/tests/waveBOrgPortalFixes.test.js` (Vitest)
- **Executar:** `npm run check` (ESLint + Vitest + Mocha + 4 builds) com exit code `0`.

## 3. Checklist Atómico
- [x] Aplicar Bloco B1 (`TicketDetail`, `StatusManager`, `RemoteAccessButton`, `CatalogApprovals`, `Categories`, `usePermissions`).
- [x] Aplicar Bloco B2 (`authController`, `api.js`, `Profile`, `paymentController`, `UpgradeModal`, `RenewModal`, `ServiceCatalog`, `CatalogCategories`, `CommandPalette`).
- [x] Aplicar Bloco B3 (`Reports`, `TimeReports`, `reportsService`, `reportsController`, `CatalogAnalytics`, `ProjectReports`).
- [x] Criar testes Vitest `waveBOrgPortalFixes.test.js` e executar `npm run check` até 100% verde.
- [x] Commit na branch `fix/wave-b-org-portal-p0`, push, merge em `QaS` e push em `QaS`.
