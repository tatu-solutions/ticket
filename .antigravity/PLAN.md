# Plano de Implementação — Onda P (Fundações Backend: ACL Unificado, SLA com Pausas Reais, Aprovações Polimórficas & Ciclo de Vida)

## 1. Objetivo da Tarefa
Corrigir todas as falhas estruturais P0/P1 de backend na cadeia **Catálogo de Serviços → ACL → Aprovação → SLA → Ciclo de Vida de Tickets**, incorporando a regra de aprovação definida pelo utilizador (admin no respetivo portal + permissão/perfil de aprovador atribuível a qualquer utilizador da organização ou do cliente, sempre com segregação multi-tenant e de cliente B2B).

## 2. Ficheiros a Criar ou Alterar
- **Criar:**
  - `backend/src/utils/slaPauseHelper.js` — Cálculo de pausas reais de SLA (`aguardando_aprovacao` / `aguardando_cliente`), `applySlaPauseTransition`, `computeEffectiveBusinessHours`, e normalização de prioridades (`normalizePriorityKey`).
  - `backend/src/utils/ticketApprovalHelper.js` — Avaliação centralizada `canUserApproveTicket` (Org Admin / Client Admin / permissão `catalog.approve` ou `settings.canApprove` / `defaultApproverId` com segregação estrita de tenant e cliente) + `buildApprovalDecisionMetadata` polimórfico.
  - `backend/tests/unit/wavePCatalogTicketBackend.test.js` — Suite Mocha cobrindo todas as garantias da Onda P.
- **Alterar:**
  - `backend/src/modules/catalog/catalogModelSimple.js` — Re-exportar `CatalogCategory`/`CatalogItem` de `catalogModel.js` sem sobrescrever modelos Sequelize.
  - `backend/src/modules/tickets/ticketModel.js` — Corrigir shadowing `catch (err)` no hook `beforeCreate` e respeitar `ticketNumber` explícito/evitar colisões.
  - `backend/src/modules/clients/clientCatalogAccessController.js` — Delegar leitura/escrita em `catalogAccessService` (fim do split-brain + modo `'none'` funcional).
  - `backend/src/modules/catalogAccess/catalogAccessController.js` — Delegar `getClientUserCatalogAccess`/`updateClientUserCatalogAccess` em `catalogAccessService`, retornar `clientAccess` e suportar `inheritanceMode` + `accessMode: 'all'|'selected'|'none'|'inherit'`.
  - `backend/src/services/catalogAccessService.js` — Incluir categorias pai de `allowedItems` no modo `'selected'` e calcular `itemCount` real na hierarquia de categorias.
  - `backend/src/modules/catalog/catalogControllerV2.js` — Validar ACL/`isPublic`/`client-viewer` no POST e `getCategoryById`, remover fail-open, impedir mass-assignment em updates, usar `canUserApproveTicket` no fallback de aprovação.
  - `backend/src/services/catalogService.js` — Validar ACL/`isPublic`/`customFields` obrigatórios, usar `userPriority`, validar extensão/tamanho em `saveAttachmentsFromBase64`, inicializar `slaState` pausado quando `aguardando_aprovacao`.
  - `backend/src/modules/catalog/catalogRoutes.js` + `backend/src/modules/catalog/catalogOrganizationController.js` — Proteger rota org contra clientes, gravar `customFields`/`metadata`/`watchers`/`priority`/`expectedResolutionTime` limpos, corrigir horas→dias e `slaState` inicial.
  - `backend/src/jobs/slaMonitor.js` — Descontar pausas reais via `computeEffectiveBusinessHours` e suportar `'critica'` + `'urgente'`.
  - `backend/src/modules/tickets/ticketController.js` — Prioridade/tipo normalizados em `getTickets`; `ticket.slaId` primeiro em `getTicketById`; incluir `'client-viewer'` em `isClientUser`; auto-atribuição (`assign_self`); parar de marcar `firstResponseAt` na atribuição; aplicar `applySlaPauseTransition`; aprovação polimórfica Org+Cliente (`canUserApproveTicket`) sem ressuscitar cancelados + `closedAt` na rejeição; `canViewTicketAsync` + bloqueio `client-viewer` em `clientTicketAction`; validações e autor polimórfico em `transferTicket`.
  - `backend/src/modules/tickets/ticketHistoryModel.js` + `ticketHistoryHelper.js` — Adicionar `'cancelled'` e `'merged'` ao ENUM, evitar double `JSON.stringify`, enriquecer `getTicketHistory` com autor real (`user: { id, name, email }`).
  - `backend/src/modules/itsm/itsmEnterpriseController.js` — Proteger `bulkUpdateTickets` contra bypass de aprovação/fechados/visibilidade, parar timers, pausar SLA e gravar histórico.
  - `backend/src/modules/tickets/ticketMergeController.js` + `backend/src/routes/index.js` — Ampliar `authorize` de `/tickets/merge`, bloquear self-merge/cross-client/fechados/pendentes de aprovação, parar timers, gravar histórico e autor polimórfico.
  - `backend/src/utils/ticketStatusTransitions.js` — Incluir `'client-manager'` e aplicar `applySlaPauseTransition` ao retomar de `aguardando_cliente`.
  - `backend/src/modules/comments/commentController.js` — Usar `clientTicketVisibilityService.canViewTicketAsync`.
  - `backend/src/modules/slas/slaController.js` — Respeitar RBAC e permitir múltiplos SLAs distintos por nome (sem bloqueio artificial 1-por-prioridade) + validar `resolutionTimeMinutes >= responseTimeMinutes`.

## 3. Estratégia de Testes
- Mocha unit fast: `backend/tests/unit/wavePCatalogTicketBackend.test.js` + toda a suite existente (`npm run test:backend:unit`).
- Validação completa: `npm run check` (ESLint Backend + Vitest + Mocha + 4 builds Vite) + `buildChunksIntegrity.test.js`.

## 4. Checklist Atômico de Implementação
- [ ] Criar `slaPauseHelper.js` e `ticketApprovalHelper.js`.
- [ ] Corrigir `catalogModelSimple.js` e `ticketModel.js`.
- [ ] Unificar ACL (`clientCatalogAccessController.js`, `catalogAccessController.js`, `catalogAccessService.js`) e endurecer Catálogo (`catalogControllerV2.js`, `catalogService.js`, `catalogRoutes.js`, `catalogOrganizationController.js`).
- [ ] Integrar pausas reais de SLA (`slaMonitor.js`, `slaController.js`) e aprovações polimórficas + ciclo de vida seguro (`ticketController.js`, `ticketHistoryModel.js`, `ticketHistoryHelper.js`, `itsmEnterpriseController.js`, `ticketMergeController.js`, `routes/index.js`, `ticketStatusTransitions.js`, `commentController.js`).
- [ ] Criar `wavePCatalogTicketBackend.test.js` e registar no `backend/package.json` (`test:unit:fast`).
- [ ] Executar `npm run check` + `buildChunksIntegrity.test.js` (exit code 0).
- [ ] Publicar branch `feat/wave-p-catalog-ticket-backend`, merge e push em `QaS`, voltar à branch da tarefa.
