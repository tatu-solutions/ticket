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

describe('Onda M - Experiência Core de Tickets & Produtividade Diária (Org + Cliente)', () => {
  describe('M1. RichTextEditor (Org e Cliente) - Ctrl+Enter e Ctrl+V colar screenshot com limite 5MB', () => {
    it.each([
      'portalOrganizaçãoTenant/src/components/RichTextEditor.jsx',
      'portalClientEmpresa/src/components/RichTextEditor.jsx',
    ])('%s suporta colar imagem (paste), limite 5MB e atalho Ctrl/Cmd+Enter', (relPath) => {
      const src = readRepoFile(relPath)
      expect(src).toContain('MAX_IMAGE_SIZE_BYTES')
      expect(src).toContain('5 * 1024 * 1024')
      expect(src).toContain('Imagem muito grande. Máximo 5MB.')
      expect(src).toContain("addEventListener('paste'")
      expect(src).toContain("addEventListener('keydown'")
      expect(src).toContain('onSubmitShortcut')
      expect(src).toContain('event.ctrlKey || event.metaKey')
      expect(src).toContain("event.key === 'Enter'")
      expect(src).toContain("item.type.startsWith('image/')")
    })
  })

  describe('M2. Portal Organização TicketDetail - Anti-duplo envio, Nota Interna segura, Retry, Skeleton, Copy e beforeunload', () => {
    const src = readRepoFile('portalOrganizaçãoTenant/src/pages/TicketDetail.jsx')

    it('implementa estado submitting com bloqueio de duplo clique e spinner', () => {
      expect(src).toContain('const [submitting, setSubmitting] = useState(false)')
      expect(src).toContain('if (submitting || !ticket) return')
      expect(src).toContain('setSubmitting(true)')
      expect(src).toContain('setSubmitting(false)')
      expect(src).toContain('Loader2')
    })

    it('trata falhas de loadTicket com loadError e botão Tentar novamente', () => {
      expect(src).toContain('const [loadError, setLoadError] = useState(null)')
      expect(src).toContain('Tentar novamente')
      expect(src).toContain('Voltar aos tickets')
      expect(src).toContain('RefreshCw')
    })

    it('substitui checkbox discreta por abas visuais seguras Resposta Pública vs Nota Interna âmbar', () => {
      expect(src).toContain('role="tablist"')
      expect(src).toContain('Resposta Pública')
      expect(src).toContain('Nota Interna')
      expect(src).toContain('Apenas visível para a equipa interna')
      expect(src).toContain('bg-amber-50/80')
      expect(src).toContain('border-amber-400')
      expect(src).toContain('Guardar Nota Interna')
    })

    it('liga Ctrl+Enter, suporta imagem colada sem texto, copia #TKT/link e protege rascunho com beforeunload', () => {
      expect(src).toContain('onSubmitShortcut={handleAddComment}')
      expect(src).toContain('/<img\\b/i.test(html)')
      expect(src).toContain('Copiar número do ticket')
      expect(src).toContain('Copiar link do ticket')
      expect(src).toContain("addEventListener('beforeunload'")
      expect(src).toContain('animate-pulse')
      expect(src).toContain('aria-busy="true"')
    })
  })

  describe('M3. Portal Cliente TicketDetail - Skeleton, Ctrl+Enter, Copy #TKT/link e beforeunload', () => {
    const src = readRepoFile('portalClientEmpresa/src/pages/TicketDetail.jsx')

    it('implementa skeleton estrutural, guarda submitting, Ctrl+Enter, copiar #TKT/link e beforeunload', () => {
      expect(src).toContain('if (submitting) return')
      expect(src).toContain('onSubmitShortcut={handleAddComment}')
      expect(src).toContain('/<img\\b/i.test(html)')
      expect(src).toContain('Copiar número do ticket')
      expect(src).toContain('Copiar link do ticket')
      expect(src).toContain("addEventListener('beforeunload'")
      expect(src).toContain('animate-pulse')
      expect(src).toContain('aria-busy="true"')
      expect(src).toContain('Loader2')
    })
  })
})
