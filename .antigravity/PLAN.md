# Plano de Implementação — Onda 5: UX Enterprise & Mobile PWA (P2)

## 1. Objetivo
Elevar a experiência de utilização e a mobilidade do T-Desk com funcionalidades de alto impacto para utilizadores finais, agentes e administradores:
1. **Self-Service de Fecho, Reabertura & Avaliação CSAT no Portal Cliente** (`TicketDetail.jsx` + `POST /api/tickets/:ticketId/csat` autenticado).
2. **Command Palette Global (`Ctrl+K` / `⌘K`) no Portal Organização** para navegação ultrarrápida por teclado em qualquer ecrã.
3. **PWA Instalável** (`manifest.webmanifest` + `sw.js` leve + meta tags mobile) no Portal Cliente e no Portal Organização.
4. **Sidebar Mobile Responsiva no Portal Backoffice** (`Layout.jsx`, `Header.jsx`, `Sidebar.jsx`).

## 2. Ficheiros a Criar / Alterar
- **Backend (CSAT autenticado no Portal Cliente)**
  - `backend/src/modules/settings/csatController.js` — Adicionar `submitAuthenticatedCsat` (`POST /api/tickets/:ticketId/csat`) com isolamento multi-tenant + clientId.
  - `backend/src/routes/index.js` — Montar `POST /api/tickets/:ticketId/csat`.
- **Portal Cliente (`portalClientEmpresa`)**
  - `portalClientEmpresa/src/components/TicketResolutionPanel.jsx` — Painel self-service exibido quando o ticket está `resolvido` ou `fechado`: botões **Confirmar Resolução**, **Reabrir Ticket** e **Avaliar Atendimento (1–5★ + comentário)**.
  - `portalClientEmpresa/src/pages/TicketDetail.jsx` — Integrar `TicketResolutionPanel`.
  - `portalClientEmpresa/public/manifest.webmanifest` + `portalClientEmpresa/public/sw.js` + `portalClientEmpresa/index.html` + `portalClientEmpresa/src/main.jsx` — Suporte PWA instalável.
- **Portal Organização (`portalOrganizaçãoTenant`)**
  - `portalOrganizaçãoTenant/src/components/CommandPalette.jsx` — Command Palette global ativada por `Ctrl+K` / `⌘K` com filtro instantâneo e navegação por teclado (`↑`/`↓`/`Enter`/`Esc`).
  - `portalOrganizaçãoTenant/src/components/Layout.jsx` — Montar `<CommandPalette />`.
  - `portalOrganizaçãoTenant/public/manifest.webmanifest` + `portalOrganizaçãoTenant/public/sw.js` + `portalOrganizaçãoTenant/index.html` + `portalOrganizaçãoTenant/src/main.jsx` — Suporte PWA instalável.
- **Portal Backoffice (`portalBackofficeSis`)**
  - `portalBackofficeSis/src/components/layout/Layout.jsx`, `Header.jsx`, `Sidebar.jsx` — Menu hamburger mobile (`lg:hidden`) com drawer overlay para uso em telemóveis e tablets.
- **Testes Automatizados**
  - `portalOrganizaçãoTenant/tests/wave5UxPwa.test.js` — Testes Vitest validando manifestos PWA, service workers, CommandPalette e TicketResolutionPanel.
  - `backend/tests/unit/wave5Csat.test.js` + `backend/package.json` — Testes Mocha validando validação de nota (1–5) em `submitAuthenticatedCsat` e registo da rota.

## 3. Estratégia de Testes
- Executar `npm run check` (ESLint backend + Vitest + Mocha + Build dos 4 portais).

## 4. Checklist Atômico de Implementação
- [x] Adicionar `POST /api/tickets/:ticketId/csat` no backend (`csatController.js` + `routes/index.js`)
- [x] Criar `TicketResolutionPanel.jsx` e integrar em `portalClientEmpresa/src/pages/TicketDetail.jsx`
- [x] Criar `CommandPalette.jsx` (`Ctrl+K`) e integrar em `portalOrganizaçãoTenant/src/components/Layout.jsx`
- [x] Adicionar PWA (`manifest.webmanifest`, `sw.js`, `index.html`, `main.jsx`) no Portal Cliente e no Portal Organização
- [x] Tornar Sidebar do `portalBackofficeSis` responsiva em mobile
- [x] Criar testes (`wave5UxPwa.test.js` e `wave5Csat.test.js`) e validar `npm run check` com código `0`
- [x] Versionar em `feature/wave5-enterprise-ux-pwa`, fazer merge em `QaS` e push
