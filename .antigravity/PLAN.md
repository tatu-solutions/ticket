# Plano de Correção Urgente — Flood de Emails (Loop no SLA Monitor + Purga da Fila de Retry)

## 1. Diagnóstico & Objetivo
Após a abertura das portas SMTP/IMAP na VPS, duas causas provocaram envio contínuo de emails antigos/repetidos:
1. **Bug crítico de loop infinito no `slaMonitor.js`:**
   - O `slaMonitor` tentava ler/gravar `ticket.slaResponseStatus` e `ticket.slaResolutionStatus`, que **não existem** no `Ticket` model (`ticketModel.js`), fazendo o Sequelize descartar o `update` silenciosamente — e mesmo se existissem, a cadeia `if / else if` alternava `violated ↔ critical` a cada 5 minutos, disparando emails de violação/aviso de SLA em loop infinito para todos os tickets abertos com SLA vencido.
2. **Fila de retry automático acumulada (`email_logs` + `emailRetryJob.js`):**
   - Enquanto as portas SMTP estavam bloqueadas, dezenas/centenas de emails falhados ficaram em `email_logs` (`direction='outbound'`, `status='failed'`, `retry_count < 3`) das últimas 24h e começaram a ser descarregados em lotes de 10 a cada 5 minutos.

Este plano corrige definitivamente o bug do `slaMonitor.js` (persistindo estado de SLA em `ticket.metadata.slaState` + `slaBreached` com progressão estritamente monotónica) e implementa a funcionalidade **"Limpar Fila de Reenvio"** no Backend, Portal Organização e Backoffice.

## 2. Ficheiros a Criar / Alterar
- **Backend:**
  - `backend/src/jobs/slaMonitor.js` — Exportar e usar `resolveNextSlaAlertStage(percentageElapsed, currentStatus)` (monotónico: `ok < attention < warning < critical < violated`), ler/persistir estado de SLA em `ticket.metadata.slaState` e `slaBreached` (com `silent: true`).
  - `backend/src/services/emailLogService.js` — Adicionar `purgeFailedEmailRetryQueue({ organizationId, isProvider })` que marca emails `outbound` falhados como `status: 'cancelled'` e `retryCount: 99`, removendo-os imediatamente da fila automática.
  - `backend/src/modules/settings/settingsController.js` — Adicionar `purgeProviderEmailQueue`, `purgeTenantEmailQueue` e `purgeOrganizationEmailQueue`.
  - `backend/src/routes/index.js` & `backend/src/routes/providerRoutes.js` — Registar `POST /api/settings/email/logs/purge-queue`, `POST /api/provider/settings/email/logs/purge-queue` e `POST /api/provider/tenants/:id/email-logs/purge-queue`.
- **Frontends:**
  - `portalOrganizaçãoTenant/src/components/settings/EmailLogsDnsTab.jsx` — Botão **"Limpar Fila de Reenvio"** + badge `cancelled`.
  - `portalBackofficeSis/src/services/dashboardService.js`, `EmailSettings.jsx`, `EmailConfigForm.jsx`, `EmailObservabilityPanel.jsx` — Botão **"Limpar Fila de Reenvio"** no Backoffice.
- **Testes Automatizados:**
  - `backend/tests/unit/emailQueueAndSlaFloodFix.test.js` + `backend/package.json` — Testes Mocha para `resolveNextSlaAlertStage` (sem regressão nem loop `violated ↔ critical`), elegibilidade de retry após purga (`cancelled`) e registo de rotas.

## 3. Estratégia de Testes
- Executar `npm run check` (`lint:backend` + Vitest + Mocha `test:unit:fast` + Build dos 4 portais).

## 4. Checklist Atômico de Implementação
- [x] Corrigir `slaMonitor.js` (progressão monotónica + persistência real em `ticket.metadata.slaState` & `slaBreached`)
- [x] Implementar `purgeFailedEmailRetryQueue` em `emailLogService.js`, controllers em `settingsController.js` e rotas em `routes/index.js` e `providerRoutes.js`
- [x] Adicionar botão "Limpar Fila de Reenvio" no Portal Organização (`EmailLogsDnsTab.jsx`) e no Backoffice (`EmailObservabilityPanel.jsx`, `EmailConfigForm.jsx`, `EmailSettings.jsx`, `dashboardService.js`)
- [x] Criar testes unitários (`emailQueueAndSlaFloodFix.test.js`) e validar `npm run check` com código `0`
- [x] Versionar em `fix/email-queue-purge-and-sla-loop`, fazer merge em `QaS` e push
