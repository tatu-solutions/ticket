# Plano de Implementação — Onda 10: ITSM Enterprise (Produtividade, Deflexão KB, Expediente, ITIL v4 & Relatórios Agendados)

## 1. Objetivo
Fechar o roadmap enterprise do T-Desk implementando os 8 pilares ITSM de alto impacto operacional:
1. **Ações em Massa em Tickets** (`POST /api/tickets/bulk` + checkboxes & barra flutuante em `Tickets.jsx`).
2. **Cronómetro Global no Header** (`GET /api/timers/my-active` + `GlobalTimerWidget.jsx` em `Header.jsx`).
3. **Deteção de Colisão de Agentes (Socket.IO)** em tempo real (`ticket_viewers_updated` no `socket/index.js` + banner em `TicketDetail.jsx`).
4. **Abertura Assistida ("Em nome de Cliente")** em `createTicket` (isolada por `organizationId`) + modal `AssistedTicketModal.jsx` em `Tickets.jsx`.
5. **Deflexão Inteligente de Base de Conhecimento** (`GET /api/knowledge/suggest` + `KbDeflectionBanner.jsx` em `portalClientEmpresa/NewTicket.jsx` e `ServiceCatalogHierarchical.jsx`).
6. **UI de Horário Comercial & Feriados** (`GET/PUT /api/settings/business-hours` ligado ao `slaMonitor.js` + aba `BusinessHoursTab.jsx` em `Settings.jsx`).
7. **Gestão de Problemas ITIL v4 (Causa Raiz + Workaround + Incidentes Associados)** (`ItilProblem` + `ItilProblemTicket` + página `Problems.jsx` em `/problems`).
8. **Relatórios Agendados por Email** (`ScheduledReport` + `scheduledReportsJob.js` + execução manual "Enviar Agora" + aba `ScheduledReportsTab.jsx` em `Settings.jsx`).

## 2. Ficheiros a Criar / Alterar
- **Backend:**
  - `backend/src/modules/itsm/problemModel.js` (novo) — Modelos `ItilProblem` e `ItilProblemTicket`.
  - `backend/src/modules/itsm/scheduledReportModel.js` (novo) — Modelo `ScheduledReport`.
  - `backend/src/modules/itsm/itsmEnterpriseService.js` (novo) — Auto-migração idempotente `ensureItsmEnterpriseSchema()`, cálculo de próximo número `PRB-XXX`, cálculo de `nextRunAt` para relatórios agendados, motor de pontuação `scoreKnowledgeSuggestions(query, articles)`, validação de `businessHours` + `holidays`, e geração de HTML executivo de relatório.
  - `backend/src/modules/itsm/itsmEnterpriseController.js` (novo) — Endpoints:
    - `POST /api/tickets/bulk` (ações em massa: `assign`, `status`, `priority`, `add_tag`, `close`)
    - `GET /api/settings/business-hours` & `PUT /api/settings/business-hours`
    - CRUD `/api/itsm/problems` + `POST /api/itsm/problems/:id/tickets` & `DELETE /api/itsm/problems/:id/tickets/:ticketId`
    - CRUD `/api/itsm/scheduled-reports` + `POST /api/itsm/scheduled-reports/:id/run-now`
  - `backend/src/jobs/scheduledReportsJob.js` (novo) — Job horário para disparar relatórios devidos via `sendTenantEmail` + ligado no `server.js`.
  - `backend/src/modules/tickets/ticketController.js` & `backend/src/middleware/validate.js` — Suporte a `onBehalfOfClientUserId` e `source` em `createTicket` (apenas para agentes/admins da organização, validando `organizationId`).
  - `backend/src/modules/timeTracking/timeTrackingController.js` — Novo `getMyActiveTimer` (`GET /api/timers/my-active`).
  - `backend/src/modules/knowledge/knowledgeController.js` — Novo `suggestArticles` (`GET /api/knowledge/suggest`).
  - `backend/src/socket/index.js` — Rastreio em memória de presença/colisão de agentes por ticket (`ticketViewers`, `ticket_viewers_updated`, helper `buildCollisionSnapshot`).
  - `backend/src/jobs/slaMonitor.js` — Compatibilidade de `holidays` com strings `'YYYY-MM-DD'` e objetos `{ date, name }`.
  - `backend/src/modules/models/index.js`, `backend/src/routes/index.js`, `backend/src/server.js` — Registo de modelos, rotas, auto-migração e cron job.
