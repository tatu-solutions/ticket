# Plano de Execução — Pacote 2: Anexos Outbound (SMTP/Resend/Brevo), Fila Automática de Retry (`EmailLog`), Threading desde Criação no Portal e Editor de Templates no Backoffice

## 1. Objetivo da Tarefa
Completar os 4 recursos do Pacote 2 de excelência no fluxo Email ↔ Ticket:
1. **Anexos na Direção Portal → Email (Outbound)**:
   - Suportar `attachments` no envio via **Resend**, **Brevo** e **SMTP** em `tenantEmailService.js` (conversão segura de Buffer/path para Base64 nas APIs HTTPS).
   - Em `ticketEmailReplyService.js`, carregar anexos ligados ao comentário (`Attachment` por `commentId`), respeitando limite seguro total (10 MB) e anexá-los ao email enviado ao solicitante.
2. **Fila Automática de Retry para `EmailLog` Falhados**:
   - Criar `backend/src/jobs/emailRetryJob.js` (cron a cada 5 min) com backoff progressivo (5 min → 15 min → 30 min, máximo 3 tentativas nas últimas 24h) integrado no boot em `backend/src/server.js`.
3. **Confirmação de Abertura de Ticket pelo Portal com Threading RFC 5322**:
   - Criar `sendTicketCreatedConfirmationEmail` em `ticketEmailReplyService.js` usando template `auto_response` multi-tenant, `Message-ID` e `Reply-To` da unidade organizacional.
   - Integrar em `ticketController.createTicket` (desativando email duplicado do criador em `notificationService.notifyTicketCreated` mas preservando sino + WebSocket).
4. **Editor de Templates de Email no Portal Backoffice (Provider + Tenants)**:
   - Expor `GET/PUT /api/provider/settings/email/templates`, `GET/PUT /api/provider/tenants/:id/email-templates` e aliases `/api/organizations/:id/email-templates`.
   - Criar `portalBackofficeSis/src/components/settings/EmailTemplatesPanel.jsx` e ligar como sub-aba **"Templates de Email"** em `EmailConfigForm.jsx`, `EmailSettings.jsx` e `OrganizationDetail.jsx`.

## 2. Ficheiros a Criar e Alterar
- **Criar**:
  - `backend/src/jobs/emailRetryJob.js`
  - `backend/tests/unit/package2Features.test.js`
  - `portalBackofficeSis/src/components/settings/EmailTemplatesPanel.jsx`
- **Alterar**:
  - `backend/src/services/tenantEmailService.js` (formatador de anexos para Resend/Brevo + SMTP)
  - `backend/src/services/ticketEmailReplyService.js` (anexos outbound no reply + `sendTicketCreatedConfirmationEmail` com threading)
  - `backend/src/modules/notifications/notificationService.js` (`sendEmail: false` para confirmação in-app do criador em `notifyTicketCreated` para evitar duplicado)
  - `backend/src/modules/tickets/ticketController.js` (chamar `sendTicketCreatedConfirmationEmail` assíncrono em `createTicket`)
  - `backend/src/server.js` (iniciar `startEmailRetryJob()` no boot)
  - `backend/src/modules/settings/settingsController.js`, `backend/src/routes/providerRoutes.js`, `backend/src/routes/index.js` (endpoints de templates no Backoffice)
  - `backend/package.json` (incluir `tests/unit/package2Features.test.js` em `test:unit:fast`)
  - `portalBackofficeSis/src/services/dashboardService.js`, `portalBackofficeSis/src/services/organizationService.js`, `portalBackofficeSis/src/components/settings/EmailConfigForm.jsx`, `portalBackofficeSis/src/pages/Settings/EmailSettings.jsx`, `portalBackofficeSis/src/pages/Organizations/OrganizationDetail.jsx`

## 3. Estratégia de Testes e Validação
- Suite Mocha `package2Features.test.js` cobrindo conversão de anexos para Resend/Brevo/SMTP e regras de elegibilidade/backoff do `emailRetryJob`.
- Suite completa `npm run check` (`lint:backend` + Vitest + Mocha + builds dos 4 portais).

## 4. Checklist Atômico
- [x] Adicionar suporte a anexos em `tenantEmailService.js` (Resend, Brevo, SMTP) e `ticketEmailReplyService.js`.
- [x] Adicionar `sendTicketCreatedConfirmationEmail` e ligar em `ticketController.js` + `notificationService.js`.
- [x] Criar `backend/src/jobs/emailRetryJob.js` e iniciar no `backend/src/server.js`.
- [x] Adicionar endpoints e UI do editor de templates no Portal Backoffice (Provider + Tenants).
- [x] Criar `backend/tests/unit/package2Features.test.js` e registar em `backend/package.json`.
- [x] Executar `npm run check` até exit code `0`.
- [x] Versionar em `feature/email-pack2-attachments-retry-templates`, push e atualizar `QaS`.
