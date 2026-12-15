# PLAN — Onda C: Portal da Organização (UX, Layout, Dark Mode, Modais, Navegação & Limpeza)

## 1. Objetivo
Executar integralmente a **Onda C** do roadmap aprovado (`ux_and_bugs_master_roadmap.md`) para o `portalOrganizaçãoTenant`, corrigindo todas as falhas de navegação, proteção de rotas, responsividade de modais e tabelas, suporte completo a Dark Mode (incluindo gráficos Recharts e Ant Design), eliminação de classes Tailwind dinâmicas quebradas em produção, substituição de todos os 17 diálogos nativos (`alert`/`confirm`/`prompt`) por SweetAlert2/Toast e quick-wins de UX/i18n/limpeza.

## 2. Arquivos a Alterar / Criar

### Bloco C1 — Navegação, Rotas, Header, ContextSwitcher, SubscriptionAlert & Modal
- `portalOrganizaçãoTenant/src/App.jsx` — Proteger `/settings` e `/subscription` com `<ProtectedRoute permission="settings.view">`; alinhar `/reports/*` para `reports.view`.
- `portalOrganizaçãoTenant/src/components/Sidebar.jsx` — Filtrar `bottomMenuItems` via `filterByPermission`; alinhar `reportsSubmenu` a `reports.view`; adicionar `onClick={handleLinkClick}` no link `Clientes`; expandir sidebar ao clicar em grupos colapsados (`!isOpen`) + adicionar `title` tooltips nos links/grupos colapsados.
- `portalOrganizaçãoTenant/src/components/Header.jsx` — Completar `roleLabels` (`org-manager`, `org-technician`, `supervisor`, `technician`, `gerente`, `agente`, `tecnico`, `provider-admin`, `admin`).
- `portalOrganizaçãoTenant/src/pages/Login.jsx` — Mesclar `response.context` (`organizationId`, `organizationName`, `contextId`, `contextType`) no `user` guardado no `authStore`; remover logs excessivos de debug.
- `portalOrganizaçãoTenant/src/components/ContextSwitcher.jsx` — Fixar `currentPortal = 'organization'` (não quebrar em `localhost`); exibir o nome real da organização a partir de `user.organization?.name` / `user.organizationName` / fallback `/auth/contexts`; corrigir leitura de `contextType` vs `type` nos filtros/handlers.
- `portalOrganizaçãoTenant/src/components/SubscriptionAlert.jsx` — Cache em memória (TTL 60s, invalidando ao sair de `/subscription`) para parar refetch a cada navegação; remover `console.log` de debug; ocultar botão CTA de `/subscription` para utilizadores sem permissão `settings.view`.
- `portalOrganizaçãoTenant/src/components/Modal.jsx` — Permitir fecho ao clicar no backdrop (`onClick={onClose}`).

### Bloco C2 — Responsividade (Modais & Tabelas), Formulários, Conhecimento, Inventário & Tickets
- `portalOrganizaçãoTenant/src/pages/Tickets.jsx` — Corrigir `<button>` aninhado dentro de `<button>` na lista; mapear prioridade `media` para `"Média"`; garantir reset de página nos filtros rápidos.
- `portalOrganizaçãoTenant/src/pages/Clients.jsx`, `ClientDetails.jsx`, `Directions.jsx`, `HoursBank.jsx`, `Priorities.jsx`, `SLAs.jsx`, `Tags.jsx`, `Templates.jsx`, `Types.jsx`, `Users.jsx` — Remover todas as classes fixas `min-w-[400px]` / `min-w-[500px]` / `min-w-[600px]` em campos dentro de modais.
- `portalOrganizaçãoTenant/src/pages/Clients.jsx`, `ClientDetails.jsx`, `Users.jsx`, `Inventory.jsx`, `Licenses.jsx`, `TodoList.jsx` — Garantir `overflow-x-auto` nas tabelas.
- `portalOrganizaçãoTenant/src/pages/Users.jsx` — Remover dados hardcoded de teste (`gegad90630@cucadas.com` / UUID), corrigir `resetForm()` (`role: 'agent'`), alinhar permissões dos botões, substituir classes dinâmicas `bg-${...}` por mapa estático.
- `portalOrganizaçãoTenant/src/pages/Departments.jsx` e `portalOrganizaçãoTenant/src/pages/Sections.jsx` — Enviar `null` para campos opcionais limpos na edição (`description`, `code`, `email`, `managerId`), adicionar classes `dark:` faltantes, remover `console.log` de debug.
- `portalOrganizaçãoTenant/src/pages/NewTicket.jsx` — Adicionar guarda `submitting` contra duplo clique; recarregar itens da categoria ao limpar pesquisa.
- `portalOrganizaçãoTenant/src/components/AdvancedSearch.jsx` — Corrigir `handleClear` (`clientId: ''` em vez de `requesterId: ''`) e substituir `prompt()` por modal SweetAlert2 (`promptInput`).
- `portalOrganizaçãoTenant/src/pages/Knowledge.jsx` — Adicionar modal de leitura de artigos sanitizado para utilizadores com `knowledge.view` sem `knowledge.update`, e substituir `tmp.innerHTML` em `stripHtml` por `DOMParser`.
- `portalOrganizaçãoTenant/src/pages/Templates.jsx` — Corrigir placeholder literal `\n\n`.
- `portalOrganizaçãoTenant/src/pages/Inventory.jsx` e `InventoryDetail.jsx` — Corrigir `"Última Visto"` -> `"Último Acesso"`, resetar `page` para 1 ao filtrar, corrigir coluna `"Tipo"` e traduzir slugs de `asset.status` (`active`/`inactive`/`maintenance`/`retired`).

