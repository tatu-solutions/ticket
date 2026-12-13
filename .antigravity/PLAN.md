# Plano de Implementação — Onda 9: Governança PMO, Calendário, Recursos & Visão do Cliente

## 1. Objetivo
Elevar o módulo de Gestão de Projetos do T-Desk a um nível de **Governança PMO Enterprise** e dar transparência controlada aos clientes B2B através de:
1. **RAID Log** (Riscos, Problemas, Premissas, Dependências e Decisões com matriz visual Probabilidade × Impacto 5×5).
2. **Orçamento & Earned Value Management (Budget / EVM)** ligando orçamento previsto (`BAC`), custo/hora, despesas e horas reais (tarefas + `TimeTracking` de tickets) para calcular `PV`, `EV`, `AC`, `SPI`, `CPI`, `CV`, `SV` e `EAC`.
3. **Calendário de Projetos & Export `.ics` (RFC 5545)** para importar marcos, sprints e entregas em Outlook / Google Calendar / Apple Calendar.
4. **Workload / Carga por Recurso** (no projeto e no portfólio global da organização) com previsão de capacidade semanal e alerta de sobrecarga.
5. **Aba Read-Only "Meus Projetos" no Portal Cliente (`portalClientEmpresa`)** isolada estritamente por `organizationId` + `clientId`, sem vazar dados internos (custos/orçamento/notas internas).

## 2. Ficheiros a Criar / Alterar
- **Backend (`backend/src/modules/projects/` & rotas/boot):**
  - `backend/src/modules/projects/projectRaidModel.js` (novo) — Modelo `ProjectRaidItem`.
  - `backend/src/modules/projects/projectExpenseModel.js` (novo) — Modelo `ProjectExpense`.
  - `backend/src/modules/projects/projectModel.js` — Adicionar `budgetPlanned`, `budgetCurrency`, `hourlyRate`.
  - `backend/src/modules/projects/index.js` & `backend/src/modules/models/index.js` — Exportar e associar `ProjectRaidItem` e `ProjectExpense` (e associação `Project.belongsTo(Client)` se ausente).
  - `backend/src/modules/projects/projectGovernanceService.js` (novo) —
    - `ensureProjectGovernanceSchema()` (SQL idempotente `IF NOT EXISTS` chamado no arranque do `server.js`).
    - `calculateRaidSummary(items)` (matriz 5×5 Probabilidade × Impacto e bandas de exposição).
    - `calculateProjectEvm({ project, tasks, expenses, ticketTrackedHours })` (`BAC`, `PV`, `EV`, `AC`, `SPI`, `CPI`, `CV`, `SV`, `EAC`, `VAC`, `health`).
    - `generateIcsCalendar({ calendarName, events })` (export RFC 5545 com escape seguro).
    - `calculateResourceWorkload({ tasks, users, weeklyCapacityHours })` (carga, sobrecarga >100%, tarefas em atraso/bloqueadas e projeção 4 semanas).
  - `backend/src/modules/projects/projectGovernanceController.js` (novo) — Endpoints internos de RAID, Orçamento/Despesas/EVM, Calendário JSON + `.ics`, e Workload (projeto + portfólio).
  - `backend/src/modules/projects/clientProjectController.js` (novo) — Endpoints read-only para clientes (`GET /api/client/projects`, `GET /api/client/projects/:id`, `GET /api/client/projects/:id/calendar.ics`) com isolamento rigoroso `organizationId + clientId` e sanitização de dados internos.
  - `backend/src/modules/projects/projectRoutes.js` — Registar rotas `/portfolio/workload` (antes de `/:id`), `/:id/raid*`, `/:id/budget`, `/:id/expenses*`, `/:id/calendar`, `/:id/calendar.ics`, `/:id/workload`.
  - `backend/src/routes/index.js` — Registar `/client/projects`, `/client/projects/:id`, `/client/projects/:id/calendar.ics`.
  - `backend/src/server.js` — Executar `ensureProjectGovernanceSchema()` no boot.
