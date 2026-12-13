# Plano de Implementação — Onda 8: Motor Real de Metodologias (Alinhamento PMO)

## 1. Objetivo
Transformar o campo `methodology` (`waterfall`, `agile`, `scrum`, `kanban`, `hybrid`) num **motor real de Gestão de Projetos (PMO)** que adapta artefactos, regras de negócio, métricas, abas e visualizações no Backend e no Portal Organização — com auto-migração SQL idempotente (`IF NOT EXISTS`) no arranque do servidor para funcionar sem falhas em QaS/Produção.

## 2. Arquitetura & Ficheiros a Criar / Alterar
- **Backend — Schema Seguro + Motor PMO (`backend/src/modules/projects/`)**
  - `backend/src/modules/projects/projectSprintModel.js` (novo) — Modelo `ProjectSprint` (`id`, `projectId`, `name`, `goal`, `startDate`, `endDate`, `status: planned|active|completed`, `capacityPoints`, `velocityPoints`, `retrospectiveNotes`, `orderIndex`).
  - `backend/src/modules/projects/projectModel.js` — Adicionar `methodologyConfig` (JSONB: `wipLimits`, `columns`, `sprintDurationDays`, `allowCarryOver`), `baselineStartDate`, `baselineEndDate`, `objectives`, `scope`.
  - `backend/src/modules/projects/projectTaskModel.js` — Adicionar `taskType` (`task|story|bug|epic|milestone`), `storyPoints`, `sprintId`, `isMilestone`, `isBlocked`, `blockedReason`, `startedAt`, `parentTaskId`.
  - `backend/src/modules/projects/projectMethodologyService.js` (novo) —
    - `ensureProjectMethodologySchema()` (idempotente com `ADD COLUMN IF NOT EXISTS` e `CREATE TABLE IF NOT EXISTS project_sprints` chamado no boot do `server.js`).
    - `getMethodologyBlueprint(methodology)` — Define abas, artefactos, termos e métricas de cada metodologia (`waterfall`, `agile`, `scrum`, `kanban`, `hybrid`).
    - **Waterfall CPM**: `calculateCriticalPath(tasks, dependencies)` — Calcula caminho crítico (CPM), `earlyStart`, `earlyFinish`, `slackDays` e `isCritical` sobre o grafo de dependências!
    - **Scrum Burndown & Velocity**: `calculateSprintBurndown(sprint, tasks)` e `calculateVelocityHistory(sprints, tasks)`!
    - **Kanban Flow Metrics**: `calculateKanbanMetrics(tasks, wipLimits)` — Calcula Lead Time médio, Cycle Time médio, Throughput (últimos 7/30d), contagem de bloqueadas e violações de WIP por coluna!
  - `backend/src/modules/projects/projectMethodologyController.js` (novo) —
    - `GET /api/projects/:id/methodology-hub` — Devolve blueprint, configuração (`wipLimits`, `baseline`), métricas específicas da metodologia (Sprints + Burndown + Velocity para Scrum/Agile/Hybrid; Métricas de Fluxo + WIP para Kanban/Hybrid; Caminho Crítico + Marcos + Baseline para Waterfall/Hybrid).
    - `PUT /api/projects/:id/methodology-config` — Atualiza limites WIP, duração de sprint, objetivos/escopo e grava/congela **Baseline** (`freezeBaseline: true`).
    - `GET /api/projects/:id/sprints`, `POST /api/projects/:id/sprints`, `PUT /api/projects/:id/sprints/:sprintId`, `POST /api/projects/:id/sprints/:sprintId/start`, `POST /api/projects/:id/sprints/:sprintId/complete` (com **carry-over automático** de tarefas inacabadas para backlog ou próxima sprint!).
    - `PUT /api/projects/:id/tasks/:taskId/sprint` — Move tarefa entre Backlog e Sprint (e permite atualizar `storyPoints`, `taskType`, `isMilestone`, `isBlocked`, `blockedReason`).
  - `backend/src/modules/projects/index.js`, `projectController.js`, `projectRoutes.js`, `backend/src/modules/models/index.js`, `backend/src/server.js`:
    - Registar `ProjectSprint`, aceitar novos campos em `createTask`/`updateTask`, devolver `isCritical`, `isMilestone`, `taskType`, `storyPoints`, `isBlocked`, `blockedReason`, `sprintId` em `getTasks`/`getGanttData` (com CPM calculado no Gantt!), e chamar `ensureProjectMethodologySchema()` no boot.
