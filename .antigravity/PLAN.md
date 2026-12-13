# Plano de Correção — Compatibilidade Linux/Windows em `resolveSafeDownloadPath`

## 1. Objetivo
Rejeitar explicitamente barras `/` e contrabarras `\` em `resolveSafeDownloadPath` (`backend/src/modules/downloads/downloadController.js`) para que a proteção contra Path Traversal funcione de forma idêntica em Linux (GitHub Actions / VPS) e Windows.

## 2. Ficheiros a Alterar
- `backend/src/modules/downloads/downloadController.js` — Rejeitar `filename.includes('/') || filename.includes('\\') || filename.includes('\0')` antes de `path.basename`.

## 3. Estratégia de Testes
- Executar `npm run check` (ESLint backend + Vitest + Mocha `securityWave1.test.js` + 4 builds).

## 4. Checklist
- [x] Atualizar `resolveSafeDownloadPath` em `backend/src/modules/downloads/downloadController.js`
- [x] Executar `npm run check` com código `0`
- [x] Versionar em `fix/download-path-guard-linux`, fazer merge em `QaS` e push
