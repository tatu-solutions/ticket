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

describe('Onda N - Pesquisa, Filtros, Paginação & Performance Percebida', () => {
  describe('N1. Org Tickets.jsx - Eliminação de API storm na paginação + Error Retry + Skeleton', () => {
    const src = readRepoFile('portalOrganizaçãoTenant/src/pages/Tickets.jsx')

    it('carrega SLAs, Prioridades e Tipos apenas no mount e isola loadTickets para paginação/filtros', () => {
      expect(src).toContain('Promise.all([loadSLAs(), loadPriorities(), loadTypes()])')
      expect(src).not.toContain('Promise.all([loadTickets(), loadSLAs(), loadPriorities(), loadTypes()])')
      expect(src).toMatch(/useEffect\(\(\)\s*=>\s*\{\s*loadTickets\(\)\s*\},\s*\[activeFilters,\s*showMyTickets,\s*ticketOriginFilter,\s*currentPage,\s*itemsPerPage\]\)/)
    })

    it('passa externalFilters ao AdvancedSearch e limpa query params ao resetar filtros', () => {
      expect(src).toContain('externalFilters={activeFilters}')
      expect(src).toContain("navigate('/tickets', { replace: true })")
    })

    it('trata erros de loadTickets com loadError, toast.error, botão Tentar novamente e skeleton', () => {
      expect(src).toContain('const [loadError, setLoadError] = useState(null)')
      expect(src).toContain('Tentar novamente')
      expect(src).toContain('animate-pulse')
      expect(src).toContain('toast.error(message)')
    })
  })

  describe('N2. Org AdvancedSearch.jsx - URL sync, Chips de filtros ativos, botão X e onKeyDown', () => {
    const src = readRepoFile('portalOrganizaçãoTenant/src/components/AdvancedSearch.jsx')

    it('sincroniza externalFilters, substitui onKeyPress obsoleto por onKeyDown e inclui botão X + chips clicáveis', () => {
      expect(src).toContain('externalFilters')
      expect(src).not.toContain('onKeyPress')
      expect(src).toContain('onKeyDown')
      expect(src).toContain('aria-label="Limpar pesquisa"')
      expect(src).toContain('handleRemoveSingleFilter')
      expect(src).toContain('Limpar tudo')
      expect(src).toContain('toast.error')
    })
  })

  describe('N3. Backoffice Table.jsx - Paginação integrada com contador e Dark Mode', () => {
    const src = readRepoFile('portalBackofficeSis/src/components/common/Table.jsx')

    it('implementa paginação client-side configurável com contador de registos e navegação acessível', () => {
      expect(src).toContain('paginate = true')
      expect(src).toContain('pageSize = 15')
      expect(src).toContain('A mostrar')
      expect(src).toContain('aria-label="Página anterior"')
      expect(src).toContain('aria-label="Página seguinte"')
      expect(src).toContain('aria-label="Registos por página"')
      expect(src).toContain('dark:bg-gray-900/40')
    })
  })

  describe('N4. Botões Limpar (X) nas pesquisas principais e correção de catch silenciosos', () => {
    it.each([
      'portalOrganizaçãoTenant/src/pages/Clients.jsx',
      'portalOrganizaçãoTenant/src/pages/Users.jsx',
      'portalOrganizaçãoTenant/src/pages/Knowledge.jsx',
      'portalOrganizaçãoTenant/src/pages/Projects.jsx',
      'portalClientEmpresa/src/pages/MyRequests.jsx',
      'portalClientEmpresa/src/pages/KnowledgeBase.jsx',
      'portalBackofficeSis/src/pages/Organizations/OrganizationsList.jsx',
      'portalBackofficeSis/src/pages/Subscriptions/SubscriptionsList.jsx',
      'portalBackofficeSis/src/pages/Users/UsersList.jsx',
    ])('%s oferece botão acessível Limpar pesquisa (X)', (relPath) => {
      const src = readRepoFile(relPath)
      expect(src).toContain('aria-label="Limpar pesquisa"')
    })

    it('Clients, Knowledge e ClientDetails notificam erros de carregamento ao utilizador via toast.error', () => {
      expect(readRepoFile('portalOrganizaçãoTenant/src/pages/Clients.jsx')).toContain('Erro ao carregar lista de clientes')
      expect(readRepoFile('portalOrganizaçãoTenant/src/pages/Knowledge.jsx')).toContain('Erro ao carregar base de conhecimento')
      expect(readRepoFile('portalOrganizaçãoTenant/src/pages/ClientDetails.jsx')).toContain('Erro ao carregar utilizadores do cliente')
    })
  })
})
