# Plano de Implementação — Onda G: Resiliência Cross-Portal (`ErrorBoundary`) & Modernização UI/UX do Portal Backoffice

## 1. Objetivo da Tarefa
Eliminar o risco de ecrã branco sem recuperação nos 4 portais web através de `ErrorBoundary` dedicado, e corrigir integralmente a dívida crítica de UI, UX, Dark Mode, Responsividade, dados fictícios, controlos inoperantes, diálogos nativos e código morto do **Portal Backoffice (`portalBackofficeSis`)**.

## 2. Ficheiros a Criar, Alterar e Remover

### Criar
- `portalOrganizaçãoTenant/src/components/ErrorBoundary.jsx`
- `portalClientEmpresa/src/components/ErrorBoundary.jsx`
- `portalBackofficeSis/src/components/common/ErrorBoundary.jsx`
- `portalBackofficeSis/src/components/common/ConfirmModal.jsx`
- `portalSaaS/src/components/ErrorBoundary.jsx`
- `portalOrganizaçãoTenant/tests/waveGResilienceAndBackoffice.test.js`

### Alterar
- `portalOrganizaçãoTenant/src/App.jsx` — envolver árvore de rotas com `<ErrorBoundary>`.
- `portalClientEmpresa/src/App.jsx` — envolver árvore de rotas com `<ErrorBoundary>`.
- `portalSaaS/src/App.jsx` — envolver árvore de rotas com `<ErrorBoundary>`.
- `portalBackofficeSis/src/App.jsx` — envolver árvore de rotas com `<ErrorBoundary>`.
- `portalBackofficeSis/src/index.css` — adicionar suporte semântico global de Dark Mode (`html.dark` overrides coerentes para superfícies, bordas, textos e inputs/selects em todas as 31 páginas).
- `portalBackofficeSis/src/components/common/Modal.jsx` — suporte a fecho com tecla `ESC`, `role="dialog" aria-modal="true"` e `max-h-[90vh] overflow-y-auto`.
- `portalBackofficeSis/src/components/common/Input.jsx` — suportar prop `helperText` para evitar warning de atributo DOM desconhecido.
- `portalBackofficeSis/src/components/layout/Header.jsx` — pesquisa global funcional (organizações e utilizadores com dropdown navegável, click-outside e `ESC`), sino de notificações real ligado a `subscriptionService.getPending()` (sem ponto vermelho falso), layout mobile responsivo sem overflow (`hidden md:block` nos detalhes do utilizador).
- `portalBackofficeSis/src/components/layout/Sidebar.jsx` — exibir logótipo `/TDESK.png`, adicionar `onClick={onNavigate}` nos sublinks de Configurações (fecho do drawer mobile), padronizar labels PT-PT.
- `portalBackofficeSis/src/pages/Login.jsx` — adicionar `<ThemeToggle />`, botão mostrar/ocultar senha (`Eye`/`EyeOff`) e suporte completo a Dark Mode.
- `portalBackofficeSis/src/pages/Dashboard.jsx` — substituir loading/erro `h-screen` por skeleton/estado de erro dentro do container, adicionar Dark Mode explícito, tornar KPI cards clicáveis (drill-down), traduzir badges de estado das subscrições.
- `portalBackofficeSis/src/pages/Audit/ChangeHistory.jsx` — remover dados fictícios `mockChanges` (`tatuticket.com`), usar `<EmptyState>` real, corrigir layout mobile dos filtros e Dark Mode.
- `portalBackofficeSis/src/pages/Organizations/OrganizationsList.jsx` — substituir `confirm()` nativo por `<ConfirmModal>`, corrigir cabeçalho e filtros mobile (`flex-col sm:flex-row`) e Dark Mode.
- `portalBackofficeSis/src/pages/Subscriptions/SubscriptionsList.jsx` — substituir `confirm()` e `prompt()` nativos por `<ConfirmModal>` e `<Modal>` com validação numérica estrita (`1..365` dias), migrar modal de alterar plano para `<Modal>`, corrigir `dark:text-white` nos inputs/selects.
- `portalBackofficeSis/src/pages/Settings/LandingPage.jsx` — substituir `confirm()` nativo por `<ConfirmModal>`, substituir link hardcoded `http://localhost:5176` por URL dinâmica (`VITE_SAAS_PORTAL_URL` com fallback seguro), tornar cabeçalho e tabs responsivos (`overflow-x-auto`).
- `portalBackofficeSis/src/components/settings/EmailObservabilityPanel.jsx` — remover função duplicada morta dentro do `.map()` e substituir `window.confirm()` por `<ConfirmModal>`.
- `portalBackofficeSis/src/pages/Settings/GeneralSettings.jsx` — substituir resíduos `tatuticket.com` por `t-desk.com` e padronizar defaults/copy PT-PT.
- `portalBackofficeSis/src/pages/Users/CreateUser.jsx` — substituir placeholder `joao@tatuticket.com`, tornar grelha responsiva (`grid-cols-1 sm:grid-cols-2`) e ajustar labels/Dark Mode.

