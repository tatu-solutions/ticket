# Plano de Implementação — Onda R: Administração Completa do Catálogo, Construtor de Formulários & Perfil de Aprovador

## 1. Objetivo
Entregar uma experiência de administração completa, sem dependência de edição manual na BD, no **Portal Organização** e nos seus contratos **Backend**:
- Criar o **Construtor Visual de Formulários (`CatalogFormBuilder.jsx`)** com Preview ao vivo integrado em `ServiceCatalog.jsx`.
- Completar `ServiceCatalog.jsx` (pesquisa, filtros, paginação, duplicar item, `itemType`, `defaultApproverId`, `estimatedCost`/`costCurrency`, ícone, `keywords`, switch `isActive`, cascata Direção→Dept→Secção e correção `mostPopular`).
- Consolidar `Categories.jsx` → `CatalogCategories.jsx` (redirecionamento de `/categories` e `/system/categories`), enriquecendo `GET /catalog/categories` com `itemCount` e roteamento organizacional reais.
- Corrigir `CatalogApprovals.jsx` (paginação e filtro server-side via `GET /tickets?requiresApproval=true&approvalStatus=...`, link direto `/tickets/:id`, aprovação polimórfica e formatação segura sem `[object Object]`) e `CatalogAnalytics.jsx` (métricas reais `topCategories`, `topRequesters`, `topRejectionReason` + gráfico temporal `timeline`).
- Evoluir `SLAs.jsx` (input em minutos/horas/dias + presets), `Priorities.jsx` e `Types.jsx` (RBAC, Dark Mode e `resetForm`).
- Expor a **permissão/perfil de Aprovador (`canApprove`)** na gestão de utilizadores da Organização (`Users.jsx`) e de Clientes B2B (`ClientDetails.jsx`) com persistência real no backend (`userController`, `clientUserManagementController`, `clientStructureController`, `ticketApprovalHelper`).

## 2. Ficheiros a Criar / Alterar
- **Criar**:
  - `portalOrganizaçãoTenant/src/components/CatalogFormBuilder.jsx`
  - `portalOrganizaçãoTenant/tests/waveRCatalogAdminBuilder.test.js`
  - `backend/tests/unit/waveRCatalogAdminBackend.test.js`
- **Alterar (Backend)**:
  - `backend/src/modules/catalog/catalogControllerV2.js`
  - `backend/src/modules/tickets/ticketController.js`
  - `backend/src/utils/ticketApprovalHelper.js`
  - `backend/src/modules/users/userController.js`
  - `backend/src/modules/clients/clientUserManagementController.js`
  - `backend/src/modules/clients/clientStructureController.js`
  - `backend/package.json`
- **Alterar (Portal Organização)**:
  - `portalOrganizaçãoTenant/src/pages/ServiceCatalog.jsx`
  - `portalOrganizaçãoTenant/src/pages/CatalogCategories.jsx`
  - `portalOrganizaçãoTenant/src/pages/CatalogApprovals.jsx`
  - `portalOrganizaçãoTenant/src/pages/CatalogAnalytics.jsx`
  - `portalOrganizaçãoTenant/src/pages/SLAs.jsx`
  - `portalOrganizaçãoTenant/src/pages/Priorities.jsx`
  - `portalOrganizaçãoTenant/src/pages/Types.jsx`
  - `portalOrganizaçãoTenant/src/pages/Users.jsx`
  - `portalOrganizaçãoTenant/src/pages/ClientDetails.jsx`
  - `portalOrganizaçãoTenant/src/App.jsx`

## 3. Estratégia de Testes
- **Backend (Mocha)**: `waveRCatalogAdminBackend.test.js` integrada em `test:unit:fast`.
- **Frontend (Vitest)**: `waveRCatalogAdminBuilder.test.js` + suite completa + `buildChunksIntegrity.test.js`.
- **Validação Global**: `npm run check` (ESLint backend + Vitest + Mocha + 4 builds Vite) + verificação de chunks pós-build.

## 4. Checklist Atómico
- [ ] Enriquecer backend (`catalogControllerV2`, `ticketController`, `ticketApprovalHelper`, `userController`, `clientUserManagementController`, `clientStructureController`).
- [ ] Criar `CatalogFormBuilder.jsx` e atualizar `ServiceCatalog.jsx`.
- [ ] Consolidar rotas de categorias em `App.jsx` e atualizar `CatalogCategories.jsx`, `CatalogApprovals.jsx` e `CatalogAnalytics.jsx`.
- [ ] Atualizar `SLAs.jsx`, `Priorities.jsx`, `Types.jsx`, `Users.jsx` e `ClientDetails.jsx` (com toggle Aprovador).
- [ ] Criar testes unitários backend + frontend e executar `npm run check` + `buildChunksIntegrity.test.js`.
- [ ] Versionar na branch `feat/wave-r-catalog-admin-builder`, atualizar `QaS` e apresentar resumo executivo.
