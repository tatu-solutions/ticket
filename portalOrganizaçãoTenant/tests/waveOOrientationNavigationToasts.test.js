import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT = path.resolve(__dirname, '..', '..')

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8')
}

describe('Onda O - Orientação, Navegação, Mobile Tabs & Toasts Adaptativos', () => {
  describe('O1. ThemedToaster adaptativo ao tema Claro/Escuro nos 4 portais', () => {
    it.each([
      ['portalOrganizaçãoTenant/src/components/ThemedToaster.jsx', 'portalOrganizaçãoTenant/src/App.jsx'],
      ['portalClientEmpresa/src/components/ThemedToaster.jsx', 'portalClientEmpresa/src/App.jsx'],
      ['portalBackofficeSis/src/components/common/ThemedToaster.jsx', 'portalBackofficeSis/src/App.jsx'],
      ['portalSaaS/src/components/ThemedToaster.jsx', 'portalSaaS/src/App.jsx'],
    ])('%s reage à classe .dark via MutationObserver e é usado em %s', (toasterPath, appPath) => {
      const toasterSrc = readRepoFile(toasterPath)
      const appSrc = readRepoFile(appPath)

      expect(toasterSrc).toContain('MutationObserver')
      expect(toasterSrc).toContain("classList.contains('dark')")
      expect(toasterSrc).toContain('Toaster')
      expect(appSrc).toContain('<ThemedToaster />')
      expect(appSrc).not.toContain('<Toaster')
    })
  })

  describe('O2. Títulos dinâmicos no browser (document.title) nos 4 portais + #TKT nos detalhes', () => {
    it.each([
      ['portalOrganizaçãoTenant/src/components/PageTitleManager.jsx', 'portalOrganizaçãoTenant/src/App.jsx'],
      ['portalClientEmpresa/src/components/PageTitleManager.jsx', 'portalClientEmpresa/src/App.jsx'],
      ['portalBackofficeSis/src/components/common/PageTitleManager.jsx', 'portalBackofficeSis/src/App.jsx'],
      ['portalSaaS/src/components/PageTitleManager.jsx', 'portalSaaS/src/App.jsx'],
    ])('%s atualiza document.title por rota e está montado em %s', (titlePath, appPath) => {
      const titleSrc = readRepoFile(titlePath)
      const appSrc = readRepoFile(appPath)

      expect(titleSrc).toContain('document.title')
      expect(titleSrc).toContain('useLocation')
      expect(appSrc).toContain('<PageTitleManager />')
    })

    it('TicketDetail (Org e Cliente) inclui o número do ticket em document.title', () => {
      const orgTicket = readRepoFile('portalOrganizaçãoTenant/src/pages/TicketDetail.jsx')
      const clientTicket = readRepoFile('portalClientEmpresa/src/pages/TicketDetail.jsx')

      expect(orgTicket).toContain('document.title = `#${ticket.ticketNumber}')
      expect(clientTicket).toContain('document.title = `#${ticket.ticketNumber}')
    })
  })

  describe('O3. Portal Cliente - Breadcrumbs estruturais e CommandPalette (Ctrl+K)', () => {
    it('CommandPalette existe, responde a Ctrl+K e está montado no Layout', () => {
      const paletteSrc = readRepoFile('portalClientEmpresa/src/components/CommandPalette.jsx')
      const layoutSrc = readRepoFile('portalClientEmpresa/src/components/Layout.jsx')
      const headerSrc = readRepoFile('portalClientEmpresa/src/components/Header.jsx')

      expect(paletteSrc).toContain("e.key.toLowerCase() === 'k'")
      expect(paletteSrc).toContain('tdesk-client:open-command-palette')
      expect(layoutSrc).toContain('<CommandPalette />')
      expect(headerSrc).toContain('aria-label="Navegação estrutural"')
      expect(headerSrc).toContain('Ctrl+K')
    })
  })

  describe('O4. Portal Backoffice - Sidebar recolhível persistente no Desktop + Breadcrumbs', () => {
    it('Layout persiste colapso em localStorage, Sidebar suporta collapsed/toggle e Header tem Breadcrumbs', () => {
      const layoutSrc = readRepoFile('portalBackofficeSis/src/components/layout/Layout.jsx')
      const sidebarSrc = readRepoFile('portalBackofficeSis/src/components/layout/Sidebar.jsx')
      const headerSrc = readRepoFile('portalBackofficeSis/src/components/layout/Header.jsx')

      expect(layoutSrc).toContain('tdesk-backoffice-sidebar-collapsed')
      expect(layoutSrc).toContain('collapsed={desktopCollapsed}')
      expect(sidebarSrc).toContain('onToggleCollapse')
      expect(sidebarSrc).toContain('Recolher barra lateral')
      expect(sidebarSrc).toContain('lg:w-20')
      expect(headerSrc).toContain('aria-label="Navegação estrutural"')
    })
  })

  describe('O5. 5 Barras de Tabs Mobile com overflow-x-auto e whitespace-nowrap', () => {
    it.each([
      'portalOrganizaçãoTenant/src/pages/Profile.jsx',
      'portalOrganizaçãoTenant/src/pages/InventoryDetail.jsx',
      'portalOrganizaçãoTenant/src/pages/Reports.jsx',
      'portalOrganizaçãoTenant/src/pages/ServiceCatalog.jsx',
      'portalBackofficeSis/src/pages/Organizations/OrganizationDetail.jsx',
    ])('%s protege a barra horizontal de tabs com overflow-x-auto e whitespace-nowrap', (relPath) => {
      const src = readRepoFile(relPath)
      expect(src).toContain('overflow-x-auto')
      expect(src).toContain('whitespace-nowrap')
      expect(src).toContain('min-w-max')
    })
  })
})