- **Portal Organização (`portalOrganizaçãoTenant`):**
  - `portalOrganizaçãoTenant/src/services/projectService.js` — Novos métodos de API (RAID, Budget/EVM, Expenses, Calendar/ICS, Workload projeto & portfólio) + constantes (`RAID_TYPES`, `RAID_STATUSES`, `EXPENSE_CATEGORIES`).
  - `portalOrganizaçãoTenant/src/components/ProjectRaidLog.jsx` (novo) — Matriz 5×5 + gestão CRUD de Riscos, Problemas, Premissas, Dependências e Decisões.
  - `portalOrganizaçãoTenant/src/components/ProjectBudgetEvm.jsx` (novo) — Configuração de orçamento, indicadores EVM (`SPI`, `CPI`, `BAC`, `EV`, `AC`, `EAC`) e registo de despesas.
  - `portalOrganizaçãoTenant/src/components/ProjectCalendarView.jsx` (novo) — Calendário mensal interativo + botão de download `.ics`.
  - `portalOrganizaçãoTenant/src/components/ProjectWorkloadView.jsx` (novo) — Mapa de carga por recurso com barras de utilização, alertas de sobrecarga e filtros.
  - `portalOrganizaçãoTenant/src/pages/ProjectDetail.jsx` — Integrar abas **RAID**, **Orçamento / EVM**, **Calendário** e **Recursos** (com navegação responsiva `overflow-x-auto`).
  - `portalOrganizaçãoTenant/src/pages/Projects.jsx` — Botão/modal **Carga da Equipa (Portfólio)** consultando `GET /api/projects/portfolio/workload`.
- **Portal Cliente (`portalClientEmpresa`):**
  - `portalClientEmpresa/src/services/clientProjectService.js` (novo) — Consumo das rotas `/client/projects*` + download `.ics`.
  - `portalClientEmpresa/src/pages/MyProjects.jsx` (novo) — Listagem read-only dos projetos associados ao cliente com barras de progresso, metodologia, estado e marcos.
  - `portalClientEmpresa/src/pages/MyProjectDetail.jsx` (novo) — Detalhe read-only (fases, marcos, riscos/decisões visíveis ao cliente, tickets associados e export `.ics`).
  - `portalClientEmpresa/src/App.jsx` & `portalClientEmpresa/src/components/Sidebar.jsx` — Registar rotas `/my-projects` e `/my-projects/:id` e link **"Meus Projetos"** no menu lateral.
- **Testes Automatizados:**
  - `backend/tests/unit/wave9PmoGovernance.test.js` + `backend/package.json` — Testes Mocha para RAID matrix, EVM (`SPI`/`CPI`/`EAC`), geração RFC 5545 `.ics`, Workload & sobrecarga, e guardas de isolamento do `clientProjectController`.
  - `portalOrganizaçãoTenant/tests/wave9PmoGovernanceUi.test.js` — Testes Vitest para integração dos componentes PMO no Portal Organização e páginas do Portal Cliente.

## 3. Estratégia de Testes
- Executar `npm run check` (`lint:backend` + Vitest + Mocha `test:unit:fast` + Build dos 4 portais).

## 4. Checklist Atômico de Implementação
- [x] Criar modelos `projectRaidModel.js` e `projectExpenseModel.js`, estender `projectModel.js` e registar associações em `projects/index.js` e `models/index.js`
- [x] Criar `projectGovernanceService.js` (auto-migração segura, RAID matrix, EVM, gerador `.ics`, Workload) e ligar `ensureProjectGovernanceSchema()` em `server.js`
- [x] Criar `projectGovernanceController.js` e `clientProjectController.js`, e montar todas as rotas em `projectRoutes.js` e `routes/index.js`
- [x] Atualizar `projectService.js` e criar os componentes PMO (`ProjectRaidLog.jsx`, `ProjectBudgetEvm.jsx`, `ProjectCalendarView.jsx`, `ProjectWorkloadView.jsx`) integrando em `ProjectDetail.jsx` e `Projects.jsx`
- [x] Implementar a vista read-only "Meus Projetos" no Portal Cliente (`clientProjectService.js`, `MyProjects.jsx`, `MyProjectDetail.jsx`, `App.jsx`, `Sidebar.jsx`)
- [x] Criar testes unitários (`wave9PmoGovernance.test.js` e `wave9PmoGovernanceUi.test.js`) e validar `npm run check` com código `0`
- [x] Versionar em `feature/wave9-pmo-governance-client-portal`, fazer merge em `QaS` e push
