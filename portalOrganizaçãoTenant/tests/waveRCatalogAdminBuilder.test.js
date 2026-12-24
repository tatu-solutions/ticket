import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import {
  FIELD_TYPES,
  slugifyFieldName,
  createEmptyField,
  normalizeCustomFields,
} from '../src/components/CatalogFormBuilder.jsx'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const SRC = path.resolve(__dirname, '../src')

const readOrgSrc = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8')

describe('Onda R — Construtor Visual de Formulários, Catálogo Admin, Aprovações, Analytics & Aprovadores', () => {
  describe('R1. CatalogFormBuilder — Helpers de customFields', () => {
    it('expõe os 11 tipos de campo suportados pelo catálogo dinâmico', () => {
      const types = FIELD_TYPES.map((t) => t.value)
      expect(types).toEqual(
        expect.arrayContaining([
          'text',
          'textarea',
          'number',
          'select',
          'multiselect',
          'radio',
          'checkbox',
          'date',
          'email',
          'tel',
          'url',
        ])
      )
      expect(FIELD_TYPES.length).toBeGreaterThanOrEqual(11)
    })

    it('gera slugs limpos sem acentos nem caracteres especiais', () => {
      expect(slugifyFieldName('Número de Património (TI)')).toBe('numero_de_patrimonio_ti')
      expect(slugifyFieldName('  Email Corporativo  ')).toBe('email_corporativo')
      expect(slugifyFieldName('', 3)).toBe('campo_3')
    })

    it('normaliza customFields garantindo nomes únicos, opções de select e limites numéricos', () => {
      const result = normalizeCustomFields([
        { label: 'Departamento', type: 'text', required: true },
        { label: 'Departamento', type: 'select', options: ['TI', { value: 'rh', label: 'RH' }, ''] },
        { label: 'Quantidade', type: 'number', min: '1', max: '10' },
        { label: 'Tipo Inválido', type: 'unknown_type' },
        null,
      ])

      expect(result).toHaveLength(4)
      expect(result[0]).toMatchObject({ name: 'departamento', label: 'Departamento', type: 'text', required: true })
      expect(result[1].name).toBe('departamento_2')
      expect(result[1].options).toEqual([
        { value: 'ti', label: 'TI' },
        { value: 'rh', label: 'RH' },
      ])
      expect(result[2]).toMatchObject({ name: 'quantidade', type: 'number', min: 1, max: 10 })
      expect(result[3].type).toBe('text')
    })

    it('cria campo inicial válido com createEmptyField e não cria o ficheiro legado CustomFieldsEditor.jsx', () => {
      const f = createEmptyField(4)
      expect(f.name).toBe('campo_4')
      expect(f.type).toBe('text')
      expect(fs.existsSync(path.join(SRC, 'components/CustomFieldsEditor.jsx'))).toBe(false)
    })
  })

  describe('R2. ServiceCatalog, CatalogCategories & Redirecionamento de Categorias Legadas', () => {
    it('integra CatalogFormBuilder, pesquisa, duplicação, defaultApproverId e campos avançados em ServiceCatalog.jsx', () => {
      const src = readOrgSrc('pages/ServiceCatalog.jsx')
      expect(src).toContain('CatalogFormBuilder')
      expect(src).toContain('normalizeCustomFields')
      expect(src).toContain('defaultApproverId')
      expect(src).toContain('estimatedCost')
      expect(src).toContain('costCurrency')
      expect(src).toContain('itemType')
      expect(src).toContain('defaultDirectionId: item.defaultDirectionId')
      expect(src).toContain('defaultDepartmentId: item.defaultDepartmentId')
      expect(src).toContain('defaultSectionId: item.defaultSectionId')
      expect(src).toContain('overflow-x-auto')
      expect(src).toContain('whitespace-nowrap')
    })

    it('redireciona /categories e /system/categories para /catalog/categories mantendo Categories.jsx no disco', () => {
      const appSrc = readOrgSrc('App.jsx')
      expect(appSrc).toContain('<Navigate to="/catalog/categories" replace />')
      expect(fs.existsSync(path.join(SRC, 'pages/Categories.jsx'))).toBe(true)

      const catSrc = readOrgSrc('pages/CatalogCategories.jsx')
      expect(catSrc).toContain('Limpar pesquisa')
      expect(catSrc).toContain('itemCount')
    })
  })

  describe('R3. CatalogApprovals (Server-Side) & CatalogAnalytics (Timeline + Reais)', () => {
    it('usa paginação server-side em /tickets?requiresApproval=true e renderização segura de customFields', () => {
      const src = readOrgSrc('pages/CatalogApprovals.jsx')
      expect(src).toContain('requiresApproval')
      expect(src).toContain('approvalStatus')
      expect(src).toContain('extractTicketCustomFields')
      expect(src).toContain("setApprovalComments('')")
      expect(src).not.toContain("setApprovalComment('')")
      expect(src).toContain('/tickets/')
    })

    it('exibe gráfico de evolução diária (timeline) e estado de erro recuperável em CatalogAnalytics.jsx', () => {
      const src = readOrgSrc('pages/CatalogAnalytics.jsx')
      expect(src).toContain('stats.timeline')
      expect(src).toContain('Evolução Diária de Solicitações')
      expect(src).toContain('Tentar novamente')
    })
  })

  describe('R4. SLAs, Prioridades & Tipos — UX Humana, Paleta e RBAC Granular', () => {
    it('SLAs.jsx suporta unidades minutos/horas/dias, presets rápidos e RBAC granular', () => {
      const src = readOrgSrc('pages/SLAs.jsx')
      expect(src).toContain('splitMinutesToUnit')
      expect(src).toContain('convertUnitToMinutes')
      expect(src).toContain('formatSlaMinutes')
      expect(src).toContain('slas.manage')
      expect(src).toContain('settings.manage_sla')
      expect(src).toContain('múltiplos SLAs para a mesma prioridade')
    })

    it('Priorities.jsx e Types.jsx usam RBAC granular, paleta rápida e proteção contra NaN em order', () => {
      const prioSrc = readOrgSrc('pages/Priorities.jsx')
      const typeSrc = readOrgSrc('pages/Types.jsx')
      expect(prioSrc).toContain('priorities.manage')
      expect(prioSrc).toContain('Paleta Rápida')
      expect(prioSrc).toContain('Number.parseInt(e.target.value, 10) || 0')
      expect(typeSrc).toContain('types.manage')
      expect(typeSrc).toContain('Paleta Rápida')
      expect(typeSrc).toContain('Number.parseInt(e.target.value, 10) || 0')
    })
  })

  describe('R5. Gestão de Perfil/Permissão de Aprovador (Org Users + Client Users + usePermissions)', () => {
    it('Users.jsx permite atribuir canApprove e exibe badge Aprovador mantendo PasswordInput e Limpar pesquisa', () => {
      const src = readOrgSrc('pages/Users.jsx')
      expect(src).toContain('canApprove')
      expect(src).toContain('Permissão de Aprovador de Solicitações')
      expect(src).toContain('Aprovador')
      expect(src).toContain('PasswordInput')
      expect(src).toContain('aria-label="Limpar pesquisa"')
    })

    it('ClientDetails.jsx permite atribuir canApprove a utilizadores do cliente mantendo PasswordInput e erro de carregamento', () => {
      const src = readOrgSrc('pages/ClientDetails.jsx')
      expect(src).toContain('canApprove')
      expect(src).toContain('Pode Aprovar Solicitações da Empresa (Aprovador)')
      expect(src).toContain('Aprovador')
      expect(src).toContain('PasswordInput')
      expect(src).toContain('Erro ao carregar utilizadores do cliente')
    })

    it('usePermissions.js reconhece settings.canApprove para catalog.approve e tickets.approve', () => {
      const src = readOrgSrc('hooks/usePermissions.js')
      expect(src).toContain("permission === 'catalog.approve' || permission === 'tickets.approve'")
      expect(src).toContain('user?.settings?.canApprove === true')
    })
  })
})
