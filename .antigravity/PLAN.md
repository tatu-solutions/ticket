# Plano de Implementação — Onda 12: Gestão de Mudanças / RFC (ITIL v4) com Aprovação CAB, Plano de Rollback & Janela de Manutenção

## 1. Objetivo
Completar a tríade ITIL v4 do T-Desk (Incidentes + Problemas + **Mudanças / RFC**) com governança corporativa real:
- **Tipos ITIL v4:** `standard` (Padrão pré-aprovada), `normal` (Aprovação CAB obrigatória) e `emergency` (eCAB acelerada).
- **Fluxo de Estados:** `draft` → `submitted` → `cab_review` → `approved` → `scheduled` → `in_progress` → `completed` / `rolled_back` / `rejected` / `cancelled`.
- **Motor de Risco & Governança:** cálculo objetivo de risco (`low`/`medium`/`high`/`critical`), exigência de **Plano de Implementação** e **Plano de Rollback** antes de submeter/aprovar mudanças normais/emergência, e **deteção automática de conflito de janelas de manutenção**.
- **Comité CAB (Change Advisory Board):** designação de aprovadores, votação (`approved` / `rejected` com parecer), cálculo automático de quórum (`cabApprovalsRequired`) e histórico de decisões.
- **Rastreabilidade & Calendário FSC:** associação de RFCs (`CHG-XXX`) a Tickets/Incidentes e Problemas ITIL (`PRB-XXX`), botão rápido **"Criar RFC"** a partir de um Problema, e **Forward Schedule of Changes (FSC)** com exportação `.ics` das janelas de manutenção.

## 2. Ficheiros a Criar / Alterar
- **Backend (`backend/src/modules/itsm/`):**
  - `backend/src/modules/itsm/changeModel.js` (novo) — Modelos `ItilChange`, `ItilChangeApproval` e `ItilChangeLink`.
  - `backend/src/modules/itsm/changeService.js` (novo) —
    - `ensureChangeManagementSchema()` (auto-migração SQL idempotente `CREATE TABLE IF NOT EXISTS` ligada no boot do `server.js`).
    - `computeNextChangeNumber(existingNumbers)` (`CHG-001`, sem colisão após `CHG-999`).
    - `calculateChangeRiskAssessment({ impact, urgency, changeType, hasDowntime, rollbackTested })` (score e nível de risco ITIL).
    - `validateChangeSubmission(change)` (exige plano de implementação + plano de rollback + janela válida para `normal`/`emergency`).
    - `detectMaintenanceWindowConflicts(candidate, existingChanges)` (deteta sobreposição de janelas de manutenção ativas).
    - `evaluateCabConsensus(approvals, requiredCount)` (`approved | rejected | pending`).
    - `generateChangesIcs(changes, organizationName)` (export RFC 5545 do Forward Schedule of Changes).
  - `backend/src/modules/itsm/changeController.js` (novo) —
    - `GET /api/itsm/changes` (lista com filtros, resumo KPI e conflitos)
    - `GET /api/itsm/changes/fsc.ics` (export `.ics` das janelas de manutenção agendadas)
    - `GET /api/itsm/changes/:id` (detalhe completo com aprovações CAB, links e deteção de conflito)
    - `POST /api/itsm/changes` (criar RFC + opcionalmente convidar aprovadores CAB e ligar a tickets/problemas)
    - `PUT /api/itsm/changes/:id` (editar RFC)
    - `DELETE /api/itsm/changes/:id` (remover rascunho/cancelada)
    - `POST /api/itsm/changes/:id/transition` (transitar estado com guardas ITIL + validação de rollback/aprovação CAB + registo `actualStartAt`/`actualEndAt`/`postImplementationReview`)
    - `POST /api/itsm/changes/:id/cab/vote` (registo de voto CAB `approved`/`rejected` + parecer + transição automática ao atingir quórum)
    - `POST /api/itsm/changes/:id/cab/members` (adicionar aprovador CAB)
    - `POST /api/itsm/changes/:id/links` & `DELETE /api/itsm/changes/:id/links/:linkId` (ligar/desligar Tickets e Problemas ITIL)
  - `backend/src/modules/models/index.js` — Registar `ItilChange`, `ItilChangeApproval`, `ItilChangeLink` e associações.
  - `backend/src/routes/index.js` — Montar rotas `/api/itsm/changes*` com RBAC (`itsmAgentRoles` / `itsmAdminRoles`) e `auditLog`.
  - `backend/src/server.js` — Executar `ensureChangeManagementSchema()` no arranque.
