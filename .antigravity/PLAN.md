# Plano de Execução — Onda E: Portal do Cliente — Estabilidade, Dados Reais e Contratos (P1)

## 1. Objetivo
Corrigir todos os defeitos P1 de integridade de contratos, dados reais, paginação server-side, isolamento multi-cliente e estabilidade operacional no **Portal do Cliente** (`portalClientEmpresa`) e respetivos endpoints de suporte no **Backend**:

1. **Perfil, Sessão e `ContextSwitcher` (E1):**
   - Hidratar `Profile.jsx` via `GET /auth/profile` ao montar (telefone e dados reais) e permitir guardar sem telefone (`.allow('', null)`).
   - Impedir auto-logout 401 em `/auth/change-password` / `/users/password` em `portalClientEmpresa/src/services/api.js`.
   - Persistir `context` no `useAuthStore` e propagá-lo no `Login.jsx` e `ContextSwitcher.jsx` (exibindo o nome real da empresa cliente, destacando corretamente o contexto ativo via `contextType || type` e removendo heurística frágil por hostname).
2. **`MyRequests.jsx` + `GET /api/tickets/my-tickets` (E2):**
   - Implementar paginação, pesquisa com debounce, filtro por estado (incluindo estados derivados `cancelado` e `rejeitado`) e intervalo de datas (`dateFrom`/`dateTo`) 100% **server-side** (eliminando o truncamento silencioso nos 20 primeiros tickets) e retornar contagens reais por estado (`counts`).
3. **`TimeTrackerReadOnly.jsx` + `timeTrackingController.js` (E3):**
   - Validar isolamento de visibilidade do ticket para clientes em `getActiveTimer` e `getTicketTimers`, incluir nome do técnico no timer ativo, e alinhar `TimeTrackerReadOnly.jsx` com `timer.lastPauseAt || timer.lastPauseStart` (eliminando deriva do cronómetro pausado).
4. **`KnowledgeBase.jsx` (E4):**
   - Ler `article.catalogCategory` + `article.authorOrgUser` (com fallback seguro), achatar recursivamente categorias/subcategorias hierárquicas com filtragem por descendentes, proteger `article.title`/`article.content` nulos e sanitizar HTML renderizado via utilitário `sanitizeHtml.js`.
5. **`HoursBank.jsx` (E5):**
   - Exibir técnico via `performedByOrgUser || performedBy`, proteger `NaN%` quando `totalHours <= 0`, formatar todas as horas consistentemente com `.toFixed(1)` e corrigir sinal `+`/`-` em ajustes positivos/negativos.
6. **`MyAssets.jsx` + `inventoryController.js` (E6):**
   - Manter a barra de pesquisa/filtros sempre visível mesmo quando o filtro devolve 0 resultados (com botão "Limpar filtros").
   - Filtrar `getStatistics`, `getLicenses` e `getLicenseById` por `clientId` para utilizadores cliente (eliminando fuga de contagem/dados de licenças de toda a organização).
   - Limpar código morto de `/inventory/browser-collect` (404) em `MyAssets.jsx` e orientar `BrowserInventoryCollector.jsx` para o Desktop Agent.
7. **Organização do Cliente — `DirectionsTab`, `DepartmentsTab`, `SectionsTab`, `UsersTab` + `clientStructureController.js` (E7):**
   - Sanitizar UUIDs vazios (`""` → `null`) no frontend e backend (evita HTTP 500 PostgreSQL em direções/departamentos/secções/utilizadores).
   - Mostrar mensagem real de erro (`error.response?.data?.error || error.response?.data?.message`).
   - Permitir visualizar, filtrar e **reativar** utilizadores cliente inativos (`PUT /api/client/users/:id/activate`), definir senha opcional na criação e **redefinir senha** (`PUT /api/client/users/:id/reset-password`).
8. **`FileUpload.jsx` + `TicketDetail.jsx` (E8):**
   - Adicionar `resetTrigger` em `FileUpload.jsx` (limpando lista interna, `input.value` e object URLs) após envio de comentário para impedir reenvio duplicado de anexos.
   - Em `TicketDetail.jsx`: exibir estado de erro de rede com botão **"Tentar novamente"** (em vez de ficar preso em `"Carregando ticket..."`) e substituir a caixa de resposta quando `status === 'resolvido'` por aviso claro direcionando para o painel de confirmação/reabertura.

---

## 2. Ficheiros a Criar / Alterar

### Backend (`d:\Dev\ticket\backend`)
- **Alterar:** `backend/src/modules/tickets/ticketController.js` (`getMyTickets`: suporte a `dateFrom`, `dateTo`, pesquisa em `CatalogItem.name`, filtros `cancelado`/`rejeitado` e `counts` agregados por estado)
- **Alterar:** `backend/src/modules/timeTracking/timeTrackingController.js` (`getActiveTimer` e `getTicketTimers`: verificação de visibilidade multi-cliente e inclusão de `OrganizationUser` no timer ativo)
- **Alterar:** `backend/src/modules/inventory/inventoryController.js` (`getStatistics`, `getLicenses`, `getLicenseById`: isolamento por `clientId` para utilizadores cliente)
- **Alterar:** `backend/src/modules/clients/clientStructureController.js` (sanitização de UUID vazio → `null`, listar ativos e inativos em `getClientUsers`, suporte a senha opcional em `createClientUser`, novos handlers `activateClientUser` e `resetClientUserPassword`)
- **Alterar:** `backend/src/routes/index.js` (registar `PUT /client/users/:id/activate` e `PUT /client/users/:id/reset-password`)
- **Criar:** `backend/tests/unit/waveEClientPortalP1.test.js`
- **Alterar:** `backend/package.json` (incluir `waveEClientPortalP1.test.js` em `test:unit:fast`)

