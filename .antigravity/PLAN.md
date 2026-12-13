# Plano de Implementação — Onda 6: Desktop Agent (Electron) & DevOps Zero-Downtime (P2)

## 1. Objetivo
Blindar o Desktop Agent (Electron) contra execução remota arbitrária (RCE) e melhorar a resiliência operacional do ambiente QaS/Produção com healthcheck pós-deploy, script de backup automático (PostgreSQL + MongoDB + Uploads) e `docker-compose.yml` endurecido.

## 2. Ficheiros a Criar / Alterar
- **Desktop Agent (`desktop-agent`)**
  - `desktop-agent/src/main/main.js` — Validar protocolo `https:`/`http:` em `ipcMain.handle('open-external')` (bloqueando RCE via `file://`, `ms-msdt:`, `cmd:`, etc.).
  - `desktop-agent/src/modules/remoteAccess.js` — Desativar execução arbitrária de shell em `remote:execute-command` (substituir por allowlist estrita de comandos de diagnóstico somente leitura ou rejeição segura, eliminando RCE).
- **DevOps, Backup & Docker**
  - `scripts/deploy-qas.sh` — Adicionar healthcheck HTTP (`http://127.0.0.1:4003/api/health`) com retries após reload do PM2.
  - `scripts/backup-vps.sh` — Criar script de backup automático diário (PostgreSQL `pg_dump` gzip, MongoDB `mongodump` opcional, `backend/uploads` tar.gz e rotação automática de retenção de 14 dias).
  - `docker-compose.yml` — Substituir `JWT_SECRET` hardcoded por `${JWT_SECRET}` e adicionar `healthcheck` no serviço `backend`.
- **Testes Automatizados**
  - `backend/tests/unit/wave6DesktopDevops.test.js` + `backend/package.json` — Testes validando proteção de `open-external`, bloqueio de RCE em `remoteAccess.js`, healthcheck em `deploy-qas.sh`, existência de `backup-vps.sh` e ausência de `JWT_SECRET` hardcoded em `docker-compose.yml`.

## 3. Estratégia de Testes
- Executar `npm run check` (ESLint backend + Vitest + Mocha unitários + Build dos 4 portais).

## 4. Checklist Atômico de Implementação
- [x] Validar URL `http:`/`https:` em `desktop-agent/src/main/main.js` (`open-external`)
- [x] Eliminar RCE em `desktop-agent/src/modules/remoteAccess.js` (`remote:execute-command`)
- [x] Adicionar healthcheck pós-deploy em `scripts/deploy-qas.sh`
- [x] Criar `scripts/backup-vps.sh` (Postgres + MongoDB + Uploads + retenção)
- [x] Corrigir `JWT_SECRET` e adicionar healthcheck em `docker-compose.yml`
- [x] Criar `backend/tests/unit/wave6DesktopDevops.test.js` e validar `npm run check` com código `0`
- [x] Versionar em `feature/wave6-desktop-devops`, fazer merge em `QaS` e push
