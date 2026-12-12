# Plano de Execução — Fase 2 + Fase 3 Core: Receção Híbrida (Webhook HTTPS + Multi-Tenant), Roteamento Organizacional, Anti-Loop & Threading Bidirecional

## 1. Objetivo da Tarefa
Completar o ciclo bidirecional **Email ↔ Ticket** multi-tenant do T-Desk:
1. Criar o endpoint **Inbound Webhook HTTPS** (`POST /api/webhooks/email/inbound/:orgSlug/:secret`) compatível com Resend, Brevo, Cloudflare Email Workers, Mailgun e JSON genérico — funcionando via porta `443` mesmo com IMAP bloqueado na VPS.
2. Refatorar [emailProcessor.js](file:///d:/Dev/ticket/backend/src/services/emailProcessor.js) para isolamento multi-tenant rigoroso, roteamento completo por estrutura organizacional (`Secção → Departamento → Direção` a partir de `Delivered-To`/`X-Original-To`/`To`/`Cc`), correção do regex `[#TKT-YYYYMMDD-XXXX]`, proteção anti-loop/auto-reply, validação segura de anexos, sincronização `CC → Watchers`, comentários polimórficos corretos e envio via `tenantEmailService`.
3. Implementar envio automático de **respostas públicas no portal → email ao solicitante** com **threading RFC 5322** (`Message-ID`, `In-Reply-To`, `References`) e `Reply-To` dinâmico da unidade organizacional, além de passar `organizationId` nas notificações de watchers.

## 2. Ficheiros a Criar e Alterar
- **Criar**: `backend/src/utils/emailInboundUtils.js` (parser de ticket ref, multi-destinatários, anti-loop, limpeza de citações PT/EN/ES, validação de anexos, normalizador de webhooks).
- **Criar**: `backend/src/services/ticketEmailReplyService.js` (envio de respostas públicas do portal com threading RFC 5322 e `Reply-To` por unidade).
- **Criar**: `backend/src/modules/settings/emailInboundController.js` (endpoint `POST /api/webhooks/email/inbound/:orgSlug/:secret`).
- **Criar**: `backend/tests/unit/emailInboundUtils.test.js` (suite Mocha cobrindo todas as regras puras de inbound/anti-loop/parsing).
- **Alterar**:
  - `backend/src/services/emailRouterService.js` (lookup multi-destinatário + resolução de hierarquia completa + `getTicketReplyToAddress`).
  - `backend/src/services/emailProcessor.js` (refatoração multi-tenant completa, fix de bugs reais e integração com `tenantEmailService`).
  - `backend/src/services/watcherNotificationService.js` (passar `organizationId` e `replyTo`, ignorar notas internas para watchers externos).
  - `backend/src/modules/tickets/ticketController.js` e `backend/src/modules/comments/commentController.js` (disparar email de resposta pública com threading RFC 5322).
  - `backend/src/routes/index.js` (montar rota pública autenticada por segredo `/webhooks/email/inbound/:orgSlug/:secret`).
  - `backend/package.json` (incluir `tests/unit/emailInboundUtils.test.js` em `test:unit:fast`).

## 3. Estratégia de Testes e Validação
- Executar `npm run lint:backend` (0 erros).
- Executar `npm run check` (`lint:backend` + Vitest 31 tests + Mocha com novos testes `emailInboundUtils` + builds dos 4 portais).

## 4. Checklist Atômico
- [x] Criar `emailInboundUtils.js`, `ticketEmailReplyService.js` e `emailInboundController.js`.
- [x] Atualizar `emailRouterService.js` e refatorar `emailProcessor.js`.
- [x] Integrar `watcherNotificationService.js`, `ticketController.js`, `commentController.js` e `routes/index.js`.
- [x] Criar `backend/tests/unit/emailInboundUtils.test.js` e adicionar ao `test:unit:fast`.
- [x] Executar `npm run check` (100% aprovação, exit code `0`).
- [x] Versionar em `feature/multi-tenant-email-phase2`, push e atualizar `QaS`.
