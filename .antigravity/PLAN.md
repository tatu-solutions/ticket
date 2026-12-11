# Plano de Execução — Limpeza do Repositório, Correção de Inconsistências e Segurança

## 1. Objetivo da Tarefa

Executar todos os ajustes levantados no **Ponto 5 (Pontos de Atenção Antes de Começarmos)** e eliminar ficheiros desnecessários, corrigir erros de configuração/portas/CORS/WebSocket/rotas inseguras e alinhar a documentação e o protocolo de orquestração (`AGENTS.MD` e `.antigravity/agents.json`) à stack real do projeto **T-Desk (TatuTicket)**.

---

## 2. Escopo Detalhado de Ficheiros

### 2.1. Remoção de Ficheiros e Diretórios Desnecessários
- **Raiz do repositório (`d:\Dev\ticket\`)**:
  - Remover ~207 ficheiros `.md` históricos de sessões/correções antigas e 3 `.txt` (incluindo `senha.txt`), preservando apenas `README.md`, `CHANGELOG.md`, `CONTRIBUTING.md` e `AGENTS.MD`.
  - Remover artefatos soltos de build Vite na raiz: `index.html`, `site.webmanifest`, `TDESK.png`, `TDESK2.png`, `tdesk3.png`, `vite.svg`, diretório `assets/`.
  - Remover `package-lock.json` órfão da raiz (pertencia apenas a `quill`/`react-quill` instalados por engano na raiz).
- **Portais Frontend**:
  - Remover diretórios de backup de build antigo:
    - `portalBackofficeSis/old-06.04.2026/`
    - `portalClientEmpresa/old-06.04.2026/`
    - `portalOrganizaçãoTenant/old-06.04.2026/`
    - `portalSaaS/old-06.04.2026/`
- **Backend**:
  - Remover rota legada obsoleta `backend/src/routes/clientRoutes.OLD.js`.
  - Remover scripts ad-hoc de teste/debug/fix pontuais acumulados na raiz de `backend/` (`test-*.js`, `test-*.sh`, `test-*.sql`, `audit-rbac-*.js`, `audit-rbac-*.sql`, `check-rbac-status.js`, `debug-relatorios.sql`, `debug-server.sh`, `reset-agent-password.js`, `run-catalog-acl-migration.js`, `verify-catalog-acl.js`, `verificar-time-tracking.sql`, `verificar-timers-ticket.sql`, `add-agent-permissions.sql`, `add-missing-permissions.sql`, `add-users-read-to-agent.sql`, `create-payment-receipts.sql`, `create-payment-transactions.sql`, `fix-rbac-multinivel.sql`, `fix-roles-permissions-complete.sql`, `fix-ticket-assignment-permissions.sql`, `fix-user-permissions-table.sql`).

### 2.2. Correções de Segurança e Bugs no Backend
- `backend/src/app.js`: corrigir precedência de operadores no `skip` do rate limiter (`process.env.NODE_ENV === 'development' && (req.ip === '::1' || req.ip === '127.0.0.1')`).
- `backend/src/socket/index.js`: usar `socketCorsOptions` de `backend/src/config/cors.js` para suportar múltiplas origens separadas por vírgula.
- `backend/src/routes/index.js`:
  - Remover rota duplicada `GET /inventory/statistics` sem middleware de permissão (linha 470).
  - Montar `debugRoutes` e `debugUserRoutes` apenas fora de produção (`process.env.NODE_ENV !== 'production'`).
- `backend/src/routes/debugRoutes.js`: exigir `authenticate` + `authorize('super-admin', 'provider-admin')`.
- `backend/src/routes/debugUserRoutes.js`: exigir `authenticate` + `authorize('super-admin', 'provider-admin')`.
- `backend/src/routes/fixTicketsRoutes.js`: exigir `authenticate` + `authorize('super-admin', 'provider-admin')`.
- `backend/src/routes/emailTest.js`: exigir `authenticate` + `authorize('super-admin', 'provider-admin')`.
- `backend/.env.example`: remover credenciais SMTP/IMAP reais em texto claro e substituir `RATE_LIMIT_*` inválidos por valores padrão seguros.
- `backend/Dockerfile`: alinhar porta padrão para `4003`.

### 2.3. Padronização de Portas, Proxies, WebSockets e URLs
- Convenção única de portas em desenvolvimento:
  - **Backend API**: `4003`
  - **Portal Organização**: `5173`
  - **Portal Cliente**: `5174`
  - **Portal Backoffice**: `5175` (resolve conflito com `5174`)
  - **Portal SaaS**: `5176`
- Ficheiros a atualizar:
  - `portalOrganizaçãoTenant/src/services/api.js` (fallback `http://localhost:4003/api`)
  - `portalOrganizaçãoTenant/src/contexts/SocketContext.jsx` (remover `/api` da URL do socket e fallback `http://localhost:4003`)
  - `portalOrganizaçãoTenant/src/components/TaskDetail.jsx` (remover `/api` ao montar URL de `/uploads/...` e fallback `http://localhost:4003`)
  - `portalClientEmpresa/vite.config.js` (proxy `/api` → `http://localhost:4003`)
  - `portalClientEmpresa/src/services/api.js` (fallback `http://localhost:4003/api`)
  - `portalClientEmpresa/src/contexts/SocketContext.jsx` (remover `/api` da URL do socket e fallback `http://localhost:4003`)
  - `portalBackofficeSis/vite.config.js` (porta `5175`, proxy `/api` → `http://localhost:4003`)
  - `portalBackofficeSis/package.json` (script `dev`: `vite --port 5175`)
  - `docker-compose.yml` (alinhar porta do backend para `4003:4003` e `VITE_API_URL: http://localhost:4003/api`)

### 2.4. Alinhamento de Governança, `.gitignore`, Raiz `package.json` e Documentação
- `.gitignore`: corrigir linha corrompida `ehthumbs.dbbackend/senha.txt` e adicionar exclusões para `senha.txt`, `desktop-agent/node_modules`, `portal*/.env`, `desktop-agent/.env`, `old-*/`, `coverage/`.
- `package.json` (raiz): remover dependências acidentais (`quill`, `react-quill`) e definir scripts de orquestração (`check`, `lint`, `test`, `build`, `dev:docker`) coerentes com o monorepo.
- `AGENTS.MD` e `.antigravity/agents.json`: alinhar stack (JavaScript ESM + React JSX), ferramentas reais de teste (Vitest no Portal Organização, Mocha/Chai no Backend), linter/build e branch de homologação `QaS`.
- `README.md`: corrigir tabela de portas de desenvolvimento e notas de estrutura.
- `backend/migrations/README.md`: documentar de forma clara o papel das 3 pastas de migrations (`src/migrations`, `migrations/`, `src/database/migrations`).

---

## 3. Estratégia de Testes e Validação

1. **Testes Automatizados (Vitest — `portalOrganizaçãoTenant`)**:
   - Criar teste unitário `portalOrganizaçãoTenant/tests/urlConfig.test.js` validando a normalização da URL base de Socket.IO / uploads (remoção de `/api` e fallback `http://localhost:4003`).
   - Executar `npm test` em `portalOrganizaçãoTenant` (Vitest).
2. **Testes Unitários & Segurança (Backend)**:
   - Criar teste unitário `backend/tests/unit/securityRoutes.test.js` validando que `debugRoutes`, `debugUserRoutes`, `fixTicketsRoutes` e `emailTest` exigem autenticação (`401` sem token) e que `socketCorsOptions` trata múltiplas origens corretamente.
   - Validar sintaxe e carregamento de módulos do backend (`node --check` em todos os ficheiros alterados + Mocha unit tests que não exigem PG/Mongo ativos, ou suite completa se os serviços estiverem disponíveis).
3. **Builds de Produção & Lint**:
   - Executar `npm run build` nos 4 portais (`portalOrganizaçãoTenant`, `portalClientEmpresa`, `portalBackofficeSis`, `portalSaaS`) para garantir zero erros de bundle/imports.
   - Executar verificação de consistência (`npm run check` na raiz).

---

## 4. Checklist Atômico de Implementação

- [x] **1. Limpeza**: Remover ficheiros `.md`/`.txt` obsoletos e artefatos de build da raiz, pastas `old-06.04.2026` dos portais, `clientRoutes.OLD.js` e scripts ad-hoc da raiz de `backend/`.
- [x] **2. Segurança Backend**: Proteger `debugRoutes`, `debugUserRoutes`, `fixTicketsRoutes`, `emailTest`; restringir rotas debug a `NODE_ENV !== 'production'`; remover rota duplicada `/inventory/statistics`; corrigir precedência do `rateLimit` em `app.js`; aplicar `socketCorsOptions` em `socket/index.js`; limpar `backend/.env.example`.
- [x] **3. Padronização Portas/URLs**: Unificar backend em `4003` e portais em `5173`/`5174`/`5175`/`5176`; corrigir stripping de `/api` em `SocketContext.jsx` (Org & Client) e `TaskDetail.jsx`; alinhar `backend/Dockerfile` e `docker-compose.yml`.
- [x] **4. Governança & Docs**: Corrigir `.gitignore`; reestruturar `package.json` da raiz; atualizar `AGENTS.MD`, `.antigravity/agents.json`, `README.md` e `backend/migrations/README.md`.
- [x] **5. Testes**: Adicionar testes para normalização de URL/Socket (Vitest) e proteção de rotas administrativas/CORS (Mocha).
- [x] **6. Validação (Tester)**: Instalar dependências necessárias, executar `npm run check`, testes Vitest/Mocha e builds dos 4 portais com código de saída `0`.
- [x] **7. DevOps**: Criar branch `feature/cleanup-and-consistency`, commitar, fazer push, atualizar `QaS` com merge limpo e push para disparar deploy em QaS, retornando à branch de trabalho.
