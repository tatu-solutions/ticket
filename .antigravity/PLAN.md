# Plano de Implementação — Onda 7: Correção dos Bugs Core de Projetos & Integração Bidirecional Tickets ↔ Projetos

## 1. Objetivo
Corrigir os 7 bugs críticos encontrados na auditoria especializada do módulo de Gestão de Projetos (código `PRJ-1000`, cálculo de progresso ponderado, Kanban `moveTask`, Gantt somente-leitura/Dark Mode, filtro de período em `status_report`, validação de `clientId` e notificações) e implementar a integração bidirecional completa **Tickets ↔ Projetos** diretamente a partir do detalhe do ticket.

## 2. Ficheiros a Criar / Alterar
- **Backend — Modelos & Relatórios de Projetos**
  - `backend/src/modules/projects/projectModel.js` — Corrigir gerador de código `PRJ-XXX` com ordenação numérica real (`computeNextProjectCode`) evitando colisão em `PRJ-1000`, e implementar `Project.prototype.recalculateProgress()`.
  - `backend/src/modules/projects/projectTaskModel.js` — Implementar cálculo ponderado real (`calculatePhaseProgress`, `calculateProjectProgress`), considerar `task.progress` e recalcular ambas as fases (`previous('phaseId')` e nova `phaseId`) em `afterUpdate`.
  - `backend/src/modules/projects/projectReportController.js` — Aplicar filtro de período (`periodStart`/`periodEnd`) em `aggregateStatusReportData` (`completedInPeriod`, `createdInPeriod`).
- **Backend — Controller & Rotas de Projetos**
  - `backend/src/modules/projects/projectController.js` —
    - `moveTask`: sincronizar `progress` e `completedAt` ao mudar `status` + persistir `orderIndex`.
    - `linkTicket`: validar consistência de `clientId` (`CLIENT_MISMATCH`).
    - `convertTicketToTask`: criar `ProjectTask` a partir de um `Ticket` e associar em `ProjectTicket`.
    - `getProjectDashboard`: incluir `hoursSummary` (horas estimadas, horas reais de tarefas e horas cronometradas nos tickets ligados via `TimeTracking`).
    - Notificação in-app + Socket.IO não-bloqueante ao atribuir tarefa (`assignedTo`).
  - `backend/src/modules/projects/projectRoutes.js` — Registar `POST /api/projects/:id/tickets/:ticketId/convert-to-task`.
- **Frontend — Portal Organização (`portalOrganizaçãoTenant`)**
  - `portalOrganizaçãoTenant/src/services/projectService.js` — Adicionar `convertTicketToTask`.
  - `portalOrganizaçãoTenant/src/pages/ProjectGantt.jsx` — Ligar `onDateChange` e `onProgressChange` gravando no backend, mover helpers fora do componente para corrigir `useMemo`, e adicionar suporte Dark Mode para `.gantt-container`.
  - `portalOrganizaçãoTenant/src/pages/ProjectKanban.jsx` — Enviar `orderIndex`, abrir `TaskDetail` ao clicar no cartão e adicionar botão **Nova Tarefa** rápido.
  - `portalOrganizaçãoTenant/src/components/TicketProjectLinker.jsx` (novo) — Widget interativo no detalhe do ticket para ver, associar, desvincular ou converter ticket em tarefa de projeto.
  - `portalOrganizaçãoTenant/src/pages/TicketDetail.jsx` — Integrar `<TicketProjectLinker />`.
- **Testes Automatizados**
  - `backend/tests/unit/wave7ProjectsCore.test.js` + `backend/package.json` — Testes Mocha para `computeNextProjectCode` (incluindo `PRJ-999 -> PRJ-1000`), `calculatePhaseProgress`, `calculateProjectProgress` (ponderação sem distorção por fases vazias) e registo da rota `convert-to-task`.
  - `portalOrganizaçãoTenant/tests/wave7ProjectsUi.test.js` — Testes Vitest verificando `onDateChange`/`onProgressChange` no Gantt, abertura de `TaskDetail` no Kanban e integração de `TicketProjectLinker` em `TicketDetail`.

## 3. Estratégia de Testes
- Executar `npm run check` (ESLint backend + Vitest + Mocha unitários + Build dos 4 portais).

## 4. Checklist Atômico de Implementação
- [x] Corrigir gerador `PRJ-XXX` e `recalculateProgress` em `projectModel.js`
- [x] Corrigir progresso ponderado + recálculo ao mover fase em `projectTaskModel.js`
- [x] Corrigir filtro de período em `projectReportController.js` (`status_report`)
- [x] Corrigir `moveTask`, validação `clientId` em `linkTicket`, adicionar `convertTicketToTask`, `hoursSummary` no dashboard e notificações em `projectController.js` + `projectRoutes.js`
- [x] Tornar `ProjectGantt.jsx` interativo (`onDateChange`/`onProgressChange` + Dark Mode) e `ProjectKanban.jsx` clicável (`TaskDetail` + Nova Tarefa + `orderIndex`)
- [x] Criar `TicketProjectLinker.jsx` e integrar em `TicketDetail.jsx` + `projectService.js`
- [x] Criar testes (`wave7ProjectsCore.test.js` e `wave7ProjectsUi.test.js`) e validar `npm run check` com código `0`
- [x] Versionar em `feature/wave7-projects-core-ticket-link`, fazer merge em `QaS` e push