- **Portal Organização (`portalOrganizaçãoTenant`):**
  - `portalOrganizaçãoTenant/src/components/GlobalTimerWidget.jsx` (novo) + integração em `Header.jsx`.
  - `portalOrganizaçãoTenant/src/components/AssistedTicketModal.jsx` (novo) + Ações em Massa & botão "Em Nome de Cliente" em `Tickets.jsx`.
  - `portalOrganizaçãoTenant/src/pages/TicketDetail.jsx` — Banner em tempo real de Colisão de Agentes (`ticket_viewers_updated` + `typing`).
  - `portalOrganizaçãoTenant/src/components/settings/BusinessHoursTab.jsx` (novo) + `ScheduledReportsTab.jsx` (novo) integrados em `Settings.jsx`.
  - `portalOrganizaçãoTenant/src/pages/Problems.jsx` (novo) + rota `/problems` em `App.jsx` e item **"Problemas (ITIL)"** em `Sidebar.jsx`.
- **Portal Cliente (`portalClientEmpresa`):**
  - `portalClientEmpresa/src/components/KbDeflectionBanner.jsx` (novo) integrado em `NewTicket.jsx` e `ServiceCatalogHierarchical.jsx`.
- **Testes Automatizados:**
  - `backend/tests/unit/wave10ItsmEnterprise.test.js` + `backend/package.json` — Testes Mocha para pontuação de deflexão KB, normalização de `businessHours`/`holidays` no `slaMonitor`, `computeNextProblemNumber`, `computeNextScheduledRun`, `buildCollisionSnapshot` (colisão Socket.IO) e validação de rotas/bulk.
  - `portalOrganizaçãoTenant/tests/wave10ItsmUi.test.js` — Testes Vitest para todos os fluxos UI da Onda 10 no Portal Organização e Portal Cliente.

## 3. Estratégia de Testes
- Executar `npm run check` (`lint:backend` + Vitest + Mocha `test:unit:fast` + Build dos 4 portais).

## 4. Checklist Atômico de Implementação
- [x] Criar modelos `problemModel.js` e `scheduledReportModel.js`, criar `itsmEnterpriseService.js` e `scheduledReportsJob.js`, e ligar em `models/index.js` e `server.js`
- [x] Implementar `itsmEnterpriseController.js`, atualizar `ticketController.js` (abertura assistida), `validate.js`, `timeTrackingController.js` (`my-active`), `knowledgeController.js` (`suggest`), `socket/index.js` (colisão), `slaMonitor.js` (feriados) e montar rotas em `routes/index.js`
- [x] Implementar no Portal Organização: `GlobalTimerWidget.jsx` (`Header.jsx`), Ações em Massa + `AssistedTicketModal.jsx` (`Tickets.jsx`), Banner de Colisão (`TicketDetail.jsx`), `BusinessHoursTab.jsx` + `ScheduledReportsTab.jsx` (`Settings.jsx`) e `Problems.jsx` (`App.jsx` + `Sidebar.jsx`)
- [x] Implementar `KbDeflectionBanner.jsx` no Portal Cliente (`NewTicket.jsx` + `ServiceCatalogHierarchical.jsx`)
- [x] Criar testes unitários (`wave10ItsmEnterprise.test.js` e `wave10ItsmUi.test.js`) e validar `npm run check` com código `0`
- [x] Versionar em `feature/wave10-itsm-enterprise`, fazer merge em `QaS` e push