- **Frontend — Portal Organização (`portalOrganizaçãoTenant`)**
  - `portalOrganizaçãoTenant/src/services/projectService.js` — Novos métodos (`getMethodologyHub`, `updateMethodologyConfig`, `getSprints`, `createSprint`, `updateSprint`, `startSprint`, `completeSprint`, `assignTaskSprint`) + constantes (`TASK_TYPES`).
  - `portalOrganizaçãoTenant/src/components/ScrumSprintBoard.jsx` (novo) — Gestão completa de **Sprints & Product Backlog**, Story Points, Iniciar/Concluir Sprint com carry-over, gráfico **Burndown** e **Velocity** (usando SVG limpo/responsivo sem dependências extras).
  - `portalOrganizaçãoTenant/src/components/WaterfallGovernancePanel.jsx` (novo) — Gestão de **Marcos (Milestones)**, **Baseline** (congelar e comparar desvio em dias), **Caminho Crítico (CPM)** e **Termo de Abertura (Objetivos & Escopo)**.
  - `portalOrganizaçãoTenant/src/pages/ProjectDetail.jsx` — **Abas 100% dinâmicas por metodologia**:
    - `waterfall`: Visão Geral · WBS / Fases & Tarefas · Marcos, Baseline & CPM · Stakeholders · Tickets
    - `scrum` / `agile`: Visão Geral · Sprints & Backlog · Fases / Épicos · Stakeholders · Tickets
    - `kanban`: Visão Geral · Fluxo & Métricas WIP (com acesso direto ao Quadro) · Tarefas · Stakeholders · Tickets
    - `hybrid`: Visão Geral · Macro-Fases & Marcos/CPM · Sprints & Backlog · Stakeholders · Tickets
  - `portalOrganizaçãoTenant/src/pages/ProjectKanban.jsx` — **Limites WIP configuráveis por coluna** (badge `atual/limite` com alerta visual vermelho quando excedido), **Swimlanes** (nenhuma / por responsável / por prioridade), **Flag de Bloqueio (`isBlocked`)** nos cartões, e barra de **Lead Time / Cycle Time / Throughput**.
  - `portalOrganizaçãoTenant/src/pages/ProjectGantt.jsx` — Suporte a **Marcos (type: 'milestone')**, destaque de **Caminho Crítico (CPM)** com toggle "Destacar Caminho Crítico", e badge de desvio vs **Baseline**.
- **Testes Automatizados**
  - `backend/tests/unit/wave8MethodologyEngine.test.js` + `backend/package.json` — Testes Mocha para `getMethodologyBlueprint`, `calculateCriticalPath` (CPM + folgas), `calculateSprintBurndown`, `calculateVelocityHistory` e `calculateKanbanMetrics` (Lead Time, Cycle Time, violações WIP).
  - `portalOrganizaçãoTenant/tests/wave8MethodologyUi.test.js` — Testes Vitest verificando adaptação dinâmica de abas por metodologia em `ProjectDetail`, `ScrumSprintBoard`, `WaterfallGovernancePanel`, WIP/Swimlanes em `ProjectKanban` e CPM/Milestones em `ProjectGantt`.

## 3. Estratégia de Testes
- Executar `npm run check` (ESLint backend + Vitest + Mocha unitários + Build dos 4 portais).

## 4. Checklist Atômico de Implementação
- [x] Criar `projectSprintModel.js`, estender `projectModel.js` e `projectTaskModel.js`, e registar em `projects/index.js` e `models/index.js`
- [x] Criar `projectMethodologyService.js` (auto-migração segura, blueprint, CPM, Burndown, Velocity, métricas Kanban) e ligar no `server.js`
- [x] Criar `projectMethodologyController.js`, atualizar `projectController.js` (`getGanttData` com CPM + novos campos em tasks) e montar rotas em `projectRoutes.js`
- [x] Atualizar `projectService.js` e criar `ScrumSprintBoard.jsx` + `WaterfallGovernancePanel.jsx`
- [x] Adaptar `ProjectDetail.jsx` (abas dinâmicas por metodologia), `ProjectKanban.jsx` (WIP + Swimlanes + Bloqueio + Lead/Cycle Time) e `ProjectGantt.jsx` (CPM + Marcos + Baseline)
- [x] Criar testes (`wave8MethodologyEngine.test.js` e `wave8MethodologyUi.test.js`) e validar `npm run check` com código `0`
- [x] Versionar em `feature/wave8-pmo-methodology-engine`, fazer merge em `QaS` e push
