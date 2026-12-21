# Plano de Implementação — Onda L: Autenticação, Senhas & Segurança de Entrada (Todos os 5 Apps)

## 1. Objetivo da Tarefa
Eliminar completamente a fricção de digitar senhas e segredos "às cegas" em todo o ecossistema T-Desk (os 4 portais web + Desktop Agent), adicionando botão **Mostrar/Ocultar senha (`Eye`/`EyeOff`)**, deteção automática de **Caps Lock**, indicador visual de **força da senha** nos ecrãs de criação/redefinição, `ThemeToggle` nos ecrãs de Login/Registo, `autoComplete` correto, tratamento visível de erro em `Register.jsx` e URLs de fallback de produção nos redirecionamentos de contexto.

## 2. Ficheiros a Criar e Alterar

### Criar
- `portalOrganizaçãoTenant/src/components/PasswordInput.jsx`
- `portalClientEmpresa/src/components/PasswordInput.jsx`
- `portalSaaS/src/components/PasswordInput.jsx`
- `portalOrganizaçãoTenant/tests/waveLPasswordAndAuthUx.test.js`

### Alterar
- **Portal Backoffice:**
  - `portalBackofficeSis/src/components/common/Input.jsx` — suporte automático a toggle `Eye`/`EyeOff`, deteção de Caps Lock e prop `showStrength` em qualquer `<Input type="password" />` (cobrindo automaticamente `EmailConfigForm`, `IntegrationSettings`, `CreateUser` e `EditUser`).
  - `portalBackofficeSis/src/pages/Login.jsx` — adicionar aviso de Caps Lock e indicador de força da senha na redefinição.
  - `portalBackofficeSis/src/pages/Users/CreateUser.jsx` e `EditUser.jsx` — ativar `showStrength` no campo de nova senha.
- **Portal Organização:**
  - `portalOrganizaçãoTenant/src/pages/Login.jsx` — aplicar `PasswordInput` nos 3 campos (Login, Nova Senha com `showStrength`, Confirmar Senha), adicionar `<ThemeToggle />`, `autoComplete` e corrigir fallback `localhost:5174` → `https://tdesk-cliente.tatusolutions.com`.
  - `portalOrganizaçãoTenant/src/pages/Clients.jsx` — aplicar `PasswordInput` (com `showStrength`) na senha inicial do cliente B2B.
  - `portalOrganizaçãoTenant/src/pages/Settings.jsx` — aplicar `PasswordInput` em API Key, Senha SMTP e Senha IMAP.
  - `portalOrganizaçãoTenant/src/components/settings/OmnichannelTab.jsx` — aplicar `PasswordInput` em Bearer Token e Segredo HMAC-SHA256.
- **Portal Cliente:**
  - `portalClientEmpresa/src/pages/Login.jsx` — aplicar `PasswordInput` nos 3 campos (Login, Nova Senha com `showStrength`, Confirmar Senha), adicionar `<ThemeToggle />`, `autoComplete` e corrigir fallback `localhost:5173` → `https://tdesk-organizacao.tatusolutions.com`.
  - `portalClientEmpresa/src/pages/Register.jsx` — aplicar `PasswordInput` (com `showStrength`), adicionar `<ThemeToggle />`, logótipo `/TDESK.png`, `autoComplete` e `toast.error()` visível no `catch`.
  - `portalClientEmpresa/src/components/organization/UsersTab.jsx` — aplicar `PasswordInput` (com `showStrength`) na senha inicial do utilizador cliente.
- **Portal SaaS:**
  - `portalSaaS/src/pages/OnboardingNew.jsx` — aplicar `PasswordInput` (com `showStrength`) nos campos de senha e confirmação da criação de organização.
- **Desktop Agent:**
  - `desktop-agent/src/renderer/index.html` — adicionar botão toggle `#toggleLoginPasswordBtn` e aviso `#loginCapsLockWarning` no campo `#loginPassword`.
  - `desktop-agent/src/renderer/themes.css` — estilizar `.password-input-wrapper`, `.password-toggle-btn` e `.caps-lock-warning`.
  - `desktop-agent/src/renderer/app.js` — ligar evento de mostrar/ocultar senha e deteção de Caps Lock no login.

## 3. Estratégia de Testes
- **Vitest (`portalOrganizaçãoTenant/tests/waveLPasswordAndAuthUx.test.js`):**
  1. Garantir que 100% dos ficheiros com campos `password` em todos os 4 portais + Desktop Agent possuem toggle Mostrar/Ocultar (`EyeOff` / `PasswordInput` / `Input` com `EyeOff` / `toggleLoginPasswordBtn`) — ZERO campos de senha cegos em todo o ecossistema!
  2. Verificar `PasswordInput` (Caps Lock, `showStrength`, `aria-label`) nos 3 portais e `Input.jsx` no Backoffice.
  3. Verificar `ThemeToggle`, `autoComplete`, ausência de fallback `localhost:5173/5174` nos Logins Org/Cliente, e `toast.error` + `/TDESK.png` em `Register.jsx`.
  4. Verificar sintaxe JS de `desktop-agent/src/renderer/app.js` + `npm run check` + `buildChunksIntegrity.test.js`.

## 4. Checklist Atómico
- [ ] Criar `PasswordInput.jsx` em Org, Cliente e SaaS e atualizar `Input.jsx` no Backoffice.
- [ ] Atualizar Logins (Org, Cliente, Backoffice), `Register.jsx`, `OnboardingNew.jsx` e Desktop Agent.
- [ ] Atualizar `Clients.jsx`, `Settings.jsx`, `OmnichannelTab.jsx`, `UsersTab.jsx`, `CreateUser.jsx` e `EditUser.jsx`.
- [ ] Criar suite Vitest `waveLPasswordAndAuthUx.test.js`.
- [ ] Executar validação de sintaxe + `npm run check` + pós-build `buildChunksIntegrity.test.js` com exit code `0`.
- [ ] Criar branch `feat/wave-l-password-auth-ux`, push, merge em `QaS` e push para deploy.
