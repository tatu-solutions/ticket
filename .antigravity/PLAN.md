# Plano de Execução — Limpeza Residual, ESLint no Backend, Compatibilidade Windows nos Testes e Upgrade do CI/CD

## 1. Objetivo da Tarefa

Executar os passos **2 (Limpeza Residual)** e **3 (Fortalecer CI/CD & Qualidade de Código)**:
1. Remover os resíduos remanescentes fora da raiz (`backend/old-06.04.2026/`, `backend/src/modules/clients/clientController.OLD.js`, e os 6 `.md` temporários na raiz da `QaS` + 2 `.md` auxiliares na raiz de `backend/`).
2. Configurar **ESLint** funcional no `backend` (`backend/.eslintrc.cjs` e `backend/.eslintignore`) para que `npm run lint:backend` passe com código de saída `0`.
3. Tornar os scripts de teste do `backend` **compatíveis com Windows e Linux/macOS** usando `cross-env` (substituindo `NODE_ENV=test` inline) e garantindo `--exit` nos testes unitários.
4. Evoluir [.github/workflows/ci.yml](file:///d:/Dev/ticket/.github/workflows/ci.yml) para:
   - Acionar também na branch `QaS` (`[ main, QaS, develop ]`).
   - Executar **Vitest** (`npm test`) no job do `portalOrganizaçãoTenant`.
   - Compilar **todos os 4 portais** (`portalOrganizaçãoTenant`, `portalClientEmpresa`, `portalBackofficeSis`, `portalSaaS`) com `VITE_API_URL=http://localhost:4003/api`.
   - Validar o linter do `backend` sem fallback silencioso.

---

## 2. Lista Exata de Ficheiros

### 2.1. Ficheiros/Diretórios a Remover
- `backend/old-06.04.2026/` (366 ficheiros de backup obsoleto)
- `backend/src/modules/clients/clientController.OLD.js`
- 6 `.md` temporários na raiz da `QaS`:
  - `CORRECAO-IMPORTACAO-ORGANIZATION.md`
  - `IMPLEMENTACAO-FRONTEND-GESTAO-PLANOS.md`
  - `IMPLEMENTACAO-GESTAO-PLANOS-COMPLETA.md`
  - `IMPLEMENTACAO-LIMITACAO-VISUAL-PLANOS.md`
  - `IMPLEMENTACAO-LOGIN-BACKOFFICE-PROVIDER.md`
  - `RESUMO-IMPLEMENTACAO-GESTAO-PLANOS-FINAL.md`
- 2 `.md` auxiliares soltos na raiz de `backend/`:
  - `backend/EXEMPLO-USO-FEATURE-MIDDLEWARE.md`
  - `backend/LISTA-COMPLETA-FUNCIONALIDADES-SISTEMA.md`

### 2.2. Ficheiros a Criar
- `backend/.eslintrc.cjs` — configuração ESLint v8 para Node.js 18+ ESM (foco em bugs reais: syntax, `no-undef`, `no-dupe-keys`, `no-unreachable`, `no-const-assign`, `no-redeclare`, etc., sem quebrar código legado com warnings cosméticos).
- `backend/.eslintignore` — ignorar `node_modules/`, `coverage/`, `logs/`, `uploads/`, `src/migrations/`, `src/database/migrations/`.
- `backend/tests/unit/corsConfig.test.js` — teste unitário cobrindo `corsOptions` e `socketCorsOptions` (`backend/src/config/cors.js`).

### 2.3. Ficheiros a Alterar
- `backend/package.json` & `backend/package-lock.json` — adicionar `cross-env` em `devDependencies`, atualizar scripts `test*` para usar `cross-env NODE_ENV=test` e `lint` para `eslint src`.
- `package.json` (raiz) — incluir `lint:backend` no script `check` (`npm run lint:backend && npm run test:org && npm run build:all`).
- `.github/workflows/ci.yml` — incluir `QaS`, adicionar Vitest, adicionar builds de `portalBackofficeSis` e `portalSaaS`, atualizar `VITE_API_URL` para `http://localhost:4003/api`.

---

## 3. Estratégia de Testes e Validação

1. **Linter Backend**: executar `npm run lint:backend` e corrigir quaisquer erros reais encontrados (exit code `0`).
2. **Testes Unitários Backend (Windows-compatível via `cross-env`)**: executar `npm --prefix backend run test:unit` (ou testes unitários diretos `securityRoutes.test.js` + `corsConfig.test.js`) via `cross-env NODE_ENV=test` com exit code `0`.
3. **Validação completa na raiz**: executar `npm run check` (`lint:backend` + Vitest no Portal Organização + builds dos 4 portais) e garantir 100% aprovação (exit code `0`).

---

## 4. Checklist Atômico de Implementação

- [x] **1. Limpeza residual**: remover `backend/old-06.04.2026/`, `clientController.OLD.js`, os 6 `.md` da raiz e os 2 `.md` da raiz de `backend/`.
- [x] **2. ESLint Backend**: criar `backend/.eslintrc.cjs` e `backend/.eslintignore`; executar `npm run lint:backend` e sanar eventuais erros reais encontrados.
- [x] **3. Compatibilidade Windows & Testes Backend**: instalar `cross-env` em `backend`, atualizar scripts `test*` e `lint` em `backend/package.json`, criar `backend/tests/unit/corsConfig.test.js`.
- [x] **4. Upgrade CI/CD & Root `package.json`**: atualizar `.github/workflows/ci.yml` (branch `QaS`, Vitest, 4 portais, porta `4003`, ESLint backend) e atualizar `check` em `package.json` da raiz.
- [x] **5. Validação (Tester)**: executar `npm run check` + testes unitários do backend (`securityRoutes.test.js`, `corsConfig.test.js`) até 100% aprovação (exit code `0`).
- [x] **6. DevOps**: commitar e fazer push em `feature/ci-and-residual-cleanup`, atualizar e fazer push em `QaS`, e retornar à branch de trabalho.