### Remover (Órfãos Verificados com 0 Importações Ativas)
- `portalBackofficeSis/src/components/charts/AreaChart.jsx`
- `portalBackofficeSis/src/components/charts/BarChart.jsx`
- `portalBackofficeSis/src/components/charts/LineChart.jsx`
- `portalBackofficeSis/src/components/charts/PieChart.jsx`
- `portalBackofficeSis/src/hooks/useOrganizations.js`
- `portalBackofficeSis/src/hooks/usePlans.js`
- `portalBackofficeSis/src/hooks/useUsers.js`
- `portalBackofficeSis/src/pages/Settings/RoleManagement.jsx`
- `portalBackofficeSis/src/services/rbacService.js`
- `portalBackofficeSis/src/pages/Tenants/CreateTenant.jsx`
- `portalBackofficeSis/src/pages/Tenants/TenantsList.jsx`

## 3. Estratégia de Testes
- **Vitest (`portalOrganizaçãoTenant/tests/waveGResilienceAndBackoffice.test.js`):**
  1. Verificar presença e integração de `ErrorBoundary` nos 4 `App.jsx` (Org, Cliente, Backoffice, SaaS).
  2. Garantir zero diálogos nativos (`alert`/`confirm`/`prompt`) em todo `portalBackofficeSis/src`.
  3. Garantir zero resíduos `tatuticket` em todo `portalBackofficeSis/src`.
  4. Garantir ausência de dados mockados `mockChanges` em `ChangeHistory.jsx` e ausência de `http://localhost:5176` hardcoded em `LandingPage.jsx`.
  5. Verificar cobertura de Dark Mode em `portalBackofficeSis/src/index.css`, `Dashboard.jsx` e `Login.jsx`.
  6. Verificar que o `Header.jsx` do Backoffice possui handlers reais de pesquisa e notificações, que `Sidebar.jsx` usa `/TDESK.png` e fecha o drawer mobile nos sublinks de Configurações, e que todos os 11 ficheiros órfãos foram removidos.
- **Validação Completa (`Etapa 3`):**
  - `npm run check` (4 builds Vite + Vitest + verificação de chunks circulares)
  - `npm run lint:backoffice` (quando aplicável) e `npm --prefix backend run test:unit:fast`.

## 4. Checklist Atómico de Implementação
- [ ] Criar `ErrorBoundary.jsx` nos 4 portais web e integrar nos 4 `App.jsx`.
- [ ] Reforçar `index.css`, `Modal.jsx`, `Input.jsx` e criar `ConfirmModal.jsx` no Backoffice.
- [ ] Atualizar `Header.jsx`, `Sidebar.jsx`, `Login.jsx` e `Dashboard.jsx` do Backoffice.
- [ ] Remover mock data, diálogos nativos, resíduos `tatuticket` e URL localhost em `ChangeHistory`, `OrganizationsList`, `SubscriptionsList`, `LandingPage`, `EmailObservabilityPanel`, `GeneralSettings` e `CreateUser`.
- [ ] Eliminar os 11 ficheiros órfãos do Backoffice.
- [ ] Criar suite Vitest `waveGResilienceAndBackoffice.test.js`.
- [ ] Executar `npm run check` e testes unitários do backend com exit code `0`.
- [ ] Criar branch `feat/wave-g-error-boundary-backoffice-ux`, fazer commit/push, merge em `QaS` e push para disparar deploy.
