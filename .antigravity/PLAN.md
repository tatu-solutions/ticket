# Plano de Implementação — Onda 4: Portal Organização & Portal Cliente + Performance/Bundle (P1)

## 1. Objetivo
Corrigir todos os 404s, bugs funcionais e problemas de tempo real no **Portal Organização** (`portalOrganizaçãoTenant`) e no **Portal Cliente** (`portalClientEmpresa`), e otimizar drasticamente o tamanho do bundle eliminando `import * as LucideIcons from 'lucide-react'` e adicionando `manualChunks` + `React.lazy`.

## 2. Ficheiros a Criar / Alterar
- **Portal Organização (`portalOrganizaçãoTenant`)**
  - `portalOrganizaçãoTenant/src/components/Sidebar.jsx` — Restaurar link `/settings` (Configurações) em `bottomMenuItems` (filtrado por permissão/admin).
  - `portalOrganizaçãoTenant/src/pages/Reports.jsx` — Corrigir dupla desestruturação (`const { data } = await ...`) em `loadHoursStats`, `loadInventoryStats` e `loadDetailedTickets`.
  - `portalOrganizaçãoTenant/src/pages/CatalogCategories.jsx` — Corrigir `/client/sections` → `/sections`.
  - `portalOrganizaçãoTenant/src/services/planService.js` — Corrigir duplo `/api/api/plan-features/...` → `/plan-features/...`.
  - `portalOrganizaçãoTenant/src/services/hoursService.js` — Corrigir `/hours-bank` → `/hours-banks`.
  - `portalOrganizaçãoTenant/src/services/catalogAccessService.js` — Corrigir `/client-users/:id/catalog-access` → `/catalog-access/client-users/:id`.
  - `portalOrganizaçãoTenant/src/components/DynamicIcon.jsx` (se usar `* as LucideIcons`) — Substituir por mapa curado de ícones para tree-shaking.
  - `portalOrganizaçãoTenant/vite.config.js` — Adicionar `build.rollupOptions.output.manualChunks` para separar `vendor-react`, `vendor-ui` e `vendor-charts`.
- **Portal Cliente (`portalClientEmpresa`)**
  - `portalClientEmpresa/src/components/DynamicIcon.jsx` — Substituir `import * as LucideIcons from 'lucide-react'` por mapa curado de ~55 ícones ITSM/Catálogo (elimina ~800 KB de ícones não usados!).
  - `portalClientEmpresa/vite.config.js` — Adicionar `build.rollupOptions.output.manualChunks`.
  - `portalClientEmpresa/src/App.jsx` — Aplicar `React.lazy` + `Suspense` nas páginas secundárias para code-splitting.
  - `portalClientEmpresa/src/pages/Dashboard.jsx` — Calcular contadores reais de tickets (não limitar a `limit=5`).
  - `portalClientEmpresa/src/contexts/NotificationContext.jsx` — Ligar `useSocket()` para receber notificações em tempo real via Socket.IO.
  - `portalClientEmpresa/src/pages/ServiceCatalog.jsx` — Corrigir endpoint 404 `/catalog/items/:id/ticket` → `/catalog/requests`.
  - `portalClientEmpresa/src/pages/ServiceCatalogHierarchical.jsx` — Remover `console.log` de anexos Base64.
  - `portalClientEmpresa/src/services/clientUserService.js` — Adicionar métodos compatíveis usados por `Users.jsx`.
- **Testes**
  - `portalOrganizaçãoTenant/tests/wave4Services.test.js` — Testes Vitest garantindo URLs corretas de serviços (`planService`, `hoursService`, `catalogAccessService`) e ausência de `import * as LucideIcons`.

## 3. Estratégia de Testes
- Executar `npm run check` (ESLint backend + Vitest + Mocha + 4 builds) e verificar redução expressiva do chunk principal de `portalClientEmpresa` e `portalOrganizaçãoTenant`.

## 4. Checklist Atômico de Implementação
- [x] Restaurar `/settings` na `Sidebar.jsx` e corrigir `Reports.jsx` no Portal Organização
- [x] Corrigir 404s em `CatalogCategories.jsx`, `planService.js`, `hoursService.js` e `catalogAccessService.js`
- [x] Substituir `import * as LucideIcons` em `DynamicIcon.jsx` (Org & Cliente) e configurar `manualChunks` + `React.lazy`
- [x] Corrigir `Dashboard.jsx`, `NotificationContext.jsx` (Socket.IO), `ServiceCatalog.jsx`, `ServiceCatalogHierarchical.jsx` e `clientUserService.js` no Portal Cliente
- [x] Criar `portalOrganizaçãoTenant/tests/wave4Services.test.js` e validar `npm run check` com código `0`
- [x] Versionar em `feature/wave4-portals-org-client-perf`, fazer merge em `QaS` e push
