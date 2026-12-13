# Plano de Execução — Pacote 1: Correções Críticas de Email Multi-Tenant, Segurança HTML, Redis IPv4, Rate-Limit CPU Overflow e Contagem de Utilizadores

## 1. Objetivo da Tarefa
Corrigir todos os 5 bugs críticos identificados na auditoria do código e nos logs reais da VPS:
1. **Notificações Multi-Tenant (`notificationService.js`)**: passar `organizationId` e `replyTo` da unidade organizacional em `sendNotificationEmail`, usar o portal correto por tipo de destinatário (`ORGANIZATION_PORTAL_URL` vs `CLIENT_PORTAL_URL`), evitar email duplicado ao cliente em respostas públicas de agentes (já enviadas com threading RFC 5322 por `ticketEmailReplyService.js`) e adicionar `X-TDesk-Auto-Generated: 'true'`.
2. **Email Service Legado (`emailService.js`)**: passar `organizationId`, `replyTo` da unidade organizacional, `ticketId`/`ticketNumber`, URLs de produção corretas (em vez de `localhost:3001`/`5173`) e escape HTML em todas as funções de notificação.
3. **Segurança HTML (Escape XSS/Layout)**: criar helper `escapeHtml` (em `emailInboundUtils.js`) e aplicá-lo ao conteúdo dinâmico em `ticketEmailReplyService.js`, `emailProcessor.js`, `notificationService.js` e `emailService.js`.
4. **Redis IPv4 + Backoff (`config/redis.js`)**: usar `127.0.0.1` por padrão (em vez de `localhost` que resolve para `::1` no Node 18+), adicionar `reconnectStrategy` com backoff controlado e deduplicação de logs de erro.
5. **`TimeoutOverflowWarning: 1e+21` + `trust proxy` (`app.js`) & Contagem de Utilizadores (`subscriptionController.js`)**:
   - Limitar `RATE_LIMIT_WINDOW_MS` com clamp seguro (`60s` a `24h`, nunca acima do limite de 32 bits do Node), configurar `app.set('trust proxy', 1)` para Nginx e isentar `/webhooks/` do rate limiter de IP.
   - Corrigir `getCurrentOrganizationSubscription` em `subscriptionController.js` para contar `OrganizationUser` (e não a tabela legada `User`), resolvendo o `usage.users: 0`.

## 2. Ficheiros a Criar e Alterar
- **Alterar**:
  - `backend/src/utils/emailInboundUtils.js` (adicionar `escapeHtml` e `formatSafeHtmlText`)
  - `backend/src/services/ticketEmailReplyService.js` (escapar HTML de `comment.content`, `subject`, `requester.name`, `authorName`)
  - `backend/src/services/emailProcessor.js` (escapar HTML em `notifyAgent` e `renderUpdateTemplate`)
  - `backend/src/modules/notifications/notificationService.js` (passar `organizationId`, URL correta por `recipientType`, escapar HTML, não duplicar email ao cliente quando já coberto por `sendTicketPublicReplyEmail`)
  - `backend/src/services/emailService.js` (passar `organizationId`, `ticketId`, `ticketNumber`, `replyTo`, escapar HTML e URLs corretas)
  - `backend/src/config/redis.js` (default IPv4 `127.0.0.1` + `reconnectStrategy` com backoff)
  - `backend/src/app.js` (clamp seguro de `RATE_LIMIT_WINDOW_MS` eliminando `TimeoutOverflowWarning: 1e+21`, `trust proxy`, skip `/webhooks/`)
  - `backend/src/modules/subscriptions/subscriptionController.js` (contar `OrganizationUser` em `getCurrentOrganizationSubscription`)
  - `backend/package.json` (incluir `tests/unit/package1Fixes.test.js` em `test:unit:fast`)
- **Criar**:
  - `backend/tests/unit/package1Fixes.test.js` (testes unitários Mocha para `escapeHtml`/`formatSafeHtmlText`, clamp de `RATE_LIMIT_WINDOW_MS`, URL por tipo de destinatário e validação de zero `TimeoutOverflowWarning`).

## 3. Estratégia de Testes e Validação
- Suite Mocha `package1Fixes.test.js` + `npm run check` (`lint:backend` + Vitest + Mocha + 4 portal builds).
- Verificar com `node --trace-warnings` no `backend/src/app.js` que o `TimeoutOverflowWarning` desapareceu completamente.

## 4. Checklist Atômico
- [x] Adicionar `escapeHtml` / `formatSafeHtmlText` em `emailInboundUtils.js` e aplicar em `ticketEmailReplyService.js` e `emailProcessor.js`.
- [x] Corrigir `notificationService.js` e `emailService.js` (multi-tenant `organizationId`, portal URL correta, sem duplicação, escape HTML).
- [x] Corrigir `config/redis.js`, `app.js` (clamp `RATE_LIMIT_WINDOW_MS` + `trust proxy`) e `subscriptionController.js` (`OrganizationUser.count`).
- [x] Criar `backend/tests/unit/package1Fixes.test.js` e registar em `backend/package.json`.
- [x] Executar `npm run check` + verificação `--trace-warnings` até exit code `0`.
- [x] Versionar em `feature/fix-email-multitenant-and-infra`, push e atualizar `QaS`.
