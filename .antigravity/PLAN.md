# Plano de Implementação — Onda H: Portal SaaS (Conversão, Dark Mode, Responsividade & Limpeza)

## 1. Objetivo da Tarefa
Eliminar bugs visuais de alto impacto no Portal SaaS (footers duplicados em `/features` e `/pricing`, Newsletter decorativa inoperante, dropdown sem fecho fora/ESC, stepper de Onboarding com overflow mobile e Contact sem feedback visual), consolidar suporte completo a Dark Mode em todas as páginas (incluindo `/onboarding`) e remover os 16 ficheiros legados/mortos sem rota ativa.

## 2. Ficheiros a Criar, Alterar e Remover

### Criar
- `portalOrganizaçãoTenant/tests/waveHSaasPortalUx.test.js`

### Alterar
- `portalSaaS/src/index.css` — expandir overrides semânticos de Dark Mode (superfícies, gradientes claros, callouts, bordas e inputs/selects/textareas).
- `portalSaaS/src/App.jsx` — substituir 404 estático por página 404 elegante com suporte a Dark Mode e botões de retorno (**Voltar ao Início** / **Ver Preços**).
- `portalSaaS/src/components/Header.jsx` — fecho do dropdown "Entrar no Portal" ao clicar fora e via tecla `ESC`, suporte completo a Dark Mode nos links/dropdown/menu mobile, e URLs de fallback corretas (`tdesk-organizacao.tatusolutions.com` / `tdesk-cliente.tatusolutions.com`).
- `portalSaaS/src/components/Footer.jsx` — tornar o formulário de Newsletter funcional via `saasAPI.sendContact` com validação e toast; atualizar copyright dinâmico e remover links `tatuticket` e dados fictícios do Brasil.
- `portalSaaS/src/pages/Contact.jsx` — adicionar feedback `toast.success`/`toast.error` no envio, carregar dados dinâmicos de contacto de `getLandingPageConfig()` e melhorar Dark Mode.
- `portalSaaS/src/pages/Features.jsx` — remover o `<footer>` duplicado (já fornecido pelo `Layout`) e ajustar Dark Mode/responsividade.
- `portalSaaS/src/pages/Pricing.jsx` — remover o `<footer>` duplicado, trocar `scale-105` por `md:scale-105` para evitar corte lateral em mobile, remover `console.log` de debug e melhorar Dark Mode.
- `portalSaaS/src/pages/Home.jsx` — trocar `scale-105` por `md:scale-105`, tornar grelha de estatísticas e hero responsivos em 320–375px (`gap-4 sm:gap-8`, `text-2xl sm:text-4xl`), e adicionar classes `dark:` no carrossel de clientes e cartões.
- `portalSaaS/src/pages/OnboardingNew.jsx` — adicionar `<ThemeToggle />` no cabeçalho do onboarding, corrigir overflow horizontal do stepper em mobile (`w-8 h-8 sm:w-12 sm:h-12`, conectores flexíveis, rótulo compacto em mobile), melhorar Dark Mode em alertas/cards e remover `console.log`.

### Remover (16 Ficheiros Mortos Verificados com 0 Importações Ativas)
- `portalSaaS/src/pages/Onboarding.jsx`
- `portalSaaS/src/pages/Trial.jsx`
- `portalSaaS/src/pages/SaasDashboard.jsx`
- `portalSaaS/src/components/saas/Analytics.jsx`
- `portalSaaS/src/components/saas/DashboardOverview.jsx`
- `portalSaaS/src/components/saas/Organizations.jsx`
- `portalSaaS/src/components/saas/SaasSettings.jsx`
- `portalSaaS/src/components/saas/UserManagement.jsx`
- `portalSaaS/src/components/onboarding/AdminUserStep.jsx`
- `portalSaaS/src/components/onboarding/CompanyInfoStep.jsx`
- `portalSaaS/src/components/onboarding/ConfigurationStep.jsx`
- `portalSaaS/src/components/onboarding/PaymentStep.jsx`
- `portalSaaS/src/components/onboarding/StepProgress.jsx`
- `portalSaaS/src/components/onboarding/SuccessStep.jsx`
- `portalSaaS/src/components/onboarding/SummaryStep.jsx`
- `portalSaaS/src/components/payments/PaymentStep.jsx`

## 3. Estratégia de Testes
- **Vitest (`portalOrganizaçãoTenant/tests/waveHSaasPortalUx.test.js`):**
  1. Garantir que `Features.jsx` e `Pricing.jsx` não renderizam `<footer>` duplicado.
  2. Garantir que `Footer.jsx` tem Newsletter funcional (`onSubmit` + `saasAPI.sendContact`), zero `tatuticket` e copyright dinâmico.
  3. Garantir que `Header.jsx` fecha o dropdown por click-outside/`Escape` e suporta `dark:`.
  4. Garantir que `Home.jsx` e `Pricing.jsx` aplicam `md:scale-105` (nunca `scale-105` sem breakpoint) e `OnboardingNew.jsx` inclui `ThemeToggle` e stepper responsivo.
  5. Garantir que `Contact.jsx` dá feedback `toast` e `App.jsx` tem 404 navegável com link para `/`.
  6. Garantir que todos os 16 ficheiros legados/mortos foram removidos e zero `tatuticket` ou `console.log` de debug restam em `portalSaaS/src`.
- **Validação Completa:** `npm run check` + `npm --prefix backend run test:unit:fast` + `buildChunksIntegrity.test.js` pós-build.

## 4. Checklist Atómico
- [ ] Atualizar `index.css`, `App.jsx`, `Header.jsx`, `Footer.jsx` e `Contact.jsx` no Portal SaaS.
- [ ] Remover footers duplicados e melhorar responsividade/Dark Mode em `Features.jsx`, `Pricing.jsx`, `Home.jsx` e `OnboardingNew.jsx`.
- [ ] Remover os 16 ficheiros órfãos do Portal SaaS.
- [ ] Criar suite Vitest `waveHSaasPortalUx.test.js`.
- [ ] Executar `npm run check` + verificação pós-build com exit code `0`.
- [ ] Criar branch `feat/wave-h-saas-portal-ux`, push, merge em `QaS` e push para deploy.
