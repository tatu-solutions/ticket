# Plano de Execução — Pacote 3: CSAT 1-Clique por Email, Auto-Fecho de Tickets Inativos, SLA em Horário Comercial Multi-Tenant e Regras de Triagem

## 1. Objetivo da Tarefa
Implementar o conjunto de automações profissionais de Helpdesk multi-tenant com zero migrações SQL destrutivas:
1. **Inquérito CSAT de 1 Clique por Email (`csatService.js` + `csatController.js`)**:
   - Ao marcar ticket como `resolvido`, enviar email multi-tenant com 5 botões assinados via HMAC (`1★` a `5★`).
   - Rota pública `GET /api/public/csat/:ticketId` regista a avaliação imediatamente em `ticket.metadata.csat` e exibe página de confirmação com campo opcional de comentário (`POST /api/public/csat/:ticketId`).
   - Endpoint `GET /api/settings/email/csat-stats` retorna métricas CSAT da organização.
2. **Fecho Automático de Tickets Inativos (`autoCloseInactiveTicketsJob.js`)**:
   - Envia lembrete automático após `inactivityReminderDays` (default 3 dias) em `aguardando_cliente`.
   - Encerra automaticamente após `autoCloseDays` (default 7 dias) enviando notificação com instrução de reabertura.
3. **SLA em Horário Comercial Multi-Tenant + Pausa em `aguardando_cliente` (`slaMonitor.js`)**:
   - Pausar relógio de SLA em `aguardando_cliente`.
   - Corrigir lookup de `org-admin` para `OrganizationUser` (em vez da tabela legada `User`).
   - Respeitar `Organization.settings.businessHours` por tenant em `calculateBusinessHours`.
4. **Regras Automáticas de Triagem de Emails (`emailTriageService.js` + UI no Portal Organização)**:
   - Avaliar regras por palavras-chave no assunto/corpo ou domínio do remetente para definir prioridade, tags e unidade organizacional em `emailProcessor.createTicketFromEmail`.
   - Nova aba **Automação & CSAT** em `portalOrganizaçãoTenant/src/pages/Settings.jsx` (regras de triagem + resumo CSAT + config de auto-fecho/CSAT).

## 2. Ficheiros a Criar e Alterar
- **Criar**:
  - `backend/src/services/csatService.js`
  - `backend/src/modules/settings/csatController.js`
  - `backend/src/jobs/autoCloseInactiveTicketsJob.js`
  - `backend/src/services/emailTriageService.js`
  - `backend/tests/unit/package3Helpdesk.test.js`
  - `portalOrganizaçãoTenant/src/components/settings/EmailAutomationTab.jsx`
- **Alterar**:
  - `backend/src/services/tenantEmailService.js` (novos campos default: `csatEnabled`, `autoCloseEnabled`, `inactivityReminderDays`, `autoCloseDays`)
  - `backend/src/services/emailProcessor.js` (aplicar `evaluateTriageRules` em `createTicketFromEmail`)
  - `backend/src/modules/tickets/ticketController.js` (disparar `sendCsatSurveyEmail` ao resolver ticket)
  - `backend/src/jobs/slaMonitor.js` (pausar em `aguardando_cliente`, usar `OrganizationUser`, suportar `businessHours` por org)
  - `backend/src/server.js` (iniciar `startAutoCloseInactiveTicketsJob()`)
  - `backend/src/modules/settings/settingsController.js` & `backend/src/routes/index.js` (rotas públicas CSAT + `csat-stats` + `triage-rules`)
  - `backend/package.json` (incluir `tests/unit/package3Helpdesk.test.js` em `test:unit:fast`)
  - `portalOrganizaçãoTenant/src/pages/Settings.jsx` (adicionar 5.ª aba **Automação & CSAT**)

## 3. Estratégia de Testes e Validação
- Suite Mocha `package3Helpdesk.test.js` cobrindo:
  - Assinatura/verificação HMAC do token CSAT (`signCsatToken` / `verifyCsatToken`) e cálculo de estatísticas CSAT.
  - Decisão de lembrete/fecho automático por inatividade (`evaluateTicketInactivity`).
  - Motor de regras de triagem (`evaluateTriageRules`: assunto, corpo, domínio, prioridade, tags, unidade).
- Suite completa `npm run check` (`lint:backend` + Vitest + Mocha + 4 portal builds).

## 4. Checklist Atômico
- [x] Criar `csatService.js`, `csatController.js`, `autoCloseInactiveTicketsJob.js` e `emailTriageService.js`.
- [x] Integrar CSAT, triagem, auto-fecho e melhorias de SLA em `tenantEmailService.js`, `emailProcessor.js`, `ticketController.js`, `slaMonitor.js`, `server.js`, `settingsController.js` e `routes/index.js`.
- [x] Criar `EmailAutomationTab.jsx` e integrar em `portalOrganizaçãoTenant/src/pages/Settings.jsx`.
- [x] Criar `backend/tests/unit/package3Helpdesk.test.js` e registar em `backend/package.json`.
- [x] Executar `npm run check` até exit code `0`.
- [x] Versionar em `feature/helpdesk-pack3-csat-autoclose-triage`, push e atualizar `QaS`.
