# Plano de Execução — Correção do Deploy Automático em QaS (SSH / Git / CRLF / NVM)

## 1. Objetivo da Tarefa
Corrigir a falha `Process exited with status 1` no workflow `.github/workflows/deploy-qas.yml` (`appleboy/ssh-action@v1.0.3`), garantindo visibilidade completa de erros (`exec 2>&1`), proteção contra `dubious ownership` do Git, gestão resiliente do remote `origin`, limpeza do token temporário após `fetch`, garantia de quebras de linha LF em scripts Linux (`.gitattributes`) e suporte a `nvm`/`sudo` em `scripts/deploy-qas.sh`.

## 2. Ficheiros a Criar/Alterar
- **Criar**: `.gitattributes` (forçar `eol=lf` em `*.sh` e `.github/workflows/*.yml`).
- **Alterar**: `.github/workflows/deploy-qas.yml` (redirecionar stderr para stdout, `safe.directory`, verificação de remote `origin`, limpeza do token após fetch, conversão defensiva de CRLF).
- **Alterar**: `scripts/deploy-qas.sh` (LF puro, carregamento de PATH/NVM em shells SSH não-interativos, suporte condicional a `sudo` para `nginx`/`systemctl`).

## 3. Estratégia de Validação
- Validar sintaxe dos scripts shell e ausência de bytes `\r` (CRLF) em `scripts/deploy-qas.sh` e `.github/workflows/deploy-qas.yml`.
- Executar `npm run check` (`lint:backend` + Vitest + Mocha + 4 builds).

## 4. Checklist Atômico
- [x] Criar `.gitattributes` com `eol=lf` para shell scripts e workflows.
- [x] Atualizar `.github/workflows/deploy-qas.yml` com diagnóstico completo e Git resiliente.
- [x] Atualizar `scripts/deploy-qas.sh` com LF puro, suporte a NVM/PATH e `sudo` condicional.
- [x] Validar ausência de CRLF + `npm run check` (exit code `0`).
- [x] Versionar em `feature/fix-qas-auto-deploy`, fazer push e atualizar `QaS` para disparar novo deploy.
