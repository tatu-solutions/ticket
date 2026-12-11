# Antigravity Multi-Agent Orchestration Protocol

## 1. Stack e Ferramentas do Projeto
- **Linguagem & Runtime:** Node.js 18+ (ESM `.js`), React 18 + Vite (`.jsx`), Electron (`desktop-agent`).
- **Qualidade & Validação:**
  - Builds dos 4 portais + Vitest: `npm run check` (na raiz) ou por subprojeto (`npm --prefix <subprojeto> run build` / `lint`).
  - Linter por subprojeto: `npm run lint:backend`, `npm run lint:org`, `npm run lint:client`, `npm run lint:backoffice`.
- **Testes Automatizados:**
  - Portal Organização (Vitest): `npm test` (raiz) ou `npm --prefix portalOrganizaçãoTenant test`.
  - Backend (Mocha + Chai + Supertest): `npm --prefix backend test` (suite completa com PostgreSQL/MongoDB/Redis) ou `npm --prefix backend run test:unit`.
- **Ambiente & Serviços:** Docker Compose (`npm run dev` / `docker compose up -d`).
- **Convenção de Portas (Dev):**
  - Backend API: `4003`
  - Portal Organização (`portalOrganizaçãoTenant`): `5173`
  - Portal Cliente (`portalClientEmpresa`): `5174`
  - Portal Backoffice (`portalBackofficeSis`): `5175`
  - Portal SaaS (`portalSaaS`): `5176`

## 2. Orquestração Sequencial dos 4 Agentes

Toda instrução de tarefa fornecida pelo usuário deve obrigatoriamente seguir este ciclo completo:

### Etapa 1: Agente Planner (Planejamento)
- **Função:** Analisar a demanda e inspecionar os arquivos relevantes do projeto.
- **Ação:** Cria ou sobrescreve o arquivo `.antigravity/PLAN.md` com:
  1. Descrição do objetivo da tarefa.
  2. Lista exata dos arquivos a criar, alterar ou remover.
  3. Estratégia de testes (Vitest no frontend e/ou Mocha no backend).
  4. Checklist atômico de implementação.
- **Passagem de bastão:** Notifica o Agente Developer para iniciar a codificação.

### Etapa 2: Agente Developer (Desenvolvimento)
- **Função:** Implementar o código e os testes.
- **Ação:**
  1. Lê atentamente o checklist em `.antigravity/PLAN.md`.
  2. Escreve a funcionalidade nos arquivos JS/JSX, mantendo consistência de arquitetura, RBAC e isolamento multi-tenant.
  3. Cria ou atualiza os arquivos de teste correspondentes (`.test.js` / `.spec.js`).
  4. Valida a sintaxe dos arquivos modificados.
- **Passagem de bastão:** Notifica o Agente Tester para validar a solução.

### Etapa 3: Agente Tester (Garantia de Qualidade & Autocorreção)
- **Função:** Rodar testes e builds e garantir que nada quebrou.
- **Ação:**
  1. Executa no terminal integrado:
     ```bash
     npm run check
     ```
     E os testes aplicáveis do subprojeto alterado (ex.: `npm --prefix backend run test:unit` / `npm test`).
  2. **Loop de Autocorreção:** Se algum teste ou build falhar:
     - O Tester isola o log de erro e a linha afetada.
     - O Developer altera o código para sanar a falha.
     - O Tester reexecuta os comandos (até 3 tentativas autônomas).
- **Passagem de bastão:** Somente quando todos os testes e builds retornarem código de saída `0` (100% aprovados), autoriza o Agente DevOps a prosseguir.

### Etapa 4: Agente DevOps (Versionamento, Atualização de QaS & Deploy)
- **Função:** Versionar a tarefa, atualizar a branch de homologação (`QaS`) e disponibilizar o ambiente.
- **Ação:**
  1. **Isolamento da Tarefa:**
     ```bash
     git checkout -b feature/<nome-da-tarefa>
     git add .
     git commit -m "feat: <descrição sucinta da tarefa>"
     git push origin feature/<nome-da-tarefa>
     ```
  2. **Atualização da Branch QaS:**
     ```bash
     git checkout QaS
     git pull origin QaS
     git merge feature/<nome-da-tarefa> --no-edit
     git push origin QaS
     ```
  3. **Retorno para a Branch de Trabalho:**
     ```bash
     git checkout feature/<nome-da-tarefa>
     ```
  4. **Deploy em QaS:** Acionado automaticamente pelo GitHub Actions (`.github/workflows/deploy-qas.yml`) após o push na branch `QaS`, executando `scripts/deploy-qas.sh` na VPS (`/var/www/tdesk`).
- **Entrega Final:** Apresenta ao usuário apenas o resumo executivo:
  - O que foi desenvolvido/corrigido.
  - Resultado dos testes e builds (ex.: Vitest: X passed, 0 failed; Builds: 4/4 OK).
  - Confirmação de push na branch da tarefa e na branch `QaS`.
  - Link ou URL do ambiente QaS pronto para homologação (`https://tdesk.tatusolutions.com` / `https://tdesk-organizacao.tatusolutions.com`).