- **Portal Organização (`portalOrganizaçãoTenant`):**
  - `portalOrganizaçãoTenant/src/pages/Changes.jsx` (novo) — Gestão completa de Mudanças / RFC:
    - KPIs (Total, Aguardando CAB, Agendadas, Concluídas, Rollback) + alertas de conflito de janela.
    - Alternador de vista: **Lista de RFCs** | **Calendário de Manutenção (FSC)** + botão **Exportar FSC (.ics)**.
    - Modal de criação/edição completo (Tipo ITIL, Risco/Impacto/Downtime, Plano de Implementação, Plano de Rollback + flag "Rollback Testado", Janela de Manutenção Início/Fim, Quórum CAB & seleção de aprovadores CAB).
    - Painel/Modal de detalhe com **Aprovação CAB (Aprovar / Rejeitar com parecer)**, transições guiadas do ciclo de vida (`Submeter ao CAB` → `Agendar` → `Iniciar Execução` → `Concluir` / `Executar Rollback`), **Revisão Pós-Implementação (PIR)** e ligações a Incidentes/Problemas.
  - `portalOrganizaçãoTenant/src/pages/Problems.jsx` — Botão rápido **"Criar Mudança (RFC)"** num Problema que pré-preenche a RFC ligada ao Problema!
  - `portalOrganizaçãoTenant/src/App.jsx` & `portalOrganizaçãoTenant/src/components/Sidebar.jsx` — Registar rota `/changes` e item **"Mudanças / RFC"** no menu lateral (e no `CommandPalette.jsx`!).
- **Testes Automatizados:**
  - `backend/tests/unit/wave12ChangeManagement.test.js` + `backend/package.json` — Testes Mocha para `computeNextChangeNumber`, `calculateChangeRiskAssessment`, `validateChangeSubmission`, `detectMaintenanceWindowConflicts`, `evaluateCabConsensus`, `generateChangesIcs` e registo de rotas.
  - `portalOrganizaçãoTenant/tests/wave12ChangeManagementUi.test.js` — Testes Vitest verificando `Changes.jsx`, integração em `App.jsx`, `Sidebar.jsx`, `CommandPalette.jsx` e ligação em `Problems.jsx`.

## 3. Estratégia de Testes
- Executar `npm run check` (`lint:backend` + Vitest + Mocha `test:unit:fast` + Build dos 4 portais).

## 4. Checklist Atômico de Implementação
- [x] Criar `changeModel.js`, `changeService.js` e `changeController.js` no backend
- [x] Registar modelos em `models/index.js`, montar rotas em `routes/index.js` e ligar `ensureChangeManagementSchema()` em `server.js`
- [x] Criar página `Changes.jsx` (RFCs, Risco, Rollback, Votação CAB, Janelas de Manutenção FSC + `.ics`)
- [x] Integrar `/changes` em `App.jsx`, `Sidebar.jsx`, `CommandPalette.jsx` e botão "Criar RFC" em `Problems.jsx`
- [x] Criar testes unitários (`wave12ChangeManagement.test.js` e `wave12ChangeManagementUi.test.js`) e validar `npm run check` com código `0`
- [x] Versionar em `feature/wave12-itil-change-management`, fazer merge em `QaS` e push
