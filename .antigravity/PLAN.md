# Plano de Implementação — Onda M (Experiência Core de Tickets & Produtividade Diária)

## 1. Objetivo da Tarefa
Elevar a ergonomia, segurança operacional e velocidade de resposta nos ecrãs de detalhe de ticket do **Portal Organização** e do **Portal Cliente**, eliminando risco de envio duplo, vazamento acidental de notas internas, perda de rascunhos e fricção no envio de capturas de ecrã e atalhos de teclado.

## 2. Ficheiros a Criar ou Alterar
- `portalOrganizaçãoTenant/src/components/RichTextEditor.jsx` — Alterar: adicionar `onSubmitShortcut` (`Ctrl+Enter` / `Cmd+Enter`), colar imagens (`Ctrl+V` / `paste` com validação de 5MB e feedback toast), validação 5MB no upload de imagem pela toolbar e prop `className`.
- `portalClientEmpresa/src/components/RichTextEditor.jsx` — Alterar: adicionar `onSubmitShortcut` (`Ctrl+Enter` / `Cmd+Enter`) e colar imagens (`Ctrl+V` / `paste` com validação de 5MB e feedback toast).
- `portalOrganizaçãoTenant/src/pages/TicketDetail.jsx` — Alterar:
  - Estado `submitting` + spinner + bloqueio de duplo clique em `handleAddComment`.
  - Estado `loadError` + ecrã de erro recuperável com botão **Tentar novamente** e **Voltar aos Tickets**.
  - Skeleton estrutural de 2 colunas durante o carregamento (`loading`).
  - Seletor visual de abas **Resposta Pública** vs **Nota Interna** com superfície/borda âmbar de alto contraste, aviso anti-fuga e CTA adaptado (*Guardar Nota Interna*).
  - Atalho `Ctrl+Enter` ligado ao `RichTextEditor` + dica de atalhos (`Ctrl+Enter` e `Ctrl+V`).
  - Botões 1-clique **Copiar `#TKT`** e **Copiar link** no cabeçalho com feedback visual `Check`.
  - Proteção `beforeunload` quando há rascunho ou anexos por enviar.
- `portalClientEmpresa/src/pages/TicketDetail.jsx` — Alterar:
  - Skeleton estrutural de 2 colunas durante o carregamento (`loading`).
  - Atalho `Ctrl+Enter` ligado ao `RichTextEditor` + guarda `if (submitting) return` + dica de atalhos (`Ctrl+Enter` e `Ctrl+V`).
  - Botões 1-clique **Copiar `#TKT`** e **Copiar link** no cabeçalho com feedback visual `Check`.
  - Proteção `beforeunload` quando há rascunho ou anexos por enviar.
- `portalOrganizaçãoTenant/tests/waveMTicketDailyProductivity.test.js` — Criar: suite Vitest validando todas as garantias da Onda M nos 2 portais.

## 3. Estratégia de Testes
- Vitest (Frontend): `portalOrganizaçãoTenant/tests/waveMTicketDailyProductivity.test.js` + suite completa (`npm test`).
- Backend ESLint + Mocha unit fast + 4 builds Vite (`npm run check`).
- Pós-build: `vitest run tests/buildChunksIntegrity.test.js` (0 ciclos entre chunks).

## 4. Checklist Atômico de Implementação
- [ ] Atualizar `RichTextEditor.jsx` (Org) com `Ctrl+Enter`, `Ctrl+V` colar print (máx 5MB), limite 5MB na toolbar e `className`.
- [ ] Atualizar `RichTextEditor.jsx` (Cliente) com `Ctrl+Enter` e `Ctrl+V` colar print (máx 5MB).
- [ ] Atualizar `TicketDetail.jsx` (Org): `submitting`, `loadError` + retry, skeleton, abas *Resposta Pública* vs *Nota Interna* âmbar, `Ctrl+Enter`, copiar `#TKT`/link e `beforeunload`.
- [ ] Atualizar `TicketDetail.jsx` (Cliente): skeleton, `Ctrl+Enter`, copiar `#TKT`/link e `beforeunload`.
- [ ] Criar `waveMTicketDailyProductivity.test.js`.
- [ ] Executar `npm run check` + `buildChunksIntegrity.test.js` (exit code 0).
- [ ] Criar branch `feat/wave-m-ticket-daily-productivity`, commit, push, merge em `QaS`, push `QaS` e voltar à branch da tarefa.
