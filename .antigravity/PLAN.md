# Plano de Execução — Correção do Endpoint `/api/plans/public` (Planos no Portal SaaS)

## 1. Objetivo da Tarefa
Corrigir a regressão em `GET /api/plans/public` (`backend/src/modules/plans/planController.js`), que passou a devolver o modelo Sequelize bruto (`monthlyPrice`, `displayName`, `featuresText: []`) sem os campos formatados esperados pelo `portalSaaS` (`Home.jsx`, `Pricing.jsx`, `OnboardingNew.jsx`): `name` (displayName), `planId`, `priceValue`, `price`, `currencySymbol`, `highlighted` e `features`.

## 2. Ficheiros a Criar/Alterar
- **Alterar**: `backend/src/modules/plans/planController.js` — exportar `formatPublicPlan` e restaurar a formatação completa em `getPublicPlans` mantendo compatibilidade com os campos novos e antigos.
- **Criar**: `backend/tests/unit/publicPlans.test.js` — testes unitários para formatação de preço, moeda, limites e geração automática de `features`.
- **Alterar**: `backend/package.json` — incluir `tests/unit/publicPlans.test.js` em `test:unit:fast`.

## 3. Estratégia de Testes
- Executar `npm run lint:backend` (ESLint 0 erros).
- Executar `npm test` (Vitest 27 tests + Mocha `securityRoutes`, `corsConfig`, `publicPlans`).
- Executar `npm run check` (`lint:backend` + `test` + build dos 4 portais).

## 4. Checklist Atômico
- [x] Implementar `formatPublicPlan` e atualizar `getPublicPlans` em `backend/src/modules/plans/planController.js`.
- [x] Criar `backend/tests/unit/publicPlans.test.js` e adicionar ao `test:unit:fast`.
- [x] Executar `npm run check` (100% aprovação, exit code `0`).
- [x] Versionar em `feature/fix-public-plans-format`, fazer push e atualizar `QaS`.
