# Plano de Implementação — Onda I: Portal da Organização (Produtividade, Ergonomia, Dark Mode & Limpeza)

## 1. Objetivo da Tarefa
Elevar a ergonomia diária e clareza visual do **Portal da Organização (`portalOrganizaçãoTenant`)** através de pesquisa rápida descobrível (`Ctrl+K`) + breadcrumbs dinâmicos no Header, Dashboard operacional com KPIs clicáveis/aprovações/tickets recentes/skeletons/retry, refactor da toolbar congestionada de Tickets (com fecho por clique fora/ESC no Exportar e suporte a filtros via URL `?status=`), responsividade da tabela de `ServiceCatalog`, Dark Mode nos componentes de gráficos e `AttachmentViewer`, persistência do estado da Sidebar e remoção dos 11 ficheiros órfãos.

## 2. Ficheiros a Criar, Alterar e Remover

### Criar
- `portalOrganizaçãoTenant/tests/waveIOrgPortalUx.test.js`

### Alterar
- `portalOrganizaçãoTenant/src/components/CommandPalette.jsx` — ouvir evento customizado `tdesk:open-command-palette` para abertura via clique no Header.
- `portalOrganizaçãoTenant/src/components/Header.jsx` — adicionar breadcrumbs dinâmicos baseados na rota atual e botão visível de pesquisa rápida (`Pesquisar... Ctrl+K`) que dispara `tdesk:open-command-palette`.
- `portalOrganizaçãoTenant/src/components/Layout.jsx` — persistir preferência de sidebar recolhida no desktop em `localStorage` (`tdesk-org-sidebar-collapsed`).
- `portalOrganizaçãoTenant/src/components/Sidebar.jsx` — centralizar o controlo de expansão quando recolhida no desktop (`justify-center`).
- `portalOrganizaçãoTenant/src/pages/Dashboard.jsx` — skeleton loaders, estado de erro com retry, 5 KPIs clicáveis com drill-down (incluindo `Aguardando Aprovação`), gráfico atualizado e secção de Tickets Recentes.
- `portalOrganizaçãoTenant/src/pages/Tickets.jsx` — ler `?status=` e `?origin=` da URL para drill-down a partir do Dashboard; refatorar a toolbar do cabeçalho com hierarquia visual clara (1 CTA primário `+ Novo Ticket`, botão secundário `Em Nome de Cliente`, toggle compacto `Lista | Kanban`, menu `Exportar` com click-outside + `ESC`, e remoção de ambiguidade entre *Atribuídos a Mim* e *Criados por Mim*).
- `portalOrganizaçãoTenant/src/pages/ServiceCatalog.jsx` — envolver a `<table>` de itens em `<div className="overflow-x-auto">` para evitar overflow horizontal em mobile/tablet.
- `portalOrganizaçãoTenant/src/components/charts/BarChartComponent.jsx` — Dark Mode completo (`dark:bg-gray-800`, `dark:text-white`, tooltip e grelha adaptativos via `useThemeStore`).
- `portalOrganizaçãoTenant/src/components/charts/LineChartComponent.jsx` — Dark Mode completo via `useThemeStore`.
- `portalOrganizaçãoTenant/src/components/charts/PieChartComponent.jsx` — Dark Mode completo via `useThemeStore`.
- `portalOrganizaçãoTenant/src/components/AttachmentViewer.jsx` — Dark Mode no container de pré-visualização de texto (`dark:bg-gray-900`).

### Remover (11 Ficheiros Órfãos Verificados com 0 Importações)
- `portalOrganizaçãoTenant/src/components/AttachmentList.jsx`
- `portalOrganizaçãoTenant/src/components/CustomFieldsEditor.jsx`
- `portalOrganizaçãoTenant/src/components/FeatureGate.jsx`
- `portalOrganizaçãoTenant/src/components/RemoteAccessSession.jsx`
- `portalOrganizaçãoTenant/src/components/TaskList.jsx`
- `portalOrganizaçãoTenant/src/components/TimeHistory.jsx`
- `portalOrganizaçãoTenant/src/components/Timer.jsx`
- `portalOrganizaçãoTenant/src/pages/ClientesB2B/ClientesB2BList.jsx`
- `portalOrganizaçãoTenant/src/templates/ModalExamples.jsx`
- `portalOrganizaçãoTenant/src/templates/ModalTemplate.jsx`
- `portalOrganizaçãoTenant/src/utils/browserInventory.js`

## 3. Estratégia de Testes
- **Vitest (`portalOrganizaçãoTenant/tests/waveIOrgPortalUx.test.js`):**
  1. Verificar evento `tdesk:open-command-palette` em `CommandPalette.jsx` e gatilho visível `Ctrl+K` + breadcrumbs em `Header.jsx`.
  2. Verificar persistência `tdesk-org-sidebar-collapsed` em `Layout.jsx`.
  3. Verificar KPIs clicáveis (incluindo `aguardandoAprovacao`), tickets recentes, skeleton e retry em `Dashboard.jsx`.
  4. Verificar suporte a `?status=` na URL e fecho por click-outside/`Escape` do dropdown `Exportar` em `Tickets.jsx`.
  5. Verificar `overflow-x-auto` na tabela de `ServiceCatalog.jsx` e suporte Dark Mode nos 3 componentes de gráficos e `AttachmentViewer.jsx`.
  6. Verificar remoção de todos os 11 ficheiros órfãos.
- **Validação Completa:** `npm run check` + verificação pós-build `buildChunksIntegrity.test.js`.

## 4. Checklist Atómico
- [ ] Atualizar `CommandPalette.jsx`, `Header.jsx`, `Layout.jsx`, `Sidebar.jsx` e `Dashboard.jsx`.
- [ ] Atualizar `Tickets.jsx`, `ServiceCatalog.jsx`, `BarChartComponent.jsx`, `LineChartComponent.jsx`, `PieChartComponent.jsx` e `AttachmentViewer.jsx`.
- [ ] Eliminar os 11 ficheiros órfãos.
- [ ] Criar suite Vitest `waveIOrgPortalUx.test.js`.
- [ ] Executar `npm run check` + integridade de chunks pós-build com exit code `0`.
- [ ] Criar branch `feat/wave-i-org-portal-ux`, push, merge em `QaS` e push para deploy.
