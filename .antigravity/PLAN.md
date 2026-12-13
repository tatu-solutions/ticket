# Plano de Implementação — Onda 3: Recuperação do Portal Backoffice & Portal SaaS (P1)

## 1. Objetivo
Eliminar erros 404, formulários quebrados, crashes de API e falhas visuais de Dark Mode no **Portal SaaS** (`portalSaaS`) e no **Portal Backoffice** (`portalBackofficeSis`), conectando os endpoints reais de contacto, relatórios SaaS e monitoramento no backend.

## 2. Ficheiros a Criar / Alterar
- **Portal SaaS (`portalSaaS`)**
  - `portalSaaS/src/pages/Home.jsx` — Remover referências a imagens inexistentes (`empresa1..5.png`, `avatar1..3.jpg` que geravam 404s) substituindo por badges/avatares tipográficos SVG limpos.
  - `portalSaaS/src/pages/OnboardingNew.jsx` — Corrigir desestruturação do resultado no Step 4 (`result.data?.data || result.data`), validar `confirmPassword` e mostrar mensagens de erro reais ao utilizador.
  - `portalSaaS/src/services/api.js` — Implementar `saasAPI.sendContact(data)` (`POST /saas/contact`).
  - `portalSaaS/src/components/Footer.jsx` — Corrigir links mortos apontando para rotas existentes (`/features`, `/pricing`, `/about`, `/contact`, `/trial`, `/products`).
  - `portalSaaS/src/App.jsx` — Remover rota obsoleta `/saas/*` (redirecionando para `/`).
- **Backend (Endpoints SaaS Contact, Reject Subscription, Provider Reports & Monitoring)**
  - `backend/src/modules/saas/saasController.js` + `backend/src/routes/saasRoutes.js` — Adicionar `POST /api/saas/contact` (validação + notificação por email para a equipa comercial via `emailService`).
  - `backend/src/modules/subscriptions/subscriptionController.js` — Corrigir `rejectSubscription` (status ENUM válido `'cancelled'` em vez de valor inválido que gerava HTTP 500).
  - `backend/src/modules/organizations/providerReportsMonitoringController.js` + `backend/src/routes/index.js` — Implementar endpoints reais `/api/provider/reports/financial`, `/api/provider/reports/usage`, `/api/provider/reports/support`, `/api/monitoring/status`, `/api/monitoring/performance` e `/api/monitoring/logs` protegidos por `authorize('super-admin', 'provider-admin')`.
- **Portal Backoffice (`portalBackofficeSis`)**
  - `portalBackofficeSis/src/pages/Organizations/CreateOrganization.jsx` — Gerar/enviar `slug` automaticamente a partir do nome (eliminando HTTP 400).
  - `portalBackofficeSis/src/pages/Users/EditUser.jsx` — Corrigir desestruturação de resposta ao carregar o utilizador (eliminando formulário em branco).
  - `portalBackofficeSis/src/pages/Users/UsersList.jsx` + `portalBackofficeSis/src/services/userService.js` — Corrigir `deactivate is not a function`.
  - `portalBackofficeSis/src/components/common/{Badge,Button,Card,EmptyState,Input,Loading,Modal,Table}.jsx` — Adicionar suporte completo a Tailwind `dark:*` em todos os 8 componentes base (eliminando texto branco em fundo branco).
- **Testes Automatizados**
  - `backend/tests/unit/wave3SaasBackoffice.test.js` — Testes unitários para geração de slug, validação de contacto SaaS, payload de monitoramento/saúde do sistema e ausência de `status: 'rejected'` inválido em `rejectSubscription`.
  - `backend/package.json` — Registar `tests/unit/wave3SaasBackoffice.test.js` em `test:unit:fast`.

## 3. Estratégia de Testes
- Executar `npm run check` (ESLint backend + Vitest + Mocha unitários + Build dos 4 portais).

## 4. Checklist Atômico de Implementação
- [x] Limpar 404s na Home, corrigir OnboardingNew, Footer, `saasAPI.sendContact` e `App.jsx` no `portalSaaS`
- [x] Adicionar `POST /api/saas/contact` e corrigir `rejectSubscription` no backend
- [x] Implementar endpoints reais `/api/provider/reports/*` e `/api/monitoring/*` no backend
- [x] Corrigir `CreateOrganization`, `EditUser` e `UsersList` no `portalBackofficeSis`
- [x] Adicionar Dark Mode completo nos 8 componentes base (`src/components/common/*.jsx`) do `portalBackofficeSis`
- [x] Criar `backend/tests/unit/wave3SaasBackoffice.test.js` e executar `npm run check` com código `0`
- [x] Versionar em `feature/wave3-backoffice-saas-recovery`, fazer merge em `QaS` e push
