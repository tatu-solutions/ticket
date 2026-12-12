# Plano de Execução — Backoffice: Recuperação de Senha e Remoção de Credenciais Demo

## 1. Objetivo da Tarefa
Ajustar o formulário de login do Portal Backoffice (`portalBackofficeSis`):
1. Remover o bloco de **Credenciais Demo** (`superadmin@t-desk.com` / `Super@123`) exposto na tela de login.
2. Implementar o fluxo completo de **Recuperação de Senha** (solicitar token por email → validar token + definir nova senha) utilizando os endpoints `/api/auth/password-reset/*` com `portalType: 'provider'`.
3. Ajustar o email de recuperação no backend (`emailService.js`) para usar `BACKOFFICE_PORTAL_URL` e a descrição "do backoffice" quando `portalType === 'provider'`.

## 2. Ficheiros a Alterar
- `portalBackofficeSis/src/services/authService.js`: adicionar `requestPasswordReset`, `validatePasswordResetToken` e `resetPasswordWithToken`.
- `portalBackofficeSis/src/pages/Login.jsx`: remover Credenciais Demo, adicionar botão "Esqueceu a senha?" e fluxo completo de recuperação de senha em 2 passos.
- `backend/src/services/emailService.js`: suportar `BACKOFFICE_PORTAL_URL` e rótulo "do backoffice" para `portalType === 'provider'`.

## 3. Estratégia de Testes e Validação
- Executar `npx eslint src/pages/Login.jsx src/services/authService.js` em `portalBackofficeSis` (0 erros/warnings).
- Executar `npm run check` na raiz (`lint:backend` + Vitest 27 tests + Mocha 12 tests + build dos 4 portais, incluindo `portalBackofficeSis`).

## 4. Checklist Atômico
- [x] Adicionar suporte a `BACKOFFICE_PORTAL_URL` e rótulo "do backoffice" em `backend/src/services/emailService.js`.
- [x] Adicionar métodos de recuperação de senha em `portalBackofficeSis/src/services/authService.js`.
- [x] Remover Credenciais Demo e implementar recuperação de senha em `portalBackofficeSis/src/pages/Login.jsx`.
- [x] Validar ESLint + `npm run check` (exit code `0`).
- [x] Versionar em `feature/backoffice-password-reset`, fazer push e atualizar `QaS`.
