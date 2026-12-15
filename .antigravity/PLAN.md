# PLAN — Onda D: Portal do Cliente — Desbloqueio de Fluxos Críticos (P0)

## 1. Objetivo
Executar integralmente a **Onda D** do roadmap aprovado (`ux_and_bugs_master_roadmap.md`) para desbloquear todos os fluxos críticos P0 do **Portal do Cliente (`portalClientEmpresa`)** e os seus contratos no **Backend**:
1. **Self-Service de Tickets do Cliente:** Endpoints seguros no backend (`POST /tickets/:id/client-action` para confirmar resolução ou reabrir, e `POST /tickets/:id/cancel` para cancelar pedidos `aguardando_aprovacao`/`novo`), ligando `TicketResolutionPanel` (com sincronização via `useEffect`) e adicionando o botão **"Cancelar Solicitação"** em `TicketDetail`.
2. **Acompanhamento de Aprovações, Rejeições e Dashboard Real:** Alinhar `catalogControllerV2.js` (`getServiceRequests` / `getServiceRequestById`) com cancelamentos e estados reais de ticket; atualizar `Dashboard.jsx`, `TicketDetail.jsx` (badges `aguardando_aprovacao`/`cancelado`/`rejeitado` + banner de aprovação/rejeição/cancelamento com motivo e comentários do aprovador) e `RequestDetail.jsx` (corrigir crash `.toFixed(2)` e status/número de ticket).
3. **Catálogo de Serviços Dinâmico & Crash Fixes (`ServiceCatalogHierarchical.jsx`):** Suportar todos os 18 tipos de campos customizados definidos em `CustomFieldsEditor`, ligar botão de envio ao `<form>` com validação real de campos obrigatórios, corrigir `Number(item.estimatedCost).toFixed(2)`, resetar completamente o modal ao fechar/abrir, preservar `itemCount` nas subcategorias, adicionar `relative` aos cards e implementar barra de pesquisa com busca server-side segura via `/catalog/items?search=...`.
4. **RBAC Cliente & Rotas Legadas com Crash:** Unificar `read <-> view` e `manage`/`*` em `usePermissions.js`, corrigir `isClientAdmin` para incluir `hasRole('client-admin')`, expor alias `hasPermission`, alinhar `Sidebar.jsx` e `Organization.jsx` (suportando `?tab=`) e redirecionar as rotas legadas `/users`, `/directions`, `/departments` e `/sections` em `App.jsx` para `/organization?tab=...`.

## 2. Arquivos a Alterar / Criar

### Bloco D1 — Backend: Self-Service do Cliente & Contratos de Aprovação/Cancelamento
- `backend/src/modules/tickets/ticketController.js` — Implementar `clientTicketAction` (`POST /tickets/:id/client-action`: `confirm_resolution` e `reopen` com isolamento multi-tenant, verificação `clientTicketVisibilityService`, histórico, comentário opcional de reabertura e notificação à equipa) e `cancelTicket` (`POST /tickets/:id/cancel`: apenas para `aguardando_aprovacao`/`novo`, apenas para solicitante ou `client-admin` da mesma empresa, persiste `status: 'fechado'`, `resolutionStatus: 'nao_resolvido'`, `approvalStatus: 'cancelled'` quando aplicável, `metadata.cancelledByClient` e motivo).
- `backend/src/routes/index.js` — Registar `POST /tickets/:id/client-action` e `POST /tickets/:id/cancel` com `authenticate`, `validateContext`, `injectContext` e `auditLog`.
- `backend/src/modules/catalog/catalogControllerV2.js` — Em `getServiceRequests` e `getServiceRequestById`: refletir corretamente `cancelled` (via `metadata.cancelledByClient` / `approvalStatus === 'cancelled'`), `completed` (`resolvido`/`fechado`) e `in_progress` (`em_progresso`/`aguardando_cliente`), além de devolver `metadata` de cancelamento.

### Bloco D2 — Portal do Cliente: TicketResolutionPanel, TicketDetail, Dashboard & RequestDetail
- `portalClientEmpresa/src/services/api.js` — Adicionar métodos `clientAction(id, data)` e `cancel(id, data)` em `ticketService`.
- `portalClientEmpresa/src/components/TicketResolutionPanel.jsx` — Trocar `PUT /tickets/:id` (403) por `POST /tickets/:id/client-action` (`confirm_resolution` / `reopen`), sincronizar `rating`/`comment`/`hoverRating` via `useEffect` por `ticket?.id`, ocultar painel para tickets rejeitados ou cancelados.
- `portalClientEmpresa/src/pages/TicketDetail.jsx` — Adicionar badges `aguardando_aprovacao`, `cancelado` e `rejeitado`; exibir banner detalhado de estado de aprovação/rejeição (com comentários do aprovador / motivo da rejeição) e cancelamento; adicionar botão **"Cancelar Solicitação"** para tickets `aguardando_aprovacao`/`novo` com modal SweetAlert2 de confirmação e motivo opcional.
- `portalClientEmpresa/src/pages/Dashboard.jsx` — Alinhar contadores (`pendentes`, `aprovadas`, `rejeitadas`, `canceladas`) com `status` / `approvalStatus` reais devolvidos pelo backend e melhorar rótulos de status.
- `portalClientEmpresa/src/pages/RequestDetail.jsx` — Corrigir crash `Number(estimatedCost).toFixed(2)`, exibir `ticketNumber` em vez de UUID bruto, traduzir `ticket.status` e mostrar banner/motivo de cancelamento quando `cancelled`.

