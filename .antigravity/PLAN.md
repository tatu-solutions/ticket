# Plano de Hotfix — Ecrã Branco no Portal Organização (`vendor-antd` Circular Chunk Crash)

## 1. Diagnóstico & Objetivo
- **Sintoma:** Ao abrir `https://tdesk-organizacao.tatusolutions.com/login`, o ecrã fica branco com erro fatal na consola:
  `Uncaught TypeError: Cannot read properties of undefined (reading 'version') at vendor-antd-*.js:14:2144`.
- **Causa Raiz Verificada:**
  1. Em `portalOrganizaçãoTenant/vite.config.js`, a função `manualChunks(id)` separou `antd`/`@ant-design`/`rc-*` em `vendor-antd` e `react`/`react-dom`/`react-router` em `vendor-react`, deixando `\0commonjsHelpers.js` fora do filtro. O Rollup colocou `\0commonjsHelpers.js` dentro de `vendor-antd`, gerando ciclo circular `vendor-react → vendor-antd → vendor-react`.
  2. Como `vendor-react` passou a importar `vendor-antd`, o browser avaliou `vendor-antd` antes de `React` inicializar (`i` = `undefined`), rebentando `Number(React.version.split(".")[0])` logo no arranque de `/login` (e anulando o lazy-loading de `antd`, `recharts`, `jspdf` e `quill`).
  3. Auditoria nos 4 portais detetou o mesmo risco circular em `portalBackofficeSis/vite.config.js` (`vendor-react ↔ vendor-data`).
- **Solução:** Substituir `manualChunks(id)` por `manualChunks` estático em formato de objeto (idêntico ao `portalClientEmpresa`, sem ciclos) nos portais Organização e Backoffice, deixando `antd`, `recharts`, `quill`, `jspdf` e `gantt-task-react` carregarem apenas nos chunks lazy das rotas que os utilizam.

## 2. Ficheiros a Criar / Alterar
- **Alterar:** `portalOrganizaçãoTenant/vite.config.js`
- **Alterar:** `portalBackofficeSis/vite.config.js`
- **Alterar:** `portalOrganizaçãoTenant/index.html` (adicionar `<meta name="mobile-web-app-capable" content="yes" />`)
- **Alterar:** `portalClientEmpresa/index.html` (adicionar `<meta name="mobile-web-app-capable" content="yes" />`)
- **Criar:** `portalOrganizaçãoTenant/tests/buildChunksIntegrity.test.js`

## 3. Estratégia de Testes e Validação
1. Executar build de produção dos 4 portais e rodar verificador DFS em todos os ficheiros `dist/assets/*.js` garantindo **0 ciclos circulares** entre chunks.
2. Verificar via teste automatizado Vitest (`buildChunksIntegrity.test.js`) que as configurações Vite não possuem `manualChunks` problemático e que os bundles construídos não têm ciclos ES Module.
3. Executar `npm run check` completo (ESLint Backend + Vitest + Mocha + 4/4 builds) com exit code `0`.

## 4. Checklist Atômico
- [ ] Corrigir `manualChunks` em `portalOrganizaçãoTenant/vite.config.js` e `portalBackofficeSis/vite.config.js`.
- [ ] Adicionar meta `mobile-web-app-capable` nos `index.html` de Organização e Cliente.
- [ ] Criar `portalOrganizaçãoTenant/tests/buildChunksIntegrity.test.js`.
- [ ] Validar `npm run build:all` + auditoria DFS de 0 ciclos nos 4 portais + `npm run check` (exit code `0`).
- [ ] Versionar em `fix/org-portal-vendor-antd-circular-chunk`, push, merge/push em `QaS` e voltar à branch.
