# Plano de Execução — Fase 4: Observabilidade (`EmailLog` + Reenvio), Diagnóstico DNS (SPF/DKIM/DMARC), Templates Multi-Tenant e Painel de Caixas por Unidade

## 1. Objetivo da Tarefa
Completar a arquitetura profissional de Email Multi-Tenant do T-Desk com observabilidade completa, autodiagnóstico e personalização por organização:
1. **Histórico de Emails (`EmailLog`) com Reenvio Manual**: persistir todos os emails enviados (`outbound`) e recebidos (`inbound`) por organização (com auto-criação segura da tabela `email_logs` sem migrações manuais na VPS), permitindo filtragem e reenvio manual de mensagens falhadas.
2. **Diagnóstico DNS (SPF / DKIM / DMARC / MX)**: verificar automaticamente a saúde DNS do domínio de envio da organização ou do Backoffice usando `dns/promises` nativo do Node.js.
3. **Templates de Email Multi-Tenant**: permitir que cada organização personalize templates de `auto_response`, `ticket_reply` e `user_not_registered` (com cascata `Tenant → Provider → Padrão do Sistema`), usados no `emailProcessor` e `ticketEmailReplyService`.
4. **UI Completa nos Portais (Organização e Backoffice)**:
   - Portal Organização (`Settings.jsx`): abas **Servidor & Receção**, **Caixas por Unidade** (com edição rápida inline de emails de Direções/Departamentos/Secções), **Templates** e **Logs & Diagnóstico DNS**.
   - Portal Backoffice (`EmailConfigForm.jsx`, `EmailSettings.jsx`, `OrganizationDetail.jsx`): integração de **Diagnóstico DNS** e **Histórico de Logs com Reenvio Manual** (tanto para o Provider quanto para cada Tenant).

## 2. Ficheiros a Criar e Alterar
- **Criar**:
  - `backend/src/models/EmailLog.js`
  - `backend/src/services/emailLogService.js`
  - `backend/src/services/emailDnsService.js`
  - `backend/src/services/emailTemplateService.js`
  - `backend/tests/unit/emailPhase4.test.js`
- **Alterar**:
  - `backend/src/services/tenantEmailService.js` (registar logs de envio em `sendTenantEmail`)
  - `backend/src/services/emailProcessor.js` (registar logs de receção + usar templates multi-tenant do `emailTemplateService`)
  - `backend/src/services/ticketEmailReplyService.js` (usar template `ticket_reply` multi-tenant)
  - `backend/src/modules/settings/settingsController.js` (endpoints de logs, retry, DNS check, templates e atualização rápida de email de unidade)
  - `backend/src/routes/index.js` e `backend/src/routes/providerRoutes.js` (montar rotas da Fase 4)
  - `backend/package.json` (adicionar `tests/unit/emailPhase4.test.js` em `test:unit:fast`)
  - `portalOrganizaçãoTenant/src/pages/Settings.jsx` (interface com 4 abas: Servidor, Caixas por Unidade, Templates, Logs & DNS)
  - `portalBackofficeSis/src/services/dashboardService.js`, `portalBackofficeSis/src/services/organizationService.js`, `portalBackofficeSis/src/components/settings/EmailConfigForm.jsx`, `portalBackofficeSis/src/pages/Settings/EmailSettings.jsx`, `portalBackofficeSis/src/pages/Organizations/OrganizationDetail.jsx`

## 3. Estratégia de Testes e Validação
- Testes unitários Mocha (`emailPhase4.test.js`) cobrindo:
  - Parsing e avaliação de registos SPF, DMARC, DKIM e resumo de saúde DNS (`emailDnsService.js`).
  - Resolução em cascata e renderização segura de templates multi-tenant (`emailTemplateService.js`).
- Validação completa via `npm run check` (`lint:backend` + Vitest + Mocha + builds dos 4 portais).

## 4. Checklist Atômico
- [x] Criar `EmailLog.js`, `emailLogService.js`, `emailDnsService.js` e `emailTemplateService.js`.
- [x] Integrar logs e templates em `tenantEmailService.js`, `emailProcessor.js` e `ticketEmailReplyService.js`.
- [x] Adicionar controllers e rotas em `settingsController.js`, `routes/index.js` e `routes/providerRoutes.js`.
- [x] Atualizar UI do Portal Organização (`Settings.jsx`) com 4 abas (Servidor, Caixas por Unidade, Templates, Logs & DNS).
- [x] Atualizar UI do Portal Backoffice (`EmailConfigForm.jsx`, `EmailSettings.jsx`, `OrganizationDetail.jsx` e services).
- [x] Criar `backend/tests/unit/emailPhase4.test.js` e registar em `backend/package.json`.
- [x] Executar `npm run check` até exit code `0`.
- [x] Versionar em `feature/multi-tenant-email-phase4`, push e atualizar `QaS`.
