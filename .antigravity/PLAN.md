# Plano de Execução — Onda F (Final): Portal do Cliente — Polimento UX, Dark Mode, Mobile e Quick-Wins (P2)

## 1. Objetivo
Concluir o último bloco do roadmap mestre de bugs & UX, eliminando 100% dos diálogos nativos do browser, slugs crus/textos misturados, links mortos, lacunas de responsividade/dark mode, permissões só-leitura em tarefas e proteção de rotas administrativas no **Portal do Cliente** (`portalClientEmpresa`):

1. **Zero `alert()` / `confirm()` nativos (F1):**
   - Atualizar `alerts.js` (`confirmDelete`, `confirmAction`) para usar `Swal.fire` com suporte a tema escuro.
   - Substituir `alert()`/`confirm()` em `WatchersField.jsx`, `RichTextEditor.jsx` e `TodoList.jsx` por `toast` / `confirmDelete`.
2. **Colaboradores só-leitura em `TodoList.jsx` & UX de Modais (F2):**
   - Retornar `canEdit` explicitamente em `backend/src/modules/todos/todoController.js` (`getTodos`) e respeitar `canEdit: false` em `TodoList.jsx` (desativar drag-and-drop, edição e troca de status, exibindo badge `"Só leitura"`).
   - Adicionar `overflow-x-auto` na tabela de vista em lista de `TodoList.jsx` e fecho via backdrop/ESC em `Modal.jsx`, `TodoModal.jsx` e `CollaboratorModal.jsx`.
3. **Tradução de slugs crus, prazos `< 24h` e branding T-Desk (F3):**
   - Traduzir `asset.status` e `asset.type` em `MyAssetDetail.jsx` (+ `overflow-x-auto` nas tabs mobile).
   - Traduzir `project.methodology`, tipos/estados RAID e estados dos tickets ligados (`em_progresso`, `aguardando_aprovacao`, etc.) em `MyProjectDetail.jsx`.
   - Formatar prazos `< 24h` em horas (em vez de `"0 dias"`) e proteger `Number(estimatedCost).toFixed(2)` em `ServiceCatalogEnhanced.jsx`.
   - Alinhar `ContextSelector.jsx` para suportar `contextType || type` e traduzir slugs de perfil (`role`).
   - Substituir referências residuais `"TatuTicket"` por `"T-Desk"` nos scripts públicos em `portalClientEmpresa/public/scripts/` e remover `min-w-[400/500px]` residuais em `Users.jsx`.
4. **Notificações, Links Mortos, XSS e `<ProtectedRoute>` (F4):**
   - Adicionar classe `group` em `NotificationItem.jsx` (botão de remover acessível em hover e mobile) e `max-w-[calc(100vw-2rem)]` + remover link morto `/notifications` em `NotificationPanel.jsx`.
   - Corrigir links mortos `/tickets` -> `/my-requests` (`NewTicket.jsx`, `ServiceCatalog.jsx`) e `/catalog` -> `/service-catalog` (`CatalogAccessDenied.jsx`).
   - Sanitizar HTML em `KbDeflectionBanner.jsx` com `sanitizeHtml` (+ fecho via backdrop).
   - Evoluir `ProtectedRoute.jsx` (`adminOrPerm`, `anyPermissions`, `showDenied`) e proteger rotas administrativas/restritas (`/organization`, `/hours-bank`, `/my-assets`, `/my-assets/:id`) em `App.jsx`.

---

## 2. Ficheiros a Criar / Alterar

### Backend (`d:\Dev\ticket\backend`)
- **Alterar:** `backend/src/modules/todos/todoController.js` (`getTodos` inclui flag `canEdit`)
- **Criar:** `backend/tests/unit/waveFClientPortalP2.test.js`
- **Alterar:** `backend/package.json` (incluir `waveFClientPortalP2.test.js` em `test:unit:fast`)

