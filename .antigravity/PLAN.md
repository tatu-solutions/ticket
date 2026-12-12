# Plano de Execução — Fase 1: Sistema Multi-Tenant de Email (Encriptado, SMTP + Resend/Brevo HTTPS, Backoffice & Organização)

## 1. Objetivo da Tarefa
Implementar a **Fase 1** do blueprint [email_architecture_blueprint.md](file:///C:/Users/kid_p/.gemini/antigravity/brain/90b25c63-9554-4009-a879-86d93ece4c8a/email_architecture_blueprint.md):
1. Encriptação AES-256-GCM para credenciais de email (senhas SMTP/IMAP e API Keys) armazenadas na BD sem exposição em endpoints `GET`.
2. Motor central multi-tenant de envio (`tenantEmailService`) com suporte a **SMTP**, **Resend (HTTPS 443)** e **Brevo (HTTPS 443)** e cascata `Organização Tenant → Backoffice Provider → .env`.
3. Endpoints reais (incluindo envio de teste real) para:
   - Próprio Backoffice (`/api/provider/settings/email`)
   - Qualquer Organização Tenant gerida pelo Backoffice (`/api/provider/tenants/:id/email-settings` e `/api/organizations/:id/email-settings`)
   - Organização Tenant no seu próprio portal (`/api/settings/email`)
4. UI completa com modo claro/escuro em:
   - `portalBackofficeSis/src/pages/Settings/EmailSettings.jsx`
   - `portalBackofficeSis/src/pages/Organizations/OrganizationDetail.jsx` (nova aba **Email**)
   - `portalOrganizaçãoTenant/src/pages/Settings.jsx` (página de Configurações de Email + resumo dos endereços por Direção/Departamento/Secção)

## 2. Ficheiros a Criar e Alterar

### Backend
- **Criar**: `backend/src/utils/secretCrypto.js`
- **Criar**: `backend/src/services/tenantEmailService.js`
- **Criar**: `backend/tests/unit/secretCrypto.test.js`
- **Criar**: `backend/tests/unit/tenantEmailService.test.js`
- **Alterar**: `backend/src/config/email.js` (delegar `sendEmail` para `tenantEmailService`, suportando objeto e argumentos posicionais)
- **Alterar**: `backend/src/services/emailService.js` (passar `organizationId` em `sendPasswordResetEmail` e demais envios de organização)
- **Alterar**: `backend/src/modules/auth/authController.js` (passar `organizationId` em `requestPasswordReset`)
- **Alterar**: `backend/src/modules/settings/settingsController.js` (substituir mock `testEmail`, suportar Provider + Tenant + Org, encriptar/mascarar segredos)
- **Alterar**: `backend/src/routes/providerRoutes.js` e `backend/src/routes/index.js` (rotas de email para tenant e backoffice)
- **Alterar**: `backend/package.json` (incluir novos testes em `test:unit:fast`)

### Frontend
- **Alterar**: `portalBackofficeSis/src/services/dashboardService.js` e `portalBackofficeSis/src/services/organizationService.js`
- **Criar**: `portalBackofficeSis/src/components/settings/EmailConfigForm.jsx` (componente reutilizável para Backoffice próprio e para cada Organização)
- **Alterar**: `portalBackofficeSis/src/pages/Settings/EmailSettings.jsx` e `portalBackofficeSis/src/pages/Organizations/OrganizationDetail.jsx`
- **Alterar**: `portalOrganizaçãoTenant/src/pages/Settings.jsx`

## 3. Estratégia de Testes e Validação
- Executar `npm run lint:backend` (0 erros).
- Executar ESLint nos ficheiros novos/alterados do `portalBackofficeSis` (0 erros).
- Executar `npm run check` (`lint:backend` + Vitest 31 tests + Mocha com novos testes `secretCrypto` e `tenantEmailService` + builds dos 4 portais).

## 4. Checklist Atômico
- [x] Criar `secretCrypto.js` e `tenantEmailService.js` no backend.
- [x] Integrar `email.js`, `emailService.js`, `authController.js`, `settingsController.js` e rotas (`providerRoutes.js`, `routes/index.js`).
- [x] Implementar `EmailConfigForm.jsx`, atualizar `EmailSettings.jsx` e `OrganizationDetail.jsx` (aba Email) no `portalBackofficeSis`.
- [x] Implementar página `Settings.jsx` de Email & Roteamento Organizacional no `portalOrganizaçãoTenant`.
- [x] Criar testes unitários `secretCrypto.test.js` e `tenantEmailService.test.js` e validar com `npm run check` (exit code `0`).
- [x] Versionar em `feature/multi-tenant-email-phase1`, push e atualizar `QaS`.
