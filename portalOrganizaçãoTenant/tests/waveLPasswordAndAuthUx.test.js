import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { evaluatePasswordStrength } from '../src/components/PasswordInput.jsx'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT = path.resolve(__dirname, '..', '..')

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8')
}

function collectFiles(dir, extensions = ['.jsx', '.js']) {
  const results = []
  if (!fs.existsSync(dir)) return results
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue
      results.push(...collectFiles(full, extensions))
    } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
      results.push(full)
    }
  }
  return results
}

describe('Onda L - Autenticação, Campos de Senha e Segurança de Inputs (5 Apps)', () => {
  describe('L1. Componente reutilizável PasswordInput & Backoffice Input', () => {
    it.each([
      'portalOrganizaçãoTenant/src/components/PasswordInput.jsx',
      'portalClientEmpresa/src/components/PasswordInput.jsx',
      'portalSaaS/src/components/PasswordInput.jsx',
    ])('%s implementa toggle acessível, deteção de Caps Lock e medidor de força', (relPath) => {
      const src = readRepoFile(relPath)
      expect(src).toContain('EyeOff')
      expect(src).toContain('Eye')
      expect(src).toContain('getModifierState')
      expect(src).toContain('Caps Lock')
      expect(src).toContain('evaluatePasswordStrength')
      expect(src).toContain('aria-label')
      expect(src).toContain('tabIndex={-1}')
    })

    it('portalBackofficeSis Input.jsx integra toggle Eye/EyeOff, Caps Lock e showStrength nativamente', () => {
      const src = readRepoFile('portalBackofficeSis/src/components/common/Input.jsx')
      expect(src).toContain("type === 'password'")
      expect(src).toContain('EyeOff')
      expect(src).toContain('getModifierState')
      expect(src).toContain('Caps Lock')
      expect(src).toContain('showStrength')
      expect(src).toContain('export const evaluatePasswordStrength')
      expect(src).toContain('tabIndex={-1}')
    })

    it('evaluatePasswordStrength classifica corretamente senhas vazias, fracas, razoáveis, boas e fortes', () => {
      expect(evaluatePasswordStrength('')).toMatchObject({ score: 0, label: '' })
      expect(evaluatePasswordStrength('abc').score).toBe(1)
      expect(evaluatePasswordStrength('abcdef').score).toBe(1)
      expect(evaluatePasswordStrength('abcdefgh').score).toBe(2)
      expect(evaluatePasswordStrength('Abcdefgh').score).toBe(3)
      expect(evaluatePasswordStrength('Abcdef1!').score).toBe(4)
      expect(evaluatePasswordStrength('Abcdef1!').label).toBe('Forte')
    })
  })

  describe('L2. Zero campos type="password" cegos em todo o ecossistema', () => {
    it('Org, Client e SaaS não possuem nenhum <input type="password"> estático cego', () => {
      const portals = ['portalOrganizaçãoTenant/src', 'portalClientEmpresa/src', 'portalSaaS/src']
      const rawPasswordInputs = []

      for (const portalDir of portals) {
        for (const file of collectFiles(path.join(ROOT, portalDir), ['.jsx'])) {
          const src = fs.readFileSync(file, 'utf8')
          if (/type\s*=\s*["']password["']/.test(src)) {
            rawPasswordInputs.push(path.relative(ROOT, file))
          }
        }
      }

      expect(rawPasswordInputs).toEqual([])
    })

    it('Backoffice só usa type="password" através do componente <Input> equipado com toggle', () => {
      const files = collectFiles(path.join(ROOT, 'portalBackofficeSis/src'), ['.jsx'])
      const blindNativeInputs = []

      for (const file of files) {
        if (file.endsWith(path.join('common', 'Input.jsx'))) continue
        const src = fs.readFileSync(file, 'utf8')
        // Verifica se existe <input ... type="password" ...> nativo (minúsculo) sem toggle
        if (/<input\b[^>]*type\s*=\s*["']password["']/.test(src)) {
          blindNativeInputs.push(path.relative(ROOT, file))
        }
      }

      expect(blindNativeInputs).toEqual([])
    })

    it('todas as telas críticas de credenciais usam PasswordInput ou showStrength', () => {
      const expectedPasswordInputFiles = [
        'portalOrganizaçãoTenant/src/pages/Login.jsx',
        'portalOrganizaçãoTenant/src/pages/Clients.jsx',
        'portalOrganizaçãoTenant/src/pages/ClientDetails.jsx',
        'portalOrganizaçãoTenant/src/pages/Users.jsx',
        'portalOrganizaçãoTenant/src/pages/Settings.jsx',
        'portalOrganizaçãoTenant/src/components/settings/OmnichannelTab.jsx',
        'portalClientEmpresa/src/pages/Login.jsx',
        'portalClientEmpresa/src/pages/Register.jsx',
        'portalClientEmpresa/src/pages/Users.jsx',
        'portalClientEmpresa/src/components/organization/UsersTab.jsx',
        'portalSaaS/src/pages/OnboardingNew.jsx',
      ]

      for (const relPath of expectedPasswordInputFiles) {
        const src = readRepoFile(relPath)
        expect(src, `${relPath} deve importar e usar PasswordInput`).toContain('PasswordInput')
      }

      expect(readRepoFile('portalBackofficeSis/src/pages/Users/CreateUser.jsx')).toContain('showStrength')
      expect(readRepoFile('portalBackofficeSis/src/pages/Users/EditUser.jsx')).toContain('showStrength')
    })

    it('Desktop Agent possui botão Mostrar/Ocultar senha e aviso de Caps Lock ligados em index.html, themes.css e app.js', () => {
      const html = readRepoFile('desktop-agent/src/renderer/index.html')
      const css = readRepoFile('desktop-agent/src/renderer/themes.css')
      const js = readRepoFile('desktop-agent/src/renderer/app.js')

      expect(html).toContain('id="toggleLoginPasswordBtn"')
      expect(html).toContain('id="loginCapsLockWarning"')
      expect(html).toContain('autocomplete="current-password"')
      expect(css).toContain('.password-input-wrapper')
      expect(css).toContain('.password-toggle-btn')
      expect(css).toContain('.caps-lock-warning')
      expect(js).toContain("getElementById('toggleLoginPasswordBtn')")
      expect(js).toContain("getModifierState('CapsLock')")
      expect(js).toContain("getElementById('loginCapsLockWarning')")
    })
  })

  describe('L3. Polimento de Login, Registo, Tema, AutoComplete e Redirecionamento seguro', () => {
    it('telas de Login (Org, Client, Backoffice) e Register têm ThemeToggle e autoComplete', () => {
      const authScreens = [
        'portalOrganizaçãoTenant/src/pages/Login.jsx',
        'portalClientEmpresa/src/pages/Login.jsx',
        'portalClientEmpresa/src/pages/Register.jsx',
        'portalBackofficeSis/src/pages/Login.jsx',
      ]

      for (const relPath of authScreens) {
        const src = readRepoFile(relPath)
        expect(src, `${relPath} deve incluir ThemeToggle`).toContain('ThemeToggle')
        expect(src, `${relPath} deve configurar autoComplete`).toContain('autoComplete=')
      }
    })

    it('Login do Backoffice deteta Caps Lock, mostra força na redefinição e tem toggle independente em confirmar senha', () => {
      const src = readRepoFile('portalBackofficeSis/src/pages/Login.jsx')
      expect(src).toContain('evaluatePasswordStrength')
      expect(src).toContain('getModifierState')
      expect(src).toContain('Caps Lock está ativado')
      expect(src).toContain('showConfirmPassword')
    })

    it('Client Register usa logo /TDESK.png, mostra toast.error no catch e ativa showStrength', () => {
      const src = readRepoFile('portalClientEmpresa/src/pages/Register.jsx')
      expect(src).toContain('/TDESK.png')
      expect(src).toContain('toast.error')
      expect(src).toContain('showStrength')
    })

    it('Org e Client Login resolvem redirecionamento de contexto para produção sem fallback cego para localhost', () => {
      const orgLogin = readRepoFile('portalOrganizaçãoTenant/src/pages/Login.jsx')
      const clientLogin = readRepoFile('portalClientEmpresa/src/pages/Login.jsx')

      expect(orgLogin).toContain('resolveClientPortalUrl')
      expect(orgLogin).toContain('tdesk-cliente.tatusolutions.com')
      expect(clientLogin).toContain('resolveOrgPortalUrl')
      expect(clientLogin).toContain('tdesk-organizacao.tatusolutions.com')
    })
  })
})
