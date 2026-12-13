# Plano de Execução — Worker de Polling IMAP Multi-Tenant + Teste de Conexão IMAP

## 1. Objetivo da Tarefa
Permitir que tanto o **Portal Backoffice (Provider)** quanto cada **Organização Tenant** recebam emails via **IMAP (porta 993)** usando as suas próprias credenciais gravadas na base de dados (sem depender do `.env`), com botão dedicado **"Testar Conexão IMAP"** nos dois portais.

## 2. Ficheiros a Criar e Alterar
- **Criar**:
  - `backend/src/services/tenantImapPollerService.js` (resolução segura de config IMAP encriptada por organização, teste real de conexão `INBOX` via `imap-simple`, poller periódico multi-tenant com lock por org e backoff de erros).
  - `backend/tests/unit/tenantImapPoller.test.js` (testes unitários Mocha para `resolveImapConfigForOrg`, backoff e `testImapConnection` com cliente simulado).
- **Alterar**:
  - `backend/src/server.js` (iniciar `tenantImapPollerService.start()` no boot do servidor independentemente de `IMAP_USER` no `.env`).
  - `backend/src/modules/settings/settingsController.js` (adicionar `testProviderImap`, `testTenantImap`, `testOrganizationImap`).
  - `backend/src/routes/providerRoutes.js` e `backend/src/routes/index.js` (montar rotas `POST .../test-imap`).
  - `backend/package.json` (incluir `tests/unit/tenantImapPoller.test.js` em `test:unit:fast`).
  - `portalBackofficeSis/src/services/dashboardService.js`, `portalBackofficeSis/src/services/organizationService.js`, `portalBackofficeSis/src/components/settings/EmailConfigForm.jsx`, `portalBackofficeSis/src/pages/Settings/EmailSettings.jsx`, `portalBackofficeSis/src/pages/Organizations/OrganizationDetail.jsx` (botão "Testar Conexão IMAP").
  - `portalOrganizaçãoTenant/src/pages/Settings.jsx` (botão "Testar Conexão IMAP").

## 3. Estratégia de Testes e Validação
- Suite unitária Mocha (`tenantImapPoller.test.js`) validando resolução de config encriptada, overrides de formulário, tratamento de erros/timeouts e leitura de estatísticas `INBOX`.
- Validação completa via `npm run check` (`lint:backend` + Vitest + Mocha + builds dos 4 portais).

## 4. Checklist Atômico
- [x] Criar `backend/src/services/tenantImapPollerService.js` e ligar no `backend/src/server.js`.
- [x] Adicionar endpoints `test-imap` em `settingsController.js`, `providerRoutes.js` e `routes/index.js`.
- [x] Adicionar botão "Testar Conexão IMAP" no Portal Backoffice e no Portal Organização.
- [x] Criar `backend/tests/unit/tenantImapPoller.test.js` e registar em `backend/package.json`.
- [x] Executar `npm run check` até exit code `0`.
- [x] Versionar em `feature/multi-tenant-imap-poller`, push e atualizar `QaS`.
