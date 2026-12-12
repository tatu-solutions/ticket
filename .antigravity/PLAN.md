# Plano de Execução — Correção de 504 Gateway Timeout na Recuperação de Senha

## 1. Objetivo da Tarefa
Corrigir o erro `504 Gateway Timeout` (60s Nginx) em `POST /api/auth/password-reset/request` causado por `await sendPasswordResetEmail(...)` bloqueando a resposta HTTP enquanto o Nodemailer aguarda até 120s (timeout padrão) por uma conexão SMTP lenta ou bloqueada na VPS.

## 2. Ficheiros a Criar/Alterar
- **Alterar**: `backend/src/config/email.js` — exportar `getSmtpConfig()`, adicionar timeouts explícitos no Nodemailer (`connectionTimeout: 10000`, `greetingTimeout: 10000`, `socketTimeout: 15000`) e melhorar log de diagnóstico SMTP (`host`, `port`, `secure`, `code`).
- **Alterar**: `backend/src/services/emailService.js` — propagar o resultado real de `sendEmail` em `sendPasswordResetEmail`.
- **Alterar**: `backend/src/modules/auth/authController.js` — despachar `sendPasswordResetEmail` de forma assíncrona após gravar o token, eliminando `504 Gateway Timeout` e timing leak de enumeração de emails.
- **Criar**: `backend/tests/unit/emailConfig.test.js` — testes unitários para `getSmtpConfig()` e timeouts SMTP.
- **Alterar**: `backend/package.json` — incluir `tests/unit/emailConfig.test.js` em `test:unit:fast`.

## 3. Estratégia de Testes
- Executar `npm run lint:backend` (ESLint 0 erros).
- Executar `npm test` (Vitest 27 tests + Mocha `securityRoutes`, `corsConfig`, `publicPlans`, `emailConfig`).

## 4. Checklist Atômico
- [x] Adicionar timeouts SMTP e `getSmtpConfig()` em `backend/src/config/email.js`.
- [x] Propagar resultado de `sendEmail` em `backend/src/services/emailService.js`.
- [x] Tornar envio de email não-bloqueante em `requestPasswordReset` (`backend/src/modules/auth/authController.js`).
- [x] Criar `backend/tests/unit/emailConfig.test.js` e adicionar ao `test:unit:fast`.
- [x] Executar `npm run lint:backend` e `npm test` (exit code `0`).
- [x] Versionar em `feature/fix-password-reset-timeout`, push e atualizar `QaS`.
