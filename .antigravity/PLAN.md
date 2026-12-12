# Plano de Execução — Modo Claro, Escuro e Padrão do Sistema em Todos os 4 Portais

## 1. Objetivo da Tarefa
Implementar suporte completo e consistente a **Modo Claro (`light`)**, **Modo Escuro (`dark`)** e **Padrão do Sistema (`system`)** — com detecção automática via `prefers-color-scheme` como padrão inicial e sincronização em tempo real com alterações do sistema operativo — em todos os 4 portais web do T-Desk:
1. `portalOrganizaçãoTenant`
2. `portalClientEmpresa`
3. `portalBackofficeSis`
4. `portalSaaS`

## 2. Ficheiros a Criar e Alterar

### 2.1. Portal Organização (`portalOrganizaçãoTenant`)
- **Alterar**: `portalOrganizaçãoTenant/src/store/themeStore.js` (suporte a `themeMode: 'system' | 'light' | 'dark'`, `theme` resolvido, listener `matchMedia`, `initTheme`, `setThemeMode`, `setTheme`, `toggleTheme`).
- **Criar**: `portalOrganizaçãoTenant/src/components/ThemeToggle.jsx` (seletor Claro / Escuro / Sistema com ícones `Sun`, `Moon`, `Monitor`).
- **Alterar**: `portalOrganizaçãoTenant/src/components/Header.jsx` (usar `ThemeToggle`), `portalOrganizaçãoTenant/src/main.jsx` (chamar `initTheme()` no arranque).
- **Criar**: `portalOrganizaçãoTenant/tests/themeStore.test.js` (testes Vitest cobrindo padrão `'system'`, troca para `'light'`/`'dark'`, `toggleTheme` e atualização automática via `matchMedia`).

### 2.2. Portal Cliente (`portalClientEmpresa`)
- **Alterar**: `portalClientEmpresa/src/store/themeStore.js` (mesma arquitetura `'system' | 'light' | 'dark'` + listener `matchMedia`).
- **Criar**: `portalClientEmpresa/src/components/ThemeToggle.jsx`.
- **Alterar**: `portalClientEmpresa/src/components/Header.jsx` (usar `ThemeToggle`), `portalClientEmpresa/src/main.jsx` (chamar `initTheme()` no arranque).

### 2.3. Portal Backoffice (`portalBackofficeSis`)
- **Alterar**: `portalBackofficeSis/src/store/themeStore.js` (mesma arquitetura `'system' | 'light' | 'dark'` + listener `matchMedia`, mantendo `export default useThemeStore` e `export { useThemeStore }`).
- **Criar**: `portalBackofficeSis/src/components/layout/ThemeToggle.jsx`.
- **Alterar**: `portalBackofficeSis/src/components/layout/Header.jsx` (usar `ThemeToggle`), `portalBackofficeSis/src/main.jsx` (chamar `initTheme()` no arranque), `portalBackofficeSis/src/index.css` (base dark mode `color-scheme` e cores de fundo/texto).

### 2.4. Portal SaaS (`portalSaaS`)
- **Alterar**: `portalSaaS/tailwind.config.js` (ativar `darkMode: 'class'`).
- **Criar**: `portalSaaS/src/store/themeStore.js` e `portalSaaS/src/components/ThemeToggle.jsx`.
- **Alterar**: `portalSaaS/src/main.jsx` (chamar `initTheme()`), `portalSaaS/src/index.css` (suporte dark mode global e superfícies), `portalSaaS/src/components/Layout.jsx`, `portalSaaS/src/components/Header.jsx` (incluir `ThemeToggle` em desktop e mobile).

## 3. Estratégia de Testes e Validação
- Executar `npm run test:org` (Vitest incluindo novo `tests/themeStore.test.js` cobrindo detecção de SO, alternância e reação a `matchMedia`).
- Executar `npm run check` (`lint:backend` + Vitest + Mocha + build de produção dos 4 portais).
- Validar ESLint nos ficheiros novos/alterados de `portalBackofficeSis`.

## 4. Checklist Atômico
- [x] Atualizar `themeStore.js`, criar `ThemeToggle.jsx` e atualizar `Header.jsx` + `main.jsx` no `portalOrganizaçãoTenant`.
- [x] Atualizar `themeStore.js`, criar `ThemeToggle.jsx` e atualizar `Header.jsx` + `main.jsx` no `portalClientEmpresa`.
- [x] Atualizar `themeStore.js`, criar `ThemeToggle.jsx` e atualizar `Header.jsx` + `main.jsx` + `index.css` no `portalBackofficeSis`.
- [x] Ativar `darkMode: 'class'`, criar `themeStore.js` + `ThemeToggle.jsx` e atualizar `Layout.jsx`, `Header.jsx`, `main.jsx` e `index.css` no `portalSaaS`.
- [x] Criar `portalOrganizaçãoTenant/tests/themeStore.test.js`.
- [x] Executar `npm run check` + ESLint até 100% aprovação (exit code `0`).
- [x] Versionar em `feature/global-theme-mode`, fazer push e atualizar `QaS`.
