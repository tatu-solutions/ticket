# Plano de Implementação — Onda S (Jornada Completa do Portal Cliente: Catálogo Sem Becos Sem Saída, Equipa, Aprovações Cliente & Detalhe Enterprise)

## 1. Objetivo
Modernizar ponta a ponta a jornada do cliente no **Portal Cliente (`portalClientEmpresa`)** e nos seus contratos de backend, eliminando becos sem saída no catálogo, corrigindo a visibilidade de equipa/empresa e watchers, ativando aprovações do lado do cliente (Admin Cliente + utilizadores com permissão explícita de Aprovador), eliminando o erro `413 Payload Too Large` em anexos do catálogo e entregando um detalhe de ticket enterprise em tempo real (Stepper, SLA, `customFields` seguro, Socket.IO e anexos inline).

## 2. Ficheiros a Criar / Alterar

### Backend (`backend/src`)
1. `backend/src/modules/models/index.js` — Garantir associação `CatalogItem.belongsTo(SLA, { foreignKey: 'slaId', as: 'sla' })` (se ainda não declarada).
2. `backend/src/services/catalogAccessService.js` — Incluir `SLA` (`as: 'sla'`) em `filterCatalog` para exibir metas de SLA nos cartões do Portal Cliente.
3. `backend/src/services/clientTicketVisibilityService.js` — Permitir visibilidade de tickets com `requiresApproval` da mesma empresa cliente (`clientId`) para utilizadores cliente com permissão explícita `canApprove` (`settings.canApprove` / `permissions.canApproveRequests`), mantendo estrita segregação multi-tenant e por `clientId`; adicionar `buildScopedVisibilityFilter(clientUser, scope)` (`mine`, `team`, `watching`, `approvals`, `all`).
4. `backend/src/modules/tickets/ticketController.js` — Evoluir `getMyTickets` para usar `clientTicketVisibilityService.buildScopedVisibilityFilter`, suportar `scope`, suportar `status` com múltiplos valores separados por vírgula (ex.: `novo,em_progresso,aguardando_cliente` e `resolvido,fechado`) e devolver `scopeCounts` (`mine`, `team`, `watching`, `pendingApprovals`); emitir `emitTicketUpdate` via Socket.IO em `approveTicket`/`rejectTicket`; suportar `clientWatchers` na criação de pedido genérico em `createTicket`.
5. `backend/tests/unit/waveSClientPortalLifecycle.test.js` + `backend/package.json` — Testes Mocha unitários da Onda S.

