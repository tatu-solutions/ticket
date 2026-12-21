# Plano de Implementação — Onda N (Pesquisa, Filtros, Paginação & Performance Percebida)

## 1. Objetivo da Tarefa
Eliminar chamadas redundantes na paginação de tickets, tornar os filtros ativos transparentes e sincronizados com a URL, introduzir paginação integrada com contador no componente `Table` do Backoffice (beneficiando 10 ecrãs), adicionar botão limpar (`X`) nas barras de pesquisa principais e eliminar `catch` silenciosos críticos com feedback real e retry.

## 2. Ficheiros a Criar ou Alterar
- `portalOrganizaçãoTenant/src/pages/Tickets.jsx` — Alterar:
  - Separar carregamento único de metadados (`loadSLAs`, `loadPriorities`, `loadTypes`) no mount (`useEffect(..., [])`), eliminando 3 chamadas redundantes por cada clique de paginação/filtro.
  - Passar `externalFilters={activeFilters}` para `<AdvancedSearch />` e limpar query params da URL ao limpar filtros.
  - Adicionar estado `loadError` com toast + banner recuperável com botão **Tentar novamente** e skeleton na tabela.
  - Remover `console.log` de debug verbosos na listagem.
- `portalOrganizaçãoTenant/src/components/AdvancedSearch.jsx` — Alterar:
  - Sincronizar estado interno com `externalFilters` (incluindo URL `?status=` / `?unassigned=true` e pesquisas guardadas).
  - Substituir `onKeyPress` (obsoleto) por `onKeyDown`.
  - Adicionar botão limpar `X` dentro do campo de pesquisa rápida.
  - Renderizar chips clicáveis para cada filtro ativo (mesmo com painel recolhido) + botão **Limpar tudo**.
  - Tratar falha em `loadFiltersData` com `toast.error`.
- `portalBackofficeSis/src/components/common/Table.jsx` — Alterar:
  - Adicionar paginação integrada opcional (`paginate = true`, `pageSize = 15`, `pageSizeOptions = [10, 15, 25, 50]`), contador *"A mostrar X–Y de Z"*, controlos Anterior/Números/Seguinte e Dark Mode completo.
- `portalBackofficeSis/src/pages/Organizations/OrganizationsList.jsx` — Alterar: adicionar botão limpar `X` no campo de pesquisa.
- `portalBackofficeSis/src/pages/Subscriptions/SubscriptionsList.jsx` — Alterar: adicionar botão limpar `X` no campo de pesquisa.
- `portalBackofficeSis/src/pages/Users/UsersList.jsx` — Alterar: adicionar botão limpar `X` no campo de pesquisa e corrigir classes Dark Mode em falta.
- `portalOrganizaçãoTenant/src/pages/Clients.jsx` — Alterar: botão limpar `X` na pesquisa + corrigir `catch` silencioso em `loadClients()` com `toast.error`.
- `portalOrganizaçãoTenant/src/pages/Users.jsx` — Alterar: botão limpar `X` na pesquisa.
- `portalOrganizaçãoTenant/src/pages/Knowledge.jsx` — Alterar: botão limpar `X` na pesquisa + corrigir `catch` silencioso em `loadData()` com `toast.error`.
- `portalOrganizaçãoTenant/src/pages/Projects.jsx` — Alterar: botão limpar `X` na pesquisa.
- `portalOrganizaçãoTenant/src/pages/ClientDetails.jsx` — Alterar: corrigir `catch` silencioso em `loadUsers()` com `toast.error`.
- `portalClientEmpresa/src/pages/MyRequests.jsx` — Alterar: botão limpar `X` dentro do input de pesquisa.
- `portalClientEmpresa/src/pages/KnowledgeBase.jsx` — Alterar: botão limpar `X` dentro do input de pesquisa.
- `portalOrganizaçãoTenant/tests/waveNSearchPaginationPerf.test.js` — Criar: suite Vitest validando todas as garantias da Onda N.

## 3. Estratégia de Testes
- Vitest: `portalOrganizaçãoTenant/tests/waveNSearchPaginationPerf.test.js` + suite completa (`npm test`).
- Backend ESLint + Mocha unit fast + 4 builds Vite (`npm run check`).
- Pós-build: `vitest run tests/buildChunksIntegrity.test.js`.

## 4. Checklist Atômico de Implementação
- [ ] Separar `loadSLAs/loadPriorities/loadTypes` do `loadTickets` em `Tickets.jsx`, adicionar `loadError` + retry + skeleton e sincronizar `externalFilters`.
- [ ] Atualizar `AdvancedSearch.jsx` com `externalFilters`, chips de filtros ativos, botão `X`, `onKeyDown` e erro via `toast`.
- [ ] Adicionar paginação integrada com contador e Dark Mode em Backoffice `Table.jsx`.
- [ ] Adicionar botão limpar `X` nas pesquisas principais (Org, Cliente, Backoffice) e eliminar `catch` silenciosos críticos.
- [ ] Criar `waveNSearchPaginationPerf.test.js`.
- [ ] Executar `npm run check` + `buildChunksIntegrity.test.js` (exit code 0).
- [ ] Criar branch `feat/wave-n-search-pagination-perf`, commit, push, merge em `QaS`, push `QaS` e voltar à branch da tarefa.