### Portal do Cliente (`d:\Dev\ticket\portalClientEmpresa`)
- **Alterar:** `portalClientEmpresa/src/utils/alerts.js`
- **Alterar:** `portalClientEmpresa/src/components/WatchersField.jsx`
- **Alterar:** `portalClientEmpresa/src/components/RichTextEditor.jsx`
- **Alterar:** `portalClientEmpresa/src/pages/TodoList.jsx`
- **Alterar:** `portalClientEmpresa/src/components/TodoModal.jsx`
- **Alterar:** `portalClientEmpresa/src/components/CollaboratorModal.jsx`
- **Alterar:** `portalClientEmpresa/src/components/Modal.jsx`
- **Alterar:** `portalClientEmpresa/src/components/NotificationItem.jsx`
- **Alterar:** `portalClientEmpresa/src/components/NotificationPanel.jsx`
- **Alterar:** `portalClientEmpresa/src/components/KbDeflectionBanner.jsx`
- **Alterar:** `portalClientEmpresa/src/components/ContextSelector.jsx`
- **Alterar:** `portalClientEmpresa/src/components/ProtectedRoute.jsx`
- **Alterar:** `portalClientEmpresa/src/App.jsx`
- **Alterar:** `portalClientEmpresa/src/pages/MyAssetDetail.jsx`
- **Alterar:** `portalClientEmpresa/src/pages/MyProjectDetail.jsx`
- **Alterar:** `portalClientEmpresa/src/pages/ServiceCatalogEnhanced.jsx`
- **Alterar:** `portalClientEmpresa/src/pages/ServiceCatalog.jsx`
- **Alterar:** `portalClientEmpresa/src/pages/NewTicket.jsx`
- **Alterar:** `portalClientEmpresa/src/pages/CatalogAccessDenied.jsx`
- **Alterar:** `portalClientEmpresa/src/pages/Users.jsx`
- **Alterar:** `portalClientEmpresa/public/scripts/inventory-scan-unix.sh`
- **Alterar:** `portalClientEmpresa/public/scripts/inventory-scan-windows.ps1`

---

## 3. Estratégia de Testes e Validação
1. **Testes Unitários (Mocha + Chai):** `backend/tests/unit/waveFClientPortalP2.test.js` verificando:
   - Zero `window.alert`/`window.confirm`/`alert(`/`confirm(` em `portalClientEmpresa/src`.
   - `TodoList.jsx` respeitando `canEdit: false`, usando `confirmDelete` e contendo `overflow-x-auto`.
   - `todoController.js` devolvendo `canEdit` no payload de `getTodos`.
   - `NotificationItem.jsx` com `group`, `NotificationPanel.jsx` com `max-w-[calc(100vw-2rem)]` e sem link morto `/notifications`.
   - Zero links mortos `/tickets` ou `/catalog` em `NewTicket`, `ServiceCatalog` e `CatalogAccessDenied`.
   - Traduções de `asset.status`, `asset.type`, `project.methodology`, RAID e status de tickets em `MyAssetDetail` e `MyProjectDetail`, mais prazos `< 24h` em `ServiceCatalogEnhanced`.
   - Sanitização HTML em `KbDeflectionBanner.jsx` e proteção `<ProtectedRoute>` nas rotas administrativas de `App.jsx`.
2. **Qualidade Global:** executar `npm run check` exigindo código de saída `0`.

---

## 4. Checklist Atômico de Implementação
- [ ] Substituir `window.confirm`/`alert` em `alerts.js`, `WatchersField.jsx`, `RichTextEditor.jsx` e `TodoList.jsx`.
- [ ] Implementar respeito integral a `canEdit: false` em `todoController.js` e `TodoList.jsx` (+ `overflow-x-auto` e fecho de modais).
- [ ] Traduzir slugs crus em `MyAssetDetail.jsx`, `MyProjectDetail.jsx`, `ContextSelector.jsx`, corrigir prazos `< 24h` em `ServiceCatalogEnhanced.jsx`, limpar `TatuTicket` e `min-w-[400/500px]`.
- [ ] Corrigir `NotificationItem.jsx`, `NotificationPanel.jsx`, `KbDeflectionBanner.jsx` e links mortos (`NewTicket`, `ServiceCatalog`, `CatalogAccessDenied`).
- [ ] Aplicar `<ProtectedRoute>` em `App.jsx` para rotas administrativas/restritas do Portal do Cliente.
- [ ] Criar `backend/tests/unit/waveFClientPortalP2.test.js` e validar `npm run check` com exit code `0`.
- [ ] Versionar em `fix/wave-f-client-portal-p2`, push, merge/push em `QaS` e voltar à branch da tarefa.