### Portal Cliente (`portalClientEmpresa/src`)
6. **[NOVO]** `portalClientEmpresa/src/utils/ticketDisplay.js` — Fonte única para `TICKET_STATUS_CONFIG` (`Aguardando Você`), `getEffectiveStatusKey`, `extractTicketCustomFields`, `formatCustomFieldValue`, `computeClientSlaSnapshot`, `formatSlaDuration`, `canClientUserApprove`, `getCategoryGradientStyle`.
7. `portalClientEmpresa/src/services/api.js` — Suportar `commentId` em `ticketService.uploadAttachments`, adicionar `ticketService.approve` e `ticketService.reject`.
8. `portalClientEmpresa/src/hooks/usePermissions.js` — Expor `isClientApprover` (`client-admin` ou `settings.canApprove` / `canApprove` / `permissions.canApproveRequests`).
9. `portalClientEmpresa/src/App.jsx` — Redirecionar `/my-requests/:id` → `/tickets/:id` (mantendo `RequestDetail.jsx` no disco), `/tickets` → `/my-requests`, `/approvals` → `/my-requests?scope=approvals`.
10. `portalClientEmpresa/src/components/Header.jsx` — Corrigir breadcrumb de `tickets` para apontar para `/my-requests` com rótulo `Solicitações`.
11. `portalClientEmpresa/src/components/Sidebar.jsx` — Manter `Minhas Solicitações` ativo em `/tickets/:id` e exibir atalho `Aprovações` para `isClientApprover`.
12. `portalClientEmpresa/src/pages/Dashboard.jsx` — Usar `ticketDisplay.js`, corrigir links de drill-down (`Em Atendimento` e `Resolvidos` com filtros compostos exatos) e exibir alerta rápido de aprovações pendentes para `isClientApprover`.
13. `portalClientEmpresa/src/pages/MyRequests.jsx` — Abas de escopo (`Meus Pedidos`, `Equipa / Empresa`, `A Observar`, `Aprovações Pendentes` com contadores reais `scopeCounts`), suporte a filtros de status compostos, ações rápidas Aprovar/Rejeitar para aprovadores e correção da paginação duplicada em mobile.
14. `portalClientEmpresa/src/pages/ServiceCatalogHierarchical.jsx` — Cores hex reais nas categorias, secção **Serviços Populares** (`/catalog/portal/popular`), exibição de SLA nos cartões/modal, moeda dinâmica sem `<Euro />` fixo, **upload multipart de anexos via `/tickets/:id/upload` (fim do erro 413 >7MB Base64)**, drag-and-drop real, bloco recolhível de opções adicionais e botão discreto **"Não encontrou o que procura? Abrir Pedido Genérico"** (no estado vazio e no rodapé, respeitando `tickets.create`) com modal completo de Pedido Genérico.
15. `portalClientEmpresa/src/pages/TicketDetail.jsx` — Stepper visual de progresso, barra de aprovação/rejeição para `isClientApprover` + exibição polimórfica do aprovador, Cartão de SLA/Prazos com suporte a pausas, renderizador seguro de `customFields` (sem crashes), atualização em tempo real via Socket.IO (`joinTicket`/`leaveTicket`/`ticket_updated`/`new_comment`), anexos inline nos comentários (`commentId`), eliminação de mensagens redundantes/falsas e passagem de `ticketStatus` ao `TimeTrackerReadOnly`.
16. `portalClientEmpresa/src/components/TimeTrackerReadOnly.jsx` — Interromper polling de 30s em tickets fechados/resolvidos e ajustar mensagem de estado vazio.
17. `portalClientEmpresa/src/components/organization/UsersTab.jsx` — Permitir ao `client-admin` atribuir/remover a permissão de **Aprovador (`canApprove`)** a utilizadores da sua empresa e exibir badge **Aprovador** na tabela e cartões mobile.
18. **[NOVO]** `portalOrganizaçãoTenant/tests/waveSClientPortalLifecycle.test.js` — Suite Vitest validando helpers e contratos da Onda S.

## 3. Estratégia de Testes
- **Backend (Mocha)**: `waveSClientPortalLifecycle.test.js` testando `clientTicketVisibilityService` (isolamento B2B, `canApprove` na mesma empresa vs outra empresa, escopos `mine`/`team`/`watching`/`approvals`) e contratos de `ticketController`, `catalogAccessService`, `models/index.js`.
- **Frontend (Vitest)**: `waveSClientPortalLifecycle.test.js` testando funções puras de `portalClientEmpresa/src/utils/ticketDisplay.js` (SLA com pausas, `extractTicketCustomFields` com arrays/booleans/objetos/primitivos, `canClientUserApprove` com segregação de empresa, `getCategoryGradientStyle` hex) + contratos estruturais de todas as páginas/componentes da Onda S + zero diálogos nativos.
- **Validação Global**: `npm run check` + `npm --prefix portalOrganizaçãoTenant test -- tests/buildChunksIntegrity.test.js` (exit `0`, 4/4 builds OK).

## 4. Checklist Atómico
- [ ] Backend: associação `CatalogItem -> SLA`, `filterCatalog` com SLA, `clientTicketVisibilityService` com `canApprove` + `buildScopedVisibilityFilter`, `getMyTickets` multi-status + `scope` + `scopeCounts`, Socket.IO em `approveTicket`/`rejectTicket`, `clientWatchers` em `createTicket`.
- [ ] Portal Cliente base: `utils/ticketDisplay.js`, `api.js`, `usePermissions.js`, `App.jsx`, `Header.jsx`, `Sidebar.jsx`.
- [ ] Portal Cliente listas/dashboard: `Dashboard.jsx`, `MyRequests.jsx`, `UsersTab.jsx`.
- [ ] Portal Cliente catálogo: `ServiceCatalogHierarchical.jsx` (hex colors, Populares, SLA, multipart upload, drag-and-drop, opções recolhíveis, Pedido Genérico).
- [ ] Portal Cliente detalhe: `TicketDetail.jsx` (Stepper, Aprovação cliente, SLA card, customFields seguro, Socket.IO, anexos inline por comentário) e `TimeTrackerReadOnly.jsx`.
- [ ] Testes Mocha + Vitest, `npm run check` + `buildChunksIntegrity.test.js` 100% verdes.
- [ ] DevOps: branch `feat/wave-s-client-portal-lifecycle`, commit, push, merge `QaS`, push `QaS`, retorno à branch da tarefa.
