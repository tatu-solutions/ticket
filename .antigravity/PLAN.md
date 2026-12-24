# Plano de Implementação — Onda Q: Cockpit do Agente & Operação de Tickets (Portal Organização)

## 1. Objetivo
Elevar a operação diária de tickets no **Portal Organização** (`portalOrganizaçãoTenant`) para nível empresarial:
- Eliminar vulnerabilidade **XSS** na `ActivityTimeline`, corrigir ordem cronológica, destacar notas internas em âmbar, suportar preview inline de anexos e substituir filtros mortos por filtros reais.
- Eliminar o envio acidental de resposta ao clicar em templates removendo o `TemplateSelector` duplicado (mantendo `QuickMacroMenu` + corrigindo `type="button"` no `TemplateSelector`).
- Exibir no `TicketDetail` todos os dados submetidos via catálogo (`customFields`, `formData`, `catalogItem`, `catalogCategory`, `clientRequest`), decisões de aprovação polimórficas (Org e Cliente) e banner de cancelamento.
- Reorganizar o `TicketDetail` com cabeçalho rico (Status, Prioridade efetiva, SLA ao vivo, Canal, botão 1-clique **"Assumir Ticket"**), ação **"Enviar e Marcar como..."** e sidebar condensada de 12 cards para **3 blocos claros** (Controlo & SLA no topo, Contexto & Tempo, Relações & Auditoria sem duplicidade de "Histórico" e sem armadilha em `ResolutionStatusManager`).
- Alinhar `SLAIndicator`, `StatusManager`, `InternalPriorityManager`, `TransferTicketModal`, `MergeTicketsModal`, `TicketHistoryPanel`, `TimeTracker`, `RelatedTickets`, `ClientHistory` e `RemoteAccessButton` com o motor backend da Onda P.
- Evoluir `AdvancedSearch`, `Tickets`, `TicketsKanban`, `NewTicket` (Catálogo + Abertura Manual Livre) e `AssistedTicketModal` (busca de cliente, categoria, departamento e anexos).

## 2. Ficheiros a Criar / Alterar
- **Criar**:
  - `portalOrganizaçãoTenant/src/utils/ticketDisplay.js` — Helpers partilhados de status, prioridades, canais, cálculo de SLA com pausas reais (`computeTicketSlaSnapshot`) e extração/formatação segura de `customFields`.
  - `portalOrganizaçãoTenant/tests/waveQOrgTicketCockpit.test.js` — Testes unitários e de regressão estrutural da Onda Q (Vitest).
- **Alterar**:
  - `portalOrganizaçãoTenant/src/components/ActivityTimeline.jsx`
  - `portalOrganizaçãoTenant/src/components/TemplateSelector.jsx`
  - `portalOrganizaçãoTenant/src/components/SLAIndicator.jsx`
  - `portalOrganizaçãoTenant/src/components/StatusManager.jsx`
  - `portalOrganizaçãoTenant/src/components/ResolutionStatusManager.jsx`
  - `portalOrganizaçãoTenant/src/components/InternalPriorityManager.jsx`
  - `portalOrganizaçãoTenant/src/components/TransferTicketModal.jsx`
  - `portalOrganizaçãoTenant/src/components/MergeTicketsModal.jsx`
  - `portalOrganizaçãoTenant/src/components/TicketHistoryPanel.jsx`
  - `portalOrganizaçãoTenant/src/components/TimeTracker.jsx`
  - `portalOrganizaçãoTenant/src/components/RelatedTickets.jsx`
  - `portalOrganizaçãoTenant/src/components/ClientHistory.jsx`
  - `portalOrganizaçãoTenant/src/components/RemoteAccessButton.jsx`
  - `portalOrganizaçãoTenant/src/pages/TicketDetail.jsx`
  - `portalOrganizaçãoTenant/src/components/AdvancedSearch.jsx`
  - `portalOrganizaçãoTenant/src/pages/Tickets.jsx`
  - `portalOrganizaçãoTenant/src/pages/TicketsKanban.jsx`
  - `portalOrganizaçãoTenant/src/pages/NewTicket.jsx`
  - `portalOrganizaçãoTenant/src/components/AssistedTicketModal.jsx`

## 3. Estratégia de Testes
- **Vitest (Portal Organização)**: `npm test` na raiz (inclui `waveQOrgTicketCockpit.test.js` e toda a suite de regressão existente + `buildChunksIntegrity.test.js`).
- **Validação Global**: `npm run check` (ESLint backend + Vitest + Mocha `test:unit:fast` + 4 builds Vite) e reexecução pós-build de `tests/buildChunksIntegrity.test.js`.

## 4. Checklist Atómico
- [ ] Criar `ticketDisplay.js` (status, prioridades, canais, SLA com pausas reais, `customFields` seguro).
- [ ] Atualizar `ActivityTimeline.jsx` (sanitização `sanitizeHtml`, ordem cronológica com toggle, notas internas âmbar, filtros reais com contagem, preview inline).
- [ ] Corrigir `TemplateSelector.jsx` (`type="button"`).
- [ ] Atualizar `SLAIndicator.jsx`, `StatusManager.jsx`, `ResolutionStatusManager.jsx` e `InternalPriorityManager.jsx`.
- [ ] Atualizar `TransferTicketModal.jsx`, `MergeTicketsModal.jsx`, `TicketHistoryPanel.jsx`, `TimeTracker.jsx`, `RelatedTickets.jsx`, `ClientHistory.jsx` e `RemoteAccessButton.jsx`.
- [ ] Renovar `TicketDetail.jsx` (header com badges e "Assumir Ticket", aprovação polimórfica, banner cancelado, card "Detalhes do Serviço & Formulário", composer com "Enviar e Marcar como...", sidebar em 3 blocos, remover `TemplateSelector` duplicado).
- [ ] Atualizar `AdvancedSearch.jsx`, `Tickets.jsx`, `TicketsKanban.jsx`, `NewTicket.jsx` e `AssistedTicketModal.jsx`.
- [ ] Criar `waveQOrgTicketCockpit.test.js` e executar `npm run check` + `buildChunksIntegrity.test.js` até aprovação 100%.
- [ ] Versionar na branch `feat/wave-q-org-ticket-cockpit`, fazer merge/push em `QaS` e retornar à branch da tarefa.