### Portal do Cliente (`d:\Dev\ticket\portalClientEmpresa`)
- **Criar:** `portalClientEmpresa/src/utils/sanitizeHtml.js`
- **Alterar:** `portalClientEmpresa/src/store/authStore.js`
- **Alterar:** `portalClientEmpresa/src/services/api.js`
- **Alterar:** `portalClientEmpresa/src/services/organizationService.js`
- **Alterar:** `portalClientEmpresa/src/pages/Login.jsx`
- **Alterar:** `portalClientEmpresa/src/pages/Profile.jsx`
- **Alterar:** `portalClientEmpresa/src/components/ContextSwitcher.jsx`
- **Alterar:** `portalClientEmpresa/src/pages/MyRequests.jsx`
- **Alterar:** `portalClientEmpresa/src/components/TimeTrackerReadOnly.jsx`
- **Alterar:** `portalClientEmpresa/src/pages/KnowledgeBase.jsx`
- **Alterar:** `portalClientEmpresa/src/pages/HoursBank.jsx`
- **Alterar:** `portalClientEmpresa/src/pages/MyAssets.jsx`
- **Alterar:** `portalClientEmpresa/src/components/BrowserInventoryCollector.jsx`
- **Alterar:** `portalClientEmpresa/src/components/organization/DirectionsTab.jsx`
- **Alterar:** `portalClientEmpresa/src/components/organization/DepartmentsTab.jsx`
- **Alterar:** `portalClientEmpresa/src/components/organization/SectionsTab.jsx`
- **Alterar:** `portalClientEmpresa/src/components/organization/UsersTab.jsx`
- **Alterar:** `portalClientEmpresa/src/components/FileUpload.jsx`
- **Alterar:** `portalClientEmpresa/src/pages/TicketDetail.jsx`

---

## 3. Estratégia de Testes e Validação
1. **Testes Unitários Backend (Mocha + Chai):** `backend/tests/unit/waveEClientPortalP1.test.js` cobrindo:
   - `schemas.updateProfile` aceitando `phone: ''` e `phone: null`.
   - Isolamento de licenças por `clientId` em `inventoryController` (`getStatistics`, `getLicenses`, `getLicenseById`).
   - `clientStructureController`: normalização de UUID vazio para `null`, listagem de inativos, reativação (`activateClientUser`), reset de senha (`resetClientUserPassword`) e registo de rotas em `routes/index.js`.
   - `getMyTickets`: suporte a `dateFrom`/`dateTo`, estados `cancelado`/`rejeitado`, paginação real e `counts`.
   - `timeTrackingController.getActiveTimer`: acesso de cliente sem filtro `userId` + validação de visibilidade + inclusão de técnico.
2. **Qualidade Global:** executar `npm run check` na raiz (ESLint Backend + Vitest Portal Organização + Mocha Backend fast suite + Build dos 4 portais) exigindo código de saída `0`.

---

## 4. Checklist Atômico de Implementação
- [ ] Backend: atualizar `ticketController.js` (`getMyTickets`) com paginação/filtros reais e `counts`.
- [ ] Backend: atualizar `timeTrackingController.js` (`getActiveTimer`/`getTicketTimers`) com visibilidade cliente + dados do técnico.
- [ ] Backend: atualizar `inventoryController.js` (`getStatistics`/`getLicenses`/`getLicenseById`) com filtro `clientId`.
- [ ] Backend: atualizar `clientStructureController.js` + `routes/index.js` (UUID `null`, inativos, reativar, senha opcional e reset de senha).
- [ ] Portal Cliente: atualizar `authStore.js`, `api.js`, `Login.jsx`, `Profile.jsx`, `ContextSwitcher.jsx`.
- [ ] Portal Cliente: atualizar `MyRequests.jsx` (server-side pagination/search/dates/counts).
- [ ] Portal Cliente: atualizar `TimeTrackerReadOnly.jsx`, `sanitizeHtml.js`, `KnowledgeBase.jsx`, `HoursBank.jsx`, `MyAssets.jsx`, `BrowserInventoryCollector.jsx`.
- [ ] Portal Cliente: atualizar `organizationService.js`, `DirectionsTab.jsx`, `DepartmentsTab.jsx`, `SectionsTab.jsx`, `UsersTab.jsx`.
- [ ] Portal Cliente: atualizar `FileUpload.jsx` e `TicketDetail.jsx` (`resetTrigger`, erro de rede com retry, bloqueio guiado em `resolvido`).
- [ ] Testes: criar `backend/tests/unit/waveEClientPortalP1.test.js` e executar `npm run check` com exit code `0`.
- [ ] DevOps: criar branch `fix/wave-e-client-portal-p1`, commit, push, merge em `QaS`, push `QaS`, retornar à branch.
