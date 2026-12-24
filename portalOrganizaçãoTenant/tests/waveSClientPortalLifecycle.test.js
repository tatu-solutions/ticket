import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import {
  TICKET_STATUS_CONFIG,
  getEffectiveStatusKey,
  extractTicketCustomFields,
  formatCustomFieldValue,
  computeClientSlaSnapshot,
  formatSlaDuration,
  canClientUserApprove,
  getCategoryGradientProps,
} from '../../portalClientEmpresa/src/utils/ticketDisplay.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const CLIENT_SRC = path.resolve(__dirname, '../../portalClientEmpresa/src')

const readClientSrc = (rel) => fs.readFileSync(path.join(CLIENT_SRC, rel), 'utf8')

describe('Onda S — Jornada Completa do Portal Cliente (Catálogo, Equipa, Aprovações & Detalhe Enterprise)', () => {
  describe('S1. Utilitários Partilhados (ticketDisplay.js)', () => {
    it('unifica rótulo "Aguardando Você" para aguardando_cliente e deriva estados corretamente', () => {
      expect(TICKET_STATUS_CONFIG.aguardando_cliente.label).toBe('Aguardando Você')
      expect(getEffectiveStatusKey({ status: 'fechado', metadata: { cancelledByClient: true } })).toBe('cancelado')
      expect(getEffectiveStatusKey({ status: 'fechado', approvalStatus: 'rejected' })).toBe('rejeitado')
      expect(getEffectiveStatusKey({ status: 'aguardando_cliente' })).toBe('aguardando_cliente')
    })

    it('extrai e formata customFields de forma segura (arrays, booleans, objetos e primitivos sem crash)', () => {
      const fields = extractTicketCustomFields({
        customFields: {
          sistemas: { label: 'Sistemas', value: ['ERP', 'CRM'] },
          urgente: { label: 'Confirmado', value: true },
          desativado: { label: 'Substituição', value: false },
          equipamento: { label: 'Equipamento', value: { label: 'Portátil Dell' } },
          observacao_curta: 'Sem observações',
        },
      })

      expect(fields).toHaveLength(5)
      expect(fields.find((f) => f.key === 'sistemas')?.value).toBe('ERP, CRM')
      expect(fields.find((f) => f.key === 'urgente')?.value).toBe('Sim')
      expect(fields.find((f) => f.key === 'desativado')?.value).toBe('Não')
      expect(fields.find((f) => f.key === 'equipamento')?.value).toBe('Portátil Dell')
      expect(fields.find((f) => f.key === 'observacao_curta')).toMatchObject({
        label: 'Observacao curta',
        value: 'Sem observações',
      })
      expect(formatCustomFieldValue(null)).toBe('—')
    })

    it('calcula SLA do cliente descontando pausas reais (aguardando_aprovacao e aguardando_cliente)', () => {
      const createdAt = '2026-12-24T08:00:00Z'
      const now = new Date('2026-12-24T12:00:00Z') // 240 min relógio
      const sla = { name: 'Standard', responseTimeMinutes: 60, resolutionTimeMinutes: 120 }
      const ticket = {
        status: 'em_progresso',
        createdAt,
        firstResponseAt: '2026-12-24T08:20:00Z',
        metadata: {
          slaState: {
            totalPausedMinutes: 180,
            pausedAt: null,
          },
        },
      }

      const snap = computeClientSlaSnapshot(ticket, sla, now)
      expect(snap.isPaused).toBe(false)
      expect(snap.resolution.elapsedMinutes).toBe(60)
      expect(snap.resolution.remainingMinutes).toBe(60)
      expect(snap.resolution.breached).toBe(false)
      expect(snap.tone).toBe('ok')
      expect(formatSlaDuration(1500)).toBe('1d 1h')
    })

    it('valida canClientUserApprove respeitando perfil Aprovador + segregação estrita por clientId', () => {
      const pendingTicket = {
        id: 't1',
        clientId: 'client-a',
        requiresApproval: true,
        approvalStatus: 'pending',
        status: 'aguardando_aprovacao',
      }

      const clientAdminSame = { id: 'u1', role: 'client-admin', clientId: 'client-a' }
      const clientAdminOther = { id: 'u2', role: 'client-admin', clientId: 'client-b' }
      const clientApprover = { id: 'u3', role: 'client-user', clientId: 'client-a', settings: { canApprove: true } }
      const clientRegular = { id: 'u4', role: 'client-user', clientId: 'client-a', settings: { canApprove: false } }

      expect(canClientUserApprove(clientAdminSame, pendingTicket)).toBe(true)
      expect(canClientUserApprove(clientApprover, pendingTicket)).toBe(true)
      expect(canClientUserApprove(clientAdminOther, pendingTicket)).toBe(false)
      expect(canClientUserApprove(clientRegular, pendingTicket)).toBe(false)
      expect(canClientUserApprove(clientAdminSame, { ...pendingTicket, approvalStatus: 'approved' })).toBe(false)
    })

    it('gera gradiente real para cores hexadecimais e fallback Tailwind para nomes', () => {
      const hexRes = getCategoryGradientProps('#10B981')
      expect(hexRes.style.background).toContain('linear-gradient')
      expect(hexRes.style.background).toContain('#10B981')

      const namedRes = getCategoryGradientProps('purple')
      expect(namedRes.className).toContain('from-purple-500')
    })
  })

  describe('S2. Rotas Unificadas, Breadcrumb, Sidebar, Dashboard & MyRequests', () => {
    it('App.jsx redireciona /my-requests/:id, /tickets e /approvals e Header corrige breadcrumb /tickets', () => {
      const appSrc = readClientSrc('App.jsx')
      expect(appSrc).toContain('RedirectMyRequestToTicket')
      expect(appSrc).toContain('path="/tickets" element={<Navigate to="/my-requests" replace />}')
      expect(appSrc).toContain('path="/approvals" element={<Navigate to="/my-requests?scope=approvals" replace />}')

      const headerSrc = readClientSrc('components/Header.jsx')
      expect(headerSrc).toContain("accPath === '/tickets' ? '/my-requests' : accPath")

      const sidebarSrc = readClientSrc('components/Sidebar.jsx')
      expect(sidebarSrc).toContain('isClientApprover')
      expect(sidebarSrc).toContain('/my-requests?scope=approvals')
      expect(sidebarSrc).toContain("location.pathname.startsWith('/tickets')")
    })

    it('Dashboard corrige drill-down composto (Em Atendimento e Resolvidos) e destaca aprovações pendentes', () => {
      const dashSrc = readClientSrc('pages/Dashboard.jsx')
      expect(dashSrc).toContain('/my-requests?status=novo,em_progresso,aguardando_cliente')
      expect(dashSrc).toContain('/my-requests?status=resolvido,fechado')
      expect(dashSrc).toContain('scopeCounts.pendingApprovals')
      expect(dashSrc).toContain('Rever Aprovações')
    })

    it('MyRequests oferece abas de escopo (Meus/Equipa/Observar/Aprovações), ações rápidas e paginação mobile única', () => {
      const reqSrc = readClientSrc('pages/MyRequests.jsx')
      expect(reqSrc).toContain('scopeTabs')
      expect(reqSrc).toContain('Meus Pedidos')
      expect(reqSrc).toContain('A Observar')
      expect(reqSrc).toContain('Aprovações Pendentes')
      expect(reqSrc).toContain('handleQuickApprove')
      expect(reqSrc).toContain('handleQuickReject')
      expect(reqSrc).toContain('hidden sm:flex items-center gap-2')
    })
  })

  describe('S3. Catálogo Sem Becos Sem Saída (Populares, Hex, SLA, Multipart sem 413 & Pedido Genérico)', () => {
    it('ServiceCatalogHierarchical carrega Populares, aplica hex real, envia anexos via multipart e oferece Pedido Genérico', () => {
      const catSrc = readClientSrc('pages/ServiceCatalogHierarchical.jsx')
      expect(catSrc).toContain('/catalog/portal/popular')
      expect(catSrc).toContain('Serviços Populares')
      expect(catSrc).toContain('getCategoryGradientProps')
      expect(catSrc).toContain('uploadFilesInBatches')
      expect(catSrc).toContain('ticketService.uploadAttachments')
      expect(catSrc).not.toContain('readAsDataURL')
      expect(catSrc).toContain('onDrop={handleDropFiles}')
      expect(catSrc).toContain('Opções adicionais')
      expect(catSrc).toContain('Abrir Pedido Genérico')
      expect(catSrc).toContain('generic-ticket-form')
    })
  })

  describe('S4. TicketDetail Enterprise, TimeTrackerReadOnly & Perfil Aprovador em UsersTab', () => {
    it('TicketDetail integra Stepper, Aprovação Cliente, SLA, customFields seguro, Socket.IO e anexos inline sem texto falso', () => {
      const detailSrc = readClientSrc('pages/TicketDetail.jsx')
      expect(detailSrc).toContain('TicketProgressStepper')
      expect(detailSrc).toContain('canClientUserApprove')
      expect(detailSrc).toContain('Aprovar Solicitação')
      expect(detailSrc).toContain('Rejeitar Solicitação')
      expect(detailSrc).toContain('computeClientSlaSnapshot')
      expect(detailSrc).toContain('extractTicketCustomFields')
      expect(detailSrc).toContain('joinTicket(id)')
      expect(detailSrc).toContain("socket.on('ticket_updated'")
      expect(detailSrc).toContain("socket.on('new_comment'")
      expect(detailSrc).toContain('ticketService.uploadAttachments(id, commentAttachments, createdCommentId)')
      expect(detailSrc).toContain('item.attachments')
      expect(detailSrc).not.toContain('será fechado automaticamente')
      expect(detailSrc).toContain('ticketStatus={ticket.status}')
    })

    it('TimeTrackerReadOnly interrompe polling em tickets fechados/resolvidos e UsersTab permite gerir canApprove', () => {
      const timerSrc = readClientSrc('components/TimeTrackerReadOnly.jsx')
      expect(timerSrc).toContain("['fechado', 'resolvido'].includes(ticketStatus)")
      expect(timerSrc).toContain('if (isClosedOrResolved)')

      const usersTabSrc = readClientSrc('components/organization/UsersTab.jsx')
      expect(usersTabSrc).toContain('canApprove')
      expect(usersTabSrc).toContain('Permissão de Aprovador de Solicitações')
      expect(usersTabSrc).toContain('Aprovador')
    })
  })
})