### Bloco C3 — Dark Mode Completo, Gráficos & Classes Tailwind Estáticas
- `portalOrganizaçãoTenant/src/pages/Subscription.jsx` — Suporte completo a `dark:`, mapa estático para badges/barras (sem `bg-${...}`), mapear status `suspended` corretamente (não cair em verde "Ativo"), guardar `maxStorageGB === 0` contra `NaN%`, traduzir `monthly`/`yearly`, unificar moeda Kz/AOA.
- `portalOrganizaçãoTenant/src/components/subscription/PaymentHistory.jsx` — Suporte completo a `dark:`, mapa estático para badges (sem `bg-${...}`), substituir `alert()` por `toast`.
- `portalOrganizaçãoTenant/src/pages/ReportsDashboard.jsx` — Suporte completo a `dark:`, mapa estático para cards (sem `bg-${...}`), guardar divisões por zero (`NaN`).
- `portalOrganizaçãoTenant/src/pages/AdvancedAnalytics.jsx` — Suporte completo a `dark:`, guardar divisões por zero (`NaN`), corrigir sinal duplicado `+-20%`.
- `portalOrganizaçãoTenant/src/pages/TimeReports.jsx` — Suporte completo a `dark:`, mapa estático para cards (sem `bg-${...}`), traduzir `em_andamento` e `"Role"` -> `"Perfil"`.
- `portalOrganizaçãoTenant/src/components/ReportHistory.jsx` — Substituir `text-${typeInfo.color}-600` por mapa estático.
- `portalOrganizaçãoTenant/src/pages/Dashboard.jsx` — Corrigir tooltip Recharts (`backgroundColor` legível em tema claro e escuro).
- `portalOrganizaçãoTenant/src/pages/Settings/RoleManagement.jsx` — Ligar Ant Design `ConfigProvider` ao `useThemeStore` (`theme.darkAlgorithm` / `theme.defaultAlgorithm`).

### Bloco C4 — Eliminação de Diálogos Nativos & Polimento UX
- `portalOrganizaçãoTenant/src/utils/alerts.js` — Adicionar helper `promptInput` com suporte a dark mode.
- Substituir todos os `alert`/`confirm`/`prompt` nativos em: `components/settings/EmailLogsDnsTab.jsx`, `components/settings/OmnichannelTab.jsx`, `components/settings/ScheduledReportsTab.jsx`, `components/ProjectBudgetEvm.jsx`, `components/ProjectRaidLog.jsx`, `components/WatchersField.jsx`, `components/AdvancedSearch.jsx`, `components/subscription/PaymentHistory.jsx`, `pages/Changes.jsx`, `pages/Problems.jsx` (também traduzir `LOW`/`MEDIUM`/`HIGH`/`CRITICAL`), `pages/ProjectKanban.jsx` (respeitar Cancelamento sem bloquear tarefa!), `pages/Subscription.jsx`.
- `portalOrganizaçãoTenant/src/pages/TodoList.jsx` — Trocar `Swal.fire` bloqueante pós drag-and-drop por `toast.success(...)`.

### Testes Automatizados
- `portalOrganizaçãoTenant/tests/waveCOrgPortalUx.test.js` — Testes Vitest de regressão verificando:
  - Ausência total de `alert`/`confirm`/`prompt` nativos e `min-w-[400/500/600px]` no Portal Organização;
  - Ausência total de interpolações Tailwind dinâmicas (`bg-${`, `text-${`) em produção;
  - Proteção de `/settings` e `/subscription` em `App.jsx`, backdrop close em `Modal.jsx`, filtragem de `bottomMenuItems` em `Sidebar.jsx`, `ContextSwitcher` sem `hostname.includes('organizacao')`, `RoleManagement` com `darkAlgorithm`, `Knowledge.jsx` sem `tmp.innerHTML`, `Users.jsx` sem email/UUID de teste hardcoded, `Inventory` sem `"Última Visto"`.

## 3. Estratégia de Validação
1. `npm run check` na raiz (ESLint Backend + Vitest Portal Organização + Mocha Backend + Build dos 4 portais: Organização, Cliente, Backoffice, SaaS) com código de saída `0`.
2. Versionamento em branch `fix/wave-c-org-portal-ux-darkmode`, push, merge em `QaS`, push em `QaS`, retorno à branch da tarefa.

## 4. Checklist Atômico
- [ ] C1: `App.jsx`, `Sidebar.jsx`, `Header.jsx`, `Login.jsx`, `ContextSwitcher.jsx`, `SubscriptionAlert.jsx`, `Modal.jsx`
- [ ] C2: Responsividade modais (`min-w-*`) & tabelas (`overflow-x-auto`), `Tickets.jsx`, `Users.jsx`, `Departments.jsx`, `Sections.jsx`, `NewTicket.jsx`, `AdvancedSearch.jsx`, `Knowledge.jsx`, `Templates.jsx`, `Inventory.jsx`, `InventoryDetail.jsx`
- [ ] C3: Dark Mode & Tailwind estático (`Subscription.jsx`, `PaymentHistory.jsx`, `ReportsDashboard.jsx`, `AdvancedAnalytics.jsx`, `TimeReports.jsx`, `ReportHistory.jsx`, `Dashboard.jsx`, `RoleManagement.jsx`)
- [ ] C4: `alerts.js` (`promptInput`), substituição dos 17 diálogos nativos, `TodoList.jsx` toast no Kanban, tradução de severidade/impacto em `Problems.jsx`
- [ ] Testes: `portalOrganizaçãoTenant/tests/waveCOrgPortalUx.test.js` + `npm run check` (exit 0)
- [ ] DevOps: branch `fix/wave-c-org-portal-ux-darkmode` -> commit -> push -> merge `QaS` -> push `QaS` -> checkout branch
