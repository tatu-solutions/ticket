import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import { sanitizeHtml, stripHtmlSafe } from '../src/utils/sanitizeHtml'

const srcRoot = path.resolve(__dirname, '../src')
const readPortalSrc = (rel) => fs.readFileSync(path.resolve(srcRoot, rel), 'utf8')

const walkSourceFiles = (dir) => {
  const results = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...walkSourceFiles(fullPath))
    } else if (entry.name.endsWith('.js') || entry.name.endsWith('.jsx')) {
      results.push(fullPath)
    }
  }
  return results
}

describe('Wave C — Portal da Organização (UX, Dark Mode, Modais, Responsividade & Navegação)', () => {
  it('elimina 100% dos diálogos nativos (alert/confirm/prompt), larguras fixas min-w-[400/500/600px] e classes Tailwind dinâmicas quebradas', () => {
    const files = walkSourceFiles(srcRoot)
    const violations = []

    const nativeDialogRegex = /(?<!Modal\.)\b(window\.)?(alert|confirm|prompt)\s*\(/
    const fixedWidthRegex = /min-w-\[(4|5|6|7|8)\d\dpx\]/
    const dynamicTailwindRegex = /(bg|text|border)-\$\{/

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8')
      const rel = path.relative(srcRoot, file)

      if (nativeDialogRegex.test(content)) {
        violations.push(`native dialog in ${rel}`)
      }
      if (fixedWidthRegex.test(content)) {
        violations.push(`fixed modal width in ${rel}`)
      }
      if (dynamicTailwindRegex.test(content)) {
        violations.push(`dynamic Tailwind interpolation in ${rel}`)
      }
      if (content.includes('Última Visto')) {
        violations.push(`typo "Última Visto" in ${rel}`)
      }
    }

    expect(violations).toEqual([])
  })

  it('protege /settings e /subscription em App.jsx, alinha Sidebar/Header/ContextSwitcher/SubscriptionAlert e fecha Modal no backdrop', () => {
    const appSrc = readPortalSrc('App.jsx')
    expect(appSrc).toContain('path="/settings" element={<ProtectedRoute permission="settings.view"><Settings /></ProtectedRoute>}')
    expect(appSrc).toContain('path="/subscription" element={<ProtectedRoute permission="settings.view"><Subscription /></ProtectedRoute>}')
    expect(appSrc).not.toContain('permission="reports.read"')

    const modalSrc = readPortalSrc('components/Modal.jsx')
    expect(modalSrc).toContain('onClick={onClose}')
    expect(modalSrc).toContain('e.stopPropagation()')

    const sidebarSrc = readPortalSrc('components/Sidebar.jsx')
    expect(sidebarSrc).toContain('filteredBottomMenuItems')
    expect(sidebarSrc).toContain('toggleGroup(')
    expect(sidebarSrc).not.toContain("permission: 'reports.read'")

    const ctxSrc = readPortalSrc('components/ContextSwitcher.jsx')
    expect(ctxSrc).not.toContain("hostname.includes('organizacao')")
    expect(ctxSrc).toContain("const currentPortal = 'organization'")

    const alertSrc = readPortalSrc('components/SubscriptionAlert.jsx')
    expect(alertSrc).toContain('CACHE_TTL_MS')
    expect(alertSrc).toContain("hasPermission('settings.view')")

    const headerSrc = readPortalSrc('components/Header.jsx')
    expect(headerSrc).toContain("'org-manager'")
    expect(headerSrc).toContain("'org-technician'")
  })

  it('corrige Dark Mode em RoleManagement (AntD darkAlgorithm), Dashboard Tooltip, Subscription, PaymentHistory e Relatórios', () => {
    const roleSrc = readPortalSrc('pages/Settings/RoleManagement.jsx')
    expect(roleSrc).toContain('ConfigProvider')
    expect(roleSrc).toContain('darkAlgorithm')
    expect(roleSrc).toContain('useThemeStore')

    const dashSrc = readPortalSrc('pages/Dashboard.jsx')
    expect(dashSrc).not.toContain("var(--tw-bg-opacity)")
    expect(dashSrc).toContain('useThemeStore')

    const subSrc = readPortalSrc('pages/Subscription.jsx')
    expect(subSrc).toContain('dark:bg-gray-800')
    expect(subSrc).toContain('suspended:')
    expect(subSrc).toContain("monthly: 'Mensal'")

    const paySrc = readPortalSrc('components/subscription/PaymentHistory.jsx')
    expect(paySrc).toContain('dark:bg-gray-800')

    const repDashSrc = readPortalSrc('pages/ReportsDashboard.jsx')
    expect(repDashSrc).toContain('dark:bg-gray-800')
    expect(repDashSrc).toContain('totalTickets > 0 ?')

    const advSrc = readPortalSrc('pages/AdvancedAnalytics.jsx')
    expect(advSrc).toContain('dark:bg-gray-800')
    expect(advSrc).not.toContain('`+${comparison.users}`')

    const timeSrc = readPortalSrc('pages/TimeReports.jsx')
    expect(timeSrc).toContain('dark:bg-gray-800')
    expect(timeSrc).toContain('TICKET_STATUS_META')
    expect(timeSrc).toContain('>Perfil<')
  })

  it('sanitiza HTML com segurança e limpa regressões em Users, Knowledge, Departments, Sections, AdvancedSearch, NewTicket e Inventory', () => {
    const dirty = '<p>Olá</p><script>alert(1)</script><img src="x" onerror="evil()"><a href="javascript:alert(2)" target="_blank">link</a>'
    const clean = sanitizeHtml(dirty)
    expect(clean).toContain('<p>Olá</p>')
    expect(clean).not.toContain('<script>')
    expect(clean).not.toContain('onerror')
    expect(clean).not.toContain('javascript:')
    expect(stripHtmlSafe('<p>Texto <strong>limpo</strong></p>')).toBe('Texto limpo')

    const usersSrc = readPortalSrc('pages/Users.jsx')
    expect(usersSrc).not.toContain('gegad90630@cucadas.com')
    expect(usersSrc).not.toContain("role: 'user-org'")
    expect(usersSrc).toContain('overflow-x-auto')

    const knowSrc = readPortalSrc('pages/Knowledge.jsx')
    expect(knowSrc).not.toContain('tmp.innerHTML')
    expect(knowSrc).toContain('viewingArticle')
    expect(knowSrc).toContain('sanitizeHtml(')

    const advSearchSrc = readPortalSrc('components/AdvancedSearch.jsx')
    expect(advSearchSrc).not.toContain("requesterId: ''")
    expect(advSearchSrc).toContain('promptInput')

    const newTicketSrc = readPortalSrc('pages/NewTicket.jsx')
    expect(newTicketSrc).toContain('submitting')

    const invDetailSrc = readPortalSrc('pages/InventoryDetail.jsx')
    expect(invDetailSrc).toContain('getStatusLabel(asset.status)')
    expect(invDetailSrc).toContain('Último Acesso')
  })
})
