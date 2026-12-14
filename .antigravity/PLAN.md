# Plano de Implementação — Ondas 11 & 13: Performance (Code-Splitting), Atalho `/macros` & Integrações Omnichannel por Tenant

## 1. Objetivo
1. **Onda 11 — Performance & Produtividade:**
   - Reduzir drasticamente o bundle inicial do **Portal Organização** (de `3,48 MB` para `<250 kB`) e do **Portal Backoffice** (de `569 kB` para `<200 kB`) aplicando `React.lazy` + `Suspense` em todas as rotas internas e `manualChunks` otimizados nos respectivos `vite.config.js`.
   - Implementar atalho rápido **`/macros`** (`QuickMacroMenu.jsx`) no editor de resposta em `TicketDetail.jsx`, detetando `/comando` em tempo real, suportando navegação por teclado (`↑`/`↓`/`Enter`/`Esc`), interpolação de variáveis (`{{ticket_number}}`, `{{client_name}}`, `{{agent_name}}`, `{{subject}}`) e macros integradas + templates `/api/templates` da organização.
2. **Onda 13 — Integrações Omnichannel por Tenant:**
   - Permitir que cada organização configure canais **Slack**, **Microsoft Teams**, **WhatsApp Business / Webhook** e **Webhook Genérico (HMAC-SHA256)** em `Configurações → Omnichannel`, com encriptação AES-256-GCM de URLs/tokens/segredos, seleção granular de eventos (`ticket.created`, `sla.warning`, `sla.violated`, `problem.created`, `change.cab_review`), disparo automático assíncrono (non-blocking) e botão **"Testar Canal"**.

## 2. Ficheiros a Criar / Alterar
- **Onda 11 — Performance & `/macros`:**
  - `portalOrganizaçãoTenant/src/App.jsx` — Converter páginas protegidas para `React.lazy` + `<Suspense fallback={<PageLoader />}>`.
  - `portalOrganizaçãoTenant/vite.config.js` — Expandir `manualChunks` (`vendor-react`, `vendor-ui`, `vendor-data`, `vendor-charts`, `vendor-editor`, `vendor-export`).
  - `portalBackofficeSis/src/App.jsx` & `portalBackofficeSis/vite.config.js` — Converter páginas protegidas para `React.lazy` + `Suspense` e adicionar `manualChunks`.
  - `portalOrganizaçãoTenant/src/components/QuickMacroMenu.jsx` (novo) — Deteção `/atalho`, interpolação `interpolateMacroVariables`, navegação por teclado + botão rápido `⚡ /Macros`.
  - `portalOrganizaçãoTenant/src/pages/TicketDetail.jsx` — Integrar `QuickMacroMenu` no formulário de resposta.
- **Onda 13 — Omnichannel Backend & UI:**
  - `backend/src/modules/itsm/omnichannelService.js` (novo) — Encriptação/mascaramento de segredos, formatadores Slack Block Kit, Teams Adaptive/MessageCard, WhatsApp Business/Webhook, assinatura `X-TDesk-Signature` HMAC-SHA256 e `dispatchOmnichannelEvent` non-blocking (timeout 5s).
  - `backend/src/modules/itsm/omnichannelController.js` (novo) — CRUD `/api/settings/omnichannel` + `POST /api/settings/omnichannel/:channelId/test`.
  - `backend/src/routes/index.js` — Registar rotas `/settings/omnichannel*` com RBAC (`org-admin`/`org-manager`/provider).
  - `backend/src/modules/tickets/ticketController.js`, `backend/src/jobs/slaMonitor.js`, `backend/src/modules/itsm/itsmEnterpriseController.js`, `backend/src/modules/itsm/changeController.js` — Disparar `dispatchOmnichannelEvent` nos eventos reais.
  - `portalOrganizaçãoTenant/src/components/settings/OmnichannelTab.jsx` (novo) + integração em `portalOrganizaçãoTenant/src/pages/Settings.jsx`.
- **Testes Automatizados:**
  - `backend/tests/unit/wave11_13Omnichannel.test.js` + `backend/package.json` — Testes Mocha para formatadores Slack/Teams/WhatsApp, assinatura HMAC, encriptação/mascaramento de credenciais e rotas Omnichannel.
  - `portalOrganizaçãoTenant/tests/wave11_13PerfMacroOmniUi.test.js` — Testes Vitest para `React.lazy` em Org/Backoffice, interpolação `/macros` e integração `OmnichannelTab`.

## 3. Estratégia de Testes
- Executar `npm run check` (`lint:backend` + Vitest + Mocha `test:unit:fast` + Build dos 4 portais) e confirmar a redução do tamanho dos chunks iniciais no output do Vite.

## 4. Checklist Atômico de Implementação
- [x] Aplicar `React.lazy` + `Suspense` + `manualChunks` em `portalOrganizaçãoTenant` e `portalBackofficeSis`
- [x] Criar `QuickMacroMenu.jsx` (`/macros` + interpolação de variáveis) e integrar em `TicketDetail.jsx`
- [x] Criar `omnichannelService.js` e `omnichannelController.js`, montar rotas em `routes/index.js` e disparar eventos em `ticketController.js`, `slaMonitor.js`, `itsmEnterpriseController.js` e `changeController.js`
- [x] Criar `OmnichannelTab.jsx` e integrar nova aba em `Settings.jsx`
- [x] Criar testes (`wave11_13Omnichannel.test.js` e `wave11_13PerfMacroOmniUi.test.js`) e validar `npm run check` com código `0`
- [x] Versionar em `feature/wave11-13-perf-macros-omnichannel`, fazer merge em `QaS` e push