### Bloco D3 — Portal do Cliente: Catálogo Dinâmico (`ServiceCatalogHierarchical.jsx`)
- `portalClientEmpresa/src/pages/ServiceCatalogHierarchical.jsx`:
  - Renderizar todos os **18 tipos de campos customizados**: `text`, `textarea`, `number`, `email`, `phone`, `url`, `date`, `time`, `datetime`, `dropdown`/`select`, `radio`, `checkbox`, `multiselect`, `file`, `currency`, `rating`, `slider`, `color` (+ fallback `text`).
  - Ligar botão de submissão ao `<form id="service-request-form">` via `form="service-request-form"` + validação completa de todos os campos `required` com mensagens claras em `formErrors`.
  - Corrigir crash `Number(item.estimatedCost).toFixed(2)` (nos cards e no modal) e formatar `estimatedDeliveryTime` `< 24h` em horas (evitando `"0d"`).
  - Resetar 100% do estado do modal ao abrir/fechar (`closeRequestModal`).
  - Preservar `sub.itemCount ?? 0` ao navegar para subcategorias (em vez de zerar para `0`).
  - Adicionar `relative` nos cards de subcategorias e itens (corrige badges flutuantes).
  - Adicionar barra de pesquisa funcional no cabeçalho do catálogo (busca debounced via `GET /catalog/items?search=...` + filtro de categorias).

### Bloco D4 — Portal do Cliente: RBAC Unificado & Rotas Legadas
- `portalClientEmpresa/src/hooks/usePermissions.js` — Suportar equivalência bidirecional `read <-> view`, wildcards `manage`/`*`, permissões string/objeto, incluir `hasRole('client-admin')` em `isClientAdmin`, incluir `org-admin`/`admin`/`super-admin` em `isAdmin`, exportar alias `hasPermission`.
- `portalClientEmpresa/src/components/Sidebar.jsx` — Alinhar item `Organização` para ser visível a `client-admin` ou utilizadores com qualquer permissão de gestão da organização (`client_users`/`directions`/`departments`/`sections`).
- `portalClientEmpresa/src/pages/Organization.jsx` — Ler `?tab=` da URL via `useSearchParams`, permitir acesso às abas para `isClientAdmin` e utilizadores com permissão granular (`view`/`read`), manter URL sincronizada.
- `portalClientEmpresa/src/App.jsx` — Redirecionar rotas legadas `/users`, `/directions`, `/departments` e `/sections` para `/organization?tab=...` eliminando os crashes `hasPermission is not a function`.

### Testes Automatizados
- `backend/tests/unit/waveDClientPortalP0.test.js` — Testes Mocha cobrindo `clientTicketAction` (regras de validação, `confirm_resolution`, `reopen`, bloqueio em rejeitado/cancelado, isolamento multi-tenant), `cancelTicket` (bloqueio em `em_progresso`, permissão de requester/`client-admin`, gravação de `cancelledByClient`), registo das rotas em `routes/index.js`, derivação de status em `catalogControllerV2.js` e regressões estruturais do `portalClientEmpresa` (todos os 18 tipos de campo, `Number(...).toFixed(2)`, `client-action`, `usePermissions`, redirects em `App.jsx`).

## 3. Estratégia de Validação
1. Executar `npm run check` (ESLint Backend + Vitest Portal Organização + Mocha Backend + Build dos 4 portais) com código de saída `0`.
2. Versionar em branch `fix/wave-d-client-portal-p0`, push, merge em `QaS`, push em `QaS`, retornar à branch da tarefa.

## 4. Checklist Atômico
- [ ] D1: `ticketController.js` (`clientTicketAction`, `cancelTicket`), `routes/index.js`, `catalogControllerV2.js`
- [ ] D2: `portalClientEmpresa/src/services/api.js`, `TicketResolutionPanel.jsx`, `TicketDetail.jsx`, `Dashboard.jsx`, `RequestDetail.jsx`
- [ ] D3: `ServiceCatalogHierarchical.jsx` (18 campos, validação form, `Number().toFixed(2)`, reset modal, `itemCount`, `relative`, pesquisa)
- [ ] D4: `usePermissions.js`, `Sidebar.jsx`, `Organization.jsx`, `App.jsx`
- [ ] Testes: `backend/tests/unit/waveDClientPortalP0.test.js` + `package.json` (`test:unit:fast`) + `npm run check` (exit 0)
- [ ] DevOps: branch `fix/wave-d-client-portal-p0` -> commit -> push -> merge `QaS` -> push `QaS` -> checkout branch
