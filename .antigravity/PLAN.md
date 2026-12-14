# Plano de Implementação — Sistema de Emails Corporativos Unificado (Email Design System)

## 1. Objetivo
Padronizar, corrigir e elevar a qualidade visual, informativa e de segurança de **todos os emails enviados pelo T-Desk**, resolvendo integralmente:
- O bug do email vazio em `emailProcessor.sendTicketUpdate()` / `renderUpdateTemplate()` disparado pelo `slaMonitor.js` (que ignorava `slaWarning` e `slaViolation`, omitia o assunto do ticket, enviava link do portal errado para técnicos e não registava `ticketId`/`ticketNumber` nem corpo `text`).
- Vulnerabilidades de XSS em templates sem `escapeHtml()` (`watcherNotificationService.js`, `emailService.js`).
- Slugs crus da BD (`em_progresso`, `aguardando_cliente`, `alta`) e badges de prioridade quebrados.
- Falta de branding multi-tenant (logo, nome, cor primária, `fromName` contextual da organização), falta de preheader de inbox, falta de cartão estruturado de metadados do ticket, links de portal errados por perfil e rodapés contraditórios (*"Por favor não responda"* quando `Reply-To` está ativo).

## 2. Ficheiros a Criar / Alterar
- **Criar:**
  - `backend/src/services/emailLayoutBuilder.js` — Motor central do Email Design System (layout 100% inline-CSS compatível com Gmail/Outlook/Apple Mail, branding multi-tenant com logo/nome/cor, preheader oculto, badges coloridos de evento/estado/prioridade em PT, barra de progresso visual de SLA, cartão estruturado de metadados do ticket, bloco de destaque/mudanças `Antes → Agora`, botão CTA com fallback de URL em texto, linha `--- Responda acima desta linha ---` e rodapé contextual).
  - `backend/tests/unit/emailDesignSystem.test.js` — Suite unitária completa cobrindo `emailLayoutBuilder`, `emailProcessor.renderUpdateTemplate` (SLA Warning 75%/90%, SLA Violation, status/priority/assignee/comment), sanitização XSS, URLs por perfil, labels PT, `tenantEmailService` `fromName` contextual e novos templates (`sla_alert`, `ticket_update`).
- **Alterar:**
  - `backend/src/services/emailProcessor.js` — Corrigir e enriquecer `sendTicketUpdate()`, `renderUpdateTemplate()`, `sendAutoResponse()` e `notifyAgent()` usando `emailLayoutBuilder.js` e dados ricos do ticket/organização.
  - `backend/src/services/emailTemplateService.js` — Atualizar templates padrão (`auto_response`, `ticket_reply`, `user_not_registered`) para o novo layout profissional e adicionar templates editáveis `sla_alert` e `ticket_update` ao catálogo.
  - `backend/src/services/ticketEmailReplyService.js` — Enriquecer `sendTicketCreatedConfirmationEmail()` e `sendTicketPublicReplyEmail()` com logo, labels traduzidos de estado/prioridade, solicitante, responsável, categoria/unidade, prazo SLA, data de abertura, preheader e instrução de resposta.
  - `backend/src/services/watcherNotificationService.js` — Migrar para `emailLayoutBuilder.js`, corrigir XSS, corrigir URL (`CLIENT_PORTAL_URL` para clientes vs `ORGANIZATION_PORTAL_URL` para internos), incluir `ticketId`/`ticketNumber`, traduzir status/prioridade, adicionar branding da organização e impedir envio de emails externos de cronómetro interno para clientes.
  - `backend/src/services/emailService.js` — Substituir `baseTemplate` por `emailLayoutBuilder.js`, corrigir XSS em `sendEmailVerification`/`sendWelcomeEmail`/`sendPasswordResetEmail`, corrigir `SAAS_PORTAL_URL`, remover texto hardcoded de plano/email em `sendWelcomeEmail`, traduzir badges de prioridade PT/EN e usar rodapé coerente com `replyTo`.
  - `backend/src/modules/notifications/notificationService.js` — Migrar `sendNotificationEmail()` para `emailLayoutBuilder.js` com branding do tenant, cartão de metadados do ticket quando existir `ticketId`, preheader e rodapé coerente com `replyTo`.
  - `backend/src/jobs/autoCloseInactiveTicketsJob.js` — Migrar lembrete de inatividade e encerramento automático para `emailLayoutBuilder.js` incluindo cartão de metadados e botão CTA "Ver Ticket".
  - `backend/src/services/csatService.js` — Migrar email de pesquisa CSAT 1-clique para `emailLayoutBuilder.js` preservando os 5 botões de avaliação assinados por HMAC.
  - `backend/src/services/tenantEmailService.js` — Usar o nome da organização tenant como `fromName` amigável quando o tenant utiliza o servidor padrão da plataforma (mantendo o `fromEmail` verificado para preservar SPF/DKIM).
  - `backend/package.json` — Incluir `tests/unit/emailDesignSystem.test.js` no script `test:unit:fast`.

## 3. Estratégia de Testes
- **Backend Unit (Mocha + Chai):** `npm --prefix backend run test:unit:fast` incluindo a nova suite `emailDesignSystem.test.js` (verificando regressões de SLA vazio, XSS, URLs por portal, labels PT, barra SLA, templates e `fromName`).
- **Lint & Quality Gate:** `npm run lint:backend` e `npm run check` na raiz (builds dos 4 portais + Vitest + Mocha) garantindo exit code `0`.

## 4. Checklist Atómico
- [x] Criar `backend/src/services/emailLayoutBuilder.js` com helpers puros e testáveis.
- [x] Atualizar `backend/src/services/emailTemplateService.js` (templates modernos + `sla_alert` e `ticket_update`).
- [x] Corrigir e atualizar `backend/src/services/emailProcessor.js` (`sendTicketUpdate`, `renderUpdateTemplate`, `sendAutoResponse`, `notifyAgent`).
- [x] Atualizar `backend/src/services/ticketEmailReplyService.js`.
- [x] Corrigir e atualizar `backend/src/services/watcherNotificationService.js`.
- [x] Corrigir e atualizar `backend/src/services/emailService.js`.
- [x] Atualizar `backend/src/modules/notifications/notificationService.js`.
- [x] Atualizar `backend/src/jobs/autoCloseInactiveTicketsJob.js` e `backend/src/services/csatService.js`.
- [x] Ajustar `fromName` contextual em `backend/src/services/tenantEmailService.js`.
- [x] Criar `backend/tests/unit/emailDesignSystem.test.js` e registar em `backend/package.json`.
- [x] Executar `npm run lint:backend` e `npm run check` até 100% verde.
- [x] Versionar em branch dedicada, fazer merge em `QaS` e push.
