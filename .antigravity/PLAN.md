# Plano de Implementação — Onda J: Portal do Cliente (Dashboard Unificado, Z-Index Mobile, Modais & Limpeza)

## 1. Objetivo da Tarefa
Corrigir a discrepância de dados entre o `Dashboard` e `Minhas Solicitações` no **Portal do Cliente (`portalClientEmpresa`)** (alinhando o Dashboard com `GET /tickets/my-tickets` para refletir todos os canais: catálogo, email, abertura assistida e Desktop Agent), corrigir o bug de `z-index` no `Header` mobile, adicionar CTA rápido `+ Nova Solicitação` e persistência da Sidebar, unificar os 6 modais manuais no componente `<Modal>` acessível (com `ESC`, backdrop e `aria-modal`), redirecionar `/catalog` para `/service-catalog`, corrigir Dark Mode no `AttachmentViewer` e eliminar os 6 ficheiros legados sem referências.

## 2. Ficheiros a Criar, Alterar e Remover

### Criar
- `portalOrganizaçãoTenant/tests/waveJClientPortalUx.test.js`

### Alterar
- `portalClientEmpresa/src/pages/Dashboard.jsx` — consultar `GET /tickets/my-tickets?page=1&limit=5`, usar `counts` agregados do servidor em 4 KPIs clicáveis com drill-down (`/my-requests?status=...`), renderizar ícones nos itens recentes, adicionar skeleton loader e estado de erro com retry.
- `portalClientEmpresa/src/pages/MyRequests.jsx` — ler `?status=` da URL (`useLocation`) para suportar drill-down a partir do Dashboard.
- `portalClientEmpresa/src/components/Header.jsx` — baixar `z-20` → `z-10` (corrigindo sobreposição ao overlay mobile), adicionar botão rápido `+ Nova Solicitação` e fecho por `Escape` no menu do utilizador.
- `portalClientEmpresa/src/components/Layout.jsx` — persistir preferência de sidebar recolhida no desktop em `localStorage` (`tdesk-client-sidebar-collapsed`).
- `portalClientEmpresa/src/components/Sidebar.jsx` — centralizar botão de expansão quando recolhida no desktop (`justify-center`).
- `portalClientEmpresa/src/components/Modal.jsx` — adicionar `role="dialog" aria-modal="true"` e wrapper responsivo `w-full flex justify-center`.
- `portalClientEmpresa/src/components/AttachmentViewer.jsx` — adicionar `dark:bg-gray-900` na pré-visualização de texto.
- `portalClientEmpresa/src/App.jsx` — redirecionar `/catalog` → `/service-catalog` (eliminando rota duplicada de catálogo).
- `portalClientEmpresa/src/pages/HoursBank.jsx` — migrar modal inline `position: 'fixed'` para `<Modal>`.
- `portalClientEmpresa/src/pages/KnowledgeBase.jsx` — migrar modal `createPortal` manual (`zIndex: 999999`) para `<Modal>`.
- `portalClientEmpresa/src/components/organization/DirectionsTab.jsx` — migrar modal `createPortal` manual para `<Modal>`.
- `portalClientEmpresa/src/components/organization/DepartmentsTab.jsx` — migrar modal `createPortal` manual para `<Modal>`.
- `portalClientEmpresa/src/components/organization/SectionsTab.jsx` — migrar modal `createPortal` manual para `<Modal>`.
- `portalClientEmpresa/src/components/organization/UsersTab.jsx` — migrar modal `createPortal` manual para `<Modal>`.

### Remover (6 Ficheiros Legados Verificados com 0 Referências em Código e Testes)
- `portalClientEmpresa/src/pages/MyTickets.jsx`
- `portalClientEmpresa/src/pages/Users/UsersList.jsx`
- `portalClientEmpresa/src/pages/Settings/RoleManagement.jsx`
- `portalClientEmpresa/src/pages/Departments.jsx`
- `portalClientEmpresa/src/pages/Directions.jsx`
- `portalClientEmpresa/src/pages/Sections.jsx`

## 3. Estratégia de Testes
- **Vitest (`portalOrganizaçãoTenant/tests/waveJClientPortalUx.test.js`):**
  1. Verificar que `Dashboard.jsx` consulta `/tickets/my-tickets`, inclui skeleton, erro com retry e drill-down para `/my-requests?status=...`, e que `MyRequests.jsx` lê `?status=` da URL.
  2. Verificar `z-10` e botão `+ Nova Solicitação` em `Header.jsx`, persistência `tdesk-client-sidebar-collapsed` em `Layout.jsx` e redirect `/catalog` → `/service-catalog` em `App.jsx`.
  3. Verificar `role="dialog"` / `aria-modal="true"` em `Modal.jsx` e eliminação de `zIndex: 999999` e `position: 'fixed'` nos 6 ecrãs migrados (`HoursBank`, `KnowledgeBase`, `DirectionsTab`, `DepartmentsTab`, `SectionsTab`, `UsersTab`).
  4. Verificar Dark Mode em `AttachmentViewer.jsx` e remoção dos 6 ficheiros legados.
- **Validação Completa:** `npm run check` (ESLint backend + Vitest + 182 testes Mocha incluindo `waveD/E/F` + builds 4/4) + `buildChunksIntegrity.test.js`.

## 4. Checklist Atómico
- [ ] Atualizar `Dashboard.jsx`, `MyRequests.jsx`, `Header.jsx`, `Layout.jsx`, `Sidebar.jsx`, `Modal.jsx`, `AttachmentViewer.jsx` e `App.jsx`.
- [ ] Migrar os 6 modais (`HoursBank`, `KnowledgeBase`, `DirectionsTab`, `DepartmentsTab`, `SectionsTab`, `UsersTab`) para `<Modal>`.
- [ ] Eliminar os 6 ficheiros legados.
- [ ] Criar suite Vitest `waveJClientPortalUx.test.js`.
- [ ] Executar `npm run check` + integridade de chunks pós-build com exit code `0`.
- [ ] Criar branch `feat/wave-j-client-portal-ux`, push, merge em `QaS` e push para deploy.
