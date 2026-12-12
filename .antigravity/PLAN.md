# Plano de Execução — Correção do Carregamento de Variáveis SMTP (ESM Hoisting) no Envio de Emails

## 1. Objetivo da Tarefa
Corrigir o bug crítico que impedia o envio de emails de recuperação de senha (e outros emails): em Node.js ESM (`"type": "module"`), os `import` em `server.js` são hoisted e avaliados **antes** de `dotenv.config()`, fazendo `backend/src/config/email.js` executar `createTransporter()` com `SMTP_USER`/`SMTP_PASS` ainda `undefined`, congelando `transporter = null` por toda a vida do processo.

## 2. Ficheiros a Alterar
- `backend/src/server.js`: substituir `import dotenv from 'dotenv'; dotenv.config();` por `import 'dotenv/config';` como primeiro import para carregar `.env` antes dos demais módulos ESM.
- `backend/src/config/email.js`: adicionar `import 'dotenv/config';`, inicializar o transporter de forma *lazy* via `getTransporter()` e enriquecer logs de erro SMTP em `sendEmail`.
- `backend/tests/unit/emailConfig.test.js`: adicionar teste unitário validando a inicialização lazy de `getTransporter()`.

## 3. Estratégia de Testes
- Executar `npm run lint:backend` (ESLint 0 erros).
- Executar `npm test` (Vitest 31 tests + Mocha 13 tests, incluindo `emailConfig.test.js`).

## 4. Checklist Atômico
- [x] Atualizar `backend/src/server.js` para `import 'dotenv/config';`.
- [x] Refatorar `backend/src/config/email.js` com `import 'dotenv/config';` e `getTransporter()` lazy.
- [x] Adicionar teste de inicialização lazy em `backend/tests/unit/emailConfig.test.js`.
- [x] Executar `npm run lint:backend` e `npm test` (exit code `0`).
- [x] Versionar em `feature/fix-smtp-esm-loading`, push e atualizar `QaS`.
