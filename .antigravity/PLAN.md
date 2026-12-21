# Plano de Implementação — Onda O (Orientação, Navegação, Mobile Tabs & Toasts Adaptativos)

## 1. Objetivo da Tarefa
Concluir o plano de polimento profundo de Micro-UX nos 4 portais web: atualizar dinamicamente `document.title` em todas as rotas (incluindo número do ticket em `TicketDetail`), tornar os toasts adaptativos ao tema Claro/Escuro (`ThemedToaster`) nos 4 portais, adicionar Breadcrumbs + `CommandPalette` (`Ctrl+K`) ao Portal Cliente, adicionar Sidebar recolhível persistente no Desktop + Breadcrumbs ao Portal Backoffice e garantir `overflow-x-auto` com `whitespace-nowrap` nas 5 barras de tabs horizontais mobile.

## 2. Ficheiros a Criar ou Alterar
- **Toasts Adaptativos (`ThemedToaster`) nos 4 Portais:**
  - Criar `portalOrganizaçãoTenant/src/components/ThemedToaster.jsx`
  - Criar `portalClientEmpresa/src/components/ThemedToaster.jsx`
  - Criar `portalBackofficeSis/src/components/common/ThemedToaster.jsx`
  - Criar `portalSaaS/src/components/ThemedToaster.jsx`
- **Títulos Dinâmicos (`PageTitleManager` + `document.title` com `#TKT`):**
  - Criar `portalOrganizaçãoTenant/src/components/PageTitleManager.jsx` e ligar em `App.jsx` + `TicketDetail.jsx` (`#TKT-... • T-Desk`)
  - Criar `portalClientEmpresa/src/components/PageTitleManager.jsx` e ligar em `App.jsx` + `TicketDetail.jsx` (`#TKT-... • Portal Cliente T-Desk`)
  - Criar `portalBackofficeSis/src/components/common/PageTitleManager.jsx` e ligar em `App.jsx` (`... • T-Desk Backoffice`)
  - Criar `portalSaaS/src/components/PageTitleManager.jsx` e ligar em `App.jsx` (`... • T-Desk`)
- **Portal Cliente — Breadcrumbs + `CommandPalette` (`Ctrl+K`):**
  - Criar `portalClientEmpresa/src/components/CommandPalette.jsx`
  - Alterar `portalClientEmpresa/src/components/Layout.jsx` (montar `<CommandPalette />`)
  - Alterar `portalClientEmpresa/src/components/Header.jsx` (adicionar Breadcrumbs estruturais + botão pesquisar `Ctrl+K` visível)
- **Portal Backoffice — Sidebar Recolhível Desktop + Breadcrumbs:**
  - Alterar `portalBackofficeSis/src/components/layout/Layout.jsx` (estado `desktopCollapsed` persistido em `localStorage`, passando props para `Sidebar` e `Header`)
  - Alterar `portalBackofficeSis/src/components/layout/Sidebar.jsx` (suporte a `collapsed`, `onToggleCollapse`, largura `w-64` vs `w-20`, tooltips nativos `title` nos ícones recolhidos e botão de recolher/expandir)
  - Alterar `portalBackofficeSis/src/components/layout/Header.jsx` (Breadcrumbs estruturais acima/ao lado da pesquisa global)
- **5 Barras de Tabs Mobile com `overflow-x-auto` + `whitespace-nowrap`:**
  - `portalOrganizaçãoTenant/src/pages/Profile.jsx`
  - `portalOrganizaçãoTenant/src/pages/InventoryDetail.jsx`
  - `portalOrganizaçãoTenant/src/pages/Reports.jsx`
  - `portalOrganizaçãoTenant/src/pages/ServiceCatalog.jsx`
  - `portalBackofficeSis/src/pages/Organizations/OrganizationDetail.jsx` (também com Dark Mode nos tabs)
- **Testes:**
  - Criar `portalOrganizaçãoTenant/tests/waveOOrientationNavigationToasts.test.js`

## 3. Estratégia de Testes
- Vitest: `portalOrganizaçãoTenant/tests/waveOOrientationNavigationToasts.test.js` + suite completa (`npm test`).
- Backend ESLint + Mocha unit fast + 4 builds Vite (`npm run check`).
- Pós-build: `vitest run tests/buildChunksIntegrity.test.js`.

## 4. Checklist Atômico de Implementação
- [ ] Criar `ThemedToaster.jsx` e `PageTitleManager.jsx` nos 4 portais e integrá-los nos 4 `App.jsx` + `document.title` com `#TKT` nos 2 `TicketDetail.jsx`.
- [ ] Criar `CommandPalette.jsx` no Portal Cliente e adicionar Breadcrumbs + trigger `Ctrl+K` no `Header.jsx` + montar no `Layout.jsx`.
- [ ] Implementar Sidebar recolhível desktop persistente (`Layout.jsx` + `Sidebar.jsx`) e Breadcrumbs (`Header.jsx`) no Portal Backoffice.
- [ ] Adicionar `overflow-x-auto` e `whitespace-nowrap` nas 5 barras de tabs mobile (`Profile`, `InventoryDetail`, `Reports`, `ServiceCatalog`, `OrganizationDetail`).
- [ ] Criar `waveOOrientationNavigationToasts.test.js`.
- [ ] Executar `npm run check` + `buildChunksIntegrity.test.js` (exit code 0).
- [ ] Criar branch `feat/wave-o-orientation-nav-toasts`, commit, push, merge em `QaS`, push `QaS` e voltar à branch da tarefa.
