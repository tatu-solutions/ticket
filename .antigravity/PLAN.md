# Plano de Implementação — Onda K: Desktop Agent (CSP, HTML/DOM, Dark Mode, Modais Internos & Identidade T-Desk)

## 1. Objetivo da Tarefa
Resolver os bugs estruturais, visuais e de usabilidade do **Desktop Agent (`desktop-agent`)**: corrigir a CSP desatualizada (`localhost:3000`) e remover dependência externa de CDN para `Chart.js` (declarando `chart.js` localmente nas dependências do Electron), eliminar os IDs DOM duplicados (`userName`/`userRole`) e a tag órfã `</header>`, substituir os 7 `confirm()`/`prompt()` nativos bloqueantes por modais internos assíncronos acessíveis, eliminar mais de 100 estilos inline claros hardcoded em `index.html` e `app.js` que quebravam o Modo Escuro, alinhar a paleta primária com **T-Desk Blue (`#2563eb`)**, permitir largura mínima responsiva (`minWidth: 720`) e remover o ficheiro React órfão `RemoteAccessNotification.jsx`.

## 2. Ficheiros a Criar, Alterar e Remover

### Criar
- `portalOrganizaçãoTenant/tests/waveKDesktopAgentUx.test.js`

### Alterar
- `desktop-agent/package.json` — adicionar dependência local `chart.js`, corrigir `publish.owner` de placeholder `your-github-username` para `tatu-solutions`.
- `desktop-agent/src/main/main.js` — ajustar `minWidth: 720, minHeight: 560` para ativar corretamente os breakpoints responsivos de `styles.css`.
- `desktop-agent/src/renderer/index.html` —
  - Corrigir CSP (`connect-src` com `localhost:4003`, `ws://localhost:4003`, `https://*.tatusolutions.com`, `wss://*.tatusolutions.com`, `https://*.t-desk.com`, `wss://*.t-desk.com`; remover CDN `https://cdn.jsdelivr.net` de `script-src`).
  - Trocar script CDN por `../../node_modules/chart.js/dist/chart.umd.js` (`defer`).
  - Remover tag órfã `</header>` (linha 210) e renomear IDs duplicados do cabeçalho para `headerUserName` e `headerUserRole`.
  - Substituir todas as ocorrências hardcoded de `color: #1e293b`, `color: #64748b` e `background: white` pelas variáveis CSS de `themes.css` (`var(--text-primary)`, `var(--text-secondary)`, `var(--bg-primary)`).
  - Padronizar labels PT-PT (`Utilizador`, `A carregar...`).
- `desktop-agent/src/renderer/themes.css` — alinhar paleta primária com **T-Desk Blue** (`#2563eb` claro / `#3b82f6` escuro) em vez de roxo legado (`#667eea`) e adicionar estilos acessíveis para os modais internos `.app-dialog-overlay` / `.app-dialog-card`.
- `desktop-agent/src/renderer/app.js` —
  - Atualizar `#headerUserName` e `#headerUserRole` em conjunto com `#userName` e `#userRole` (resolvendo o cabeçalho eternamente preso em `"-"`).
  - Adicionar helpers assíncronos acessíveis `showConfirmDialog()` e `showPromptDialog()` (com suporte a `ESC`, backdrop click, foco automático e Dark Mode).
  - Substituir todas as 7 chamadas nativas `confirm()` e `prompt()` (`handleLogout`, `resolveTicketBtn`, `reopenTicketBtn`, `linkBtn` com validação de protocolo `http/https`, `clearFailedQueueItems`, `clearAllQueueItems`, `deleteAttachment`).
  - Substituir todas as cores inline claras hardcoded (`#1e293b`, `#64748b`, `#334155`, `#475569`, `#94a3b8`, `background: white`, `#f8fafc`, `#f1f5f9`, `#e0e7ff`, `#667eea`, `#4c51bf`) pelas variáveis CSS de `themes.css`.

### Remover (Ficheiro React Órfão com 2 `alert()` num Renderer Vanilla JS)
- `desktop-agent/src/renderer/components/RemoteAccessNotification.jsx`

## 3. Estratégia de Testes
- **Vitest (`portalOrganizaçãoTenant/tests/waveKDesktopAgentUx.test.js`):**
  1. Verificar CSP corrigida (sem `localhost:3000` nem `cdn.jsdelivr.net`), sem `</header>` órfão, sem IDs duplicados `id="userName"` / `id="userRole"`, e sem cores inline claras `#1e293b`/`#64748b`/`background: white` em `index.html`.
  2. Verificar zero chamadas nativas `alert`/`confirm`/`prompt` em todo `desktop-agent/src/renderer`.
  3. Verificar remoção de `RemoteAccessNotification.jsx` e presença de `showConfirmDialog`/`showPromptDialog`, atualização de `headerUserName`/`headerUserRole` e substituição de estilos inline claros em `app.js`.
  4. Verificar paleta T-Desk Blue (`#2563eb`) e estilos `.app-dialog-overlay` em `themes.css`, `chart.js` em `package.json`, `minWidth: 720` em `main.js`, e validar sintaxe JS de `app.js` (`node --check`).
- **Validação Completa:** `node --check desktop-agent/src/renderer/app.js`, `node --check desktop-agent/src/main/main.js`, `npm run check` + verificação pós-build `buildChunksIntegrity.test.js`.

## 4. Checklist Atómico
- [ ] Atualizar `desktop-agent/package.json`, `src/main/main.js`, `src/renderer/themes.css` e `src/renderer/index.html`.
- [ ] Atualizar `desktop-agent/src/renderer/app.js` (header user IDs, `showConfirmDialog`/`showPromptDialog`, substituição dos 7 `confirm`/`prompt` e substituição dos estilos inline claros por variáveis CSS).
- [ ] Remover `desktop-agent/src/renderer/components/RemoteAccessNotification.jsx`.
- [ ] Criar suite Vitest `waveKDesktopAgentUx.test.js`.
- [ ] Validar sintaxe (`node --check`) e executar `npm run check` + integridade pós-build com exit code `0`.
- [ ] Criar branch `feat/wave-k-desktop-agent-ux`, push, merge em `QaS` e push para deploy.
