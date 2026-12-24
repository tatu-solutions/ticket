import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import {
  computeTicketSlaSnapshot,
  extractTicketCustomFields,
  formatCustomFieldValue,
  formatEstimatedDelivery,
  getTicketPriorityMeta,
  getTicketStatusMeta
} from '../src/utils/ticketDisplay.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const SRC = path.resolve(__dirname, '../src')

const readOrgSrc = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8')

describe('Onda Q — Cockpit do Agente & Operação de Tickets (Portal Organização)', () => {
  describe('Q1. Helpers de SLA com Pausas Reais & Extração Segura de customFields', () => {
    it('desconta tempo acumulado e pausa ativa no cálculo do SLA sem estourar falsamente', () => {
      const createdAt = new Date('2026-12-24T08:00:00Z')
      const now = new Date('2026-12-24T12:00:00Z') // 240 min decorridos no relógio
      const sla = { name: 'Standard', responseTimeMinutes: 60, resolutionTimeMinutes: 120 }

      // Ticket respondido em 20m e ficou 180 min pausado (aprovacao + cliente) -> apenas 60 min efetivos de resolução (50%)!
      const ticket = {
        status: 'em_progresso',
        createdAt: createdAt.toISOString(),
        firstResponseAt: '2026-12-24T08:20:00Z',
        metadata: {
          slaState: {
            totalPausedMinutes: 180,
            pausedAt: null
          }
        }
      }

      const snap = computeTicketSlaSnapshot(ticket, sla, now)
      expect(snap.isPaused).toBe(false)
      expect(snap.response.completed).toBe(true)
      expect(snap.resolution.elapsedMinutes).toBe(60)
      expect(snap.resolution.remainingMinutes).toBe(60)
      expect(snap.resolution.breached).toBe(false)
      expect(snap.summaryTone).toBe('ok')
    })

    it('sinaliza estado Pausado em aguardando_aprovacao e aguardando_cliente descontando pausa em curso', () => {
      const createdAt = new Date('2026-12-24T08:00:00Z')
      const pausedAt = new Date('2026-12-24T08:30:00Z')
      const now = new Date('2026-12-24T11:30:00Z') // 180 min em pausa ativa
      const sla = { name: 'VIP', responseTimeMinutes: 60, resolutionTimeMinutes: 120 }

      const ticket = {
        status: 'aguardando_cliente',
        createdAt: createdAt.toISOString(),
        metadata: {
          slaState: {
            totalPausedMinutes: 0,
            pausedAt: pausedAt.toISOString()
          }
        }
      }

      const snap = computeTicketSlaSnapshot(ticket, sla, now)
      expect(snap.isPaused).toBe(true)
      expect(snap.pauseReason).toBe('Aguardando cliente')
      expect(snap.resolution.elapsedMinutes).toBe(30)
      expect(snap.resolution.remainingMinutes).toBe(90)
      expect(snap.summaryTone).toBe('paused')
      expect(snap.summaryLabel).toContain('SLA Pausado')
    })

    it('extrai e formata customFields com booleans, arrays e objetos sem crash e mapeando rótulos do catálogo', () => {
      const ticket = {
        catalogItem: {
          customFields: [
            { name: 'vpnAccess', label: 'Acesso VPN' },
            { name: 'systems', label: 'Sistemas' }
          ]
        },
        customFields: {
          vpnAccess: true,
          systems: ['ERP', 'CRM'],
          deviceInfo: { modelo: 'ThinkPad', patrimonio: 'PAT-42' },
          additionalDetails: 'ignorar chave interna'
        },
        metadata: {
          clientRequest: {
            formData: {
              departmentCode: 'TI-01',
              vpnAccess: false // já presente em customFields, não deve duplicar
            }
          }
        }
      }

      const entries = extractTicketCustomFields(ticket)
      expect(entries.map((e) => e.key)).toEqual(['vpnAccess', 'systems', 'deviceInfo', 'departmentCode'])
      expect(entries[0]).toMatchObject({ label: 'Acesso VPN', displayValue: 'Sim' })
      expect(entries[1]).toMatchObject({ label: 'Sistemas', displayValue: 'ERP, CRM' })
      expect(entries[2].displayValue).toContain('ThinkPad')
      expect(entries[2].displayValue).toContain('PAT-42')
      expect(formatCustomFieldValue(false)).toBe('Não')
      expect(formatEstimatedDelivery(48)).toBe('2 dias')
      expect(formatEstimatedDelivery(6)).toBe('6h')
    })

    it('normaliza status legados e prioridades acentuadas consistentemente', () => {
      expect(getTicketStatusMeta('em-progresso').label).toBe('Em Progresso')
      expect(getTicketStatusMeta('cancelado').label).toBe('Cancelado')
      expect(getTicketPriorityMeta('Média').label).toBe('Média')
      expect(getTicketPriorityMeta('crítica').label).toBe('Crítica')
    })
  })

  describe('Q2. Segurança XSS na ActivityTimeline & Fim do Submit Acidental em TemplateSelector', () => {
    it('ActivityTimeline sanitiza HTML via sanitizeHtml, usa ordem cronológica, destaca notas internas e oferece filtros reais', () => {
      const src = readOrgSrc('components/ActivityTimeline.jsx')
      expect(src).toContain("import { sanitizeHtml } from '../utils/sanitizeHtml'")
      expect(src).toContain('sanitizeHtml(activity.data?.content')
      expect(src).not.toContain('__html: activity.data.content')
      expect(src).toContain('bg-amber-50/80')
      expect(src).toContain("useState('asc')")
      expect(src).toContain('onPreviewAttachment')
      expect(src).toContain("id: 'internal'")
      expect(src).toContain("id: 'public'")
    })

    it('TemplateSelector tem type="button" e foi removido do formulário do TicketDetail (mantendo QuickMacroMenu)', () => {
      const tplSrc = readOrgSrc('components/TemplateSelector.jsx')
      expect(tplSrc).toContain('type="button"')

      const detailSrc = readOrgSrc('pages/TicketDetail.jsx')
      expect(detailSrc).not.toContain('import TemplateSelector')
      expect(detailSrc).not.toContain('<TemplateSelector')
      expect(detailSrc).toContain('<QuickMacroMenu')
    })
  })

  describe('Q3. TicketDetail Cockpit (customFields, Assumir 1-clique, Aprovação Polimórfica, Enviar+Status e Sidebar em 3 Blocos)', () => {
    const src = readOrgSrc('pages/TicketDetail.jsx')

    it('renderiza Detalhes do Serviço & Formulário, aprovação polimórfica e banner de cancelamento', () => {
      expect(src).toContain('extractTicketCustomFields')
      expect(src).toContain('Detalhes do Serviço & Formulário')
      expect(src).toContain('ticket.metadata?.approvalDecision')
      expect(src).toContain("ticket.status === 'cancelado'")
      expect(src).toContain('Solicitação Cancelada')
    })

    it('oferece botão 1-clique Assumir Ticket, ação Enviar e Marcar como... e sidebar condensada com abas', () => {
      expect(src).toContain('handleClaimTicket')
      expect(src).toContain('Assumir Ticket')
      expect(src).toContain('postSubmitStatus')
      expect(src).toContain('Enviar e marcar Resolvido')
      expect(src).toContain('secondaryTab')
      expect(src).toContain('Auditoria')
      expect(src).toContain('Subestado & Tags')
    })

    it('alinha StatusManager (auto-atribuição), ResolutionStatusManager (sync Resolvido), MergeTicketsModal e TicketHistoryPanel', () => {
      const statusSrc = readOrgSrc('components/StatusManager.jsx')
      expect(statusSrc).toContain('Assumir e Iniciar Atendimento')
      expect(statusSrc).toContain('payload.assigneeId = currentUserId')

      const resSrc = readOrgSrc('components/ResolutionStatusManager.jsx')
      expect(resSrc).toContain('syncTicketResolved')
      expect(resSrc).toContain('Marcar também o ticket como Resolvido')

      const mergeSrc = readOrgSrc('components/MergeTicketsModal.jsx')
      expect(mergeSrc).not.toContain('onKeyPress')
      expect(mergeSrc).toContain('BLOCKED_MERGE_STATUSES')
      expect(mergeSrc).toContain('ticketClientId')

      const histSrc = readOrgSrc('components/TicketHistoryPanel.jsx')
      expect(histSrc).toContain('Auditoria de Alterações')
      expect(histSrc).toContain("cancelled: 'Cancelado'")
      expect(histSrc).toContain("merged: 'Mesclado'")

      const clientHistSrc = readOrgSrc('components/ClientHistory.jsx')
      expect(clientHistSrc).toContain('Outros Tickets do Solicitante')

      const transferSrc = readOrgSrc('components/TransferTicketModal.jsx')
      expect(transferSrc).toContain('value="requisicao"')
      expect(transferSrc).toContain('value="mudanca"')
      expect(transferSrc).not.toContain('value="requisição"')
    })
  })

  describe('Q4. Operação Diária (AdvancedSearch, Tickets, TicketsKanban, NewTicket Manual+Catálogo e AssistedTicketModal)', () => {
    it('AdvancedSearch usa valores de prioridade normalizados (baixa/media/alta/urgente/critica)', () => {
      const src = readOrgSrc('components/AdvancedSearch.jsx')
      expect(src).toContain('value="media"')
      expect(src).toContain('value="critica"')
      expect(src).not.toContain('value="Média"')
      expect(src).not.toContain('value="Crítica"')
    })

    it('Tickets.jsx adiciona abas Não Atribuídos e Aguardando Aprovação, SLA dinâmico, Assumir rápido e bulk seguro', () => {
      const src = readOrgSrc('pages/Tickets.jsx')
      expect(src).toContain('Não Atribuídos')
      expect(src).toContain('Aguardando Aprovação')
      expect(src).toContain('computeTicketSlaSnapshot')
      expect(src).toContain('handleQuickClaim')
      expect(src).toContain('confirmAction')
      expect(src).toContain('Atribuir a agente...')
      expect(src).toContain('.csv')
    })

    it('TicketsKanban inclui pesquisa rápida, ocultar fechados, bloqueio de drag e remove botão MoreVertical morto', () => {
      const src = readOrgSrc('pages/TicketsKanban.jsx')
      expect(src).not.toContain('MoreVertical')
      expect(src).toContain('LOCKED_DRAG_STATUSES')
      expect(src).toContain('isDragDisabled={isDragDisabled}')
      expect(src).toContain('Ocultar Fechados')
      expect(src).toContain('aria-label="Limpar pesquisa"')
      expect(src).toContain('handleQuickClaim')
    })

    it('NewTicket suporta modo Catálogo + Ticket Manual Livre, submit vinculado ao form e moeda dinâmica', () => {
      const src = readOrgSrc('pages/NewTicket.jsx')
      expect(src).toContain('Ticket Manual Livre')
      expect(src).toContain('handleSubmitManualTicket')
      expect(src).toContain('form="catalog-request-form"')
      expect(src).toContain("selectedItem.costCurrency || 'AOA'")
      expect(src).not.toContain('€{selectedItem.estimatedCost}')
    })

    it('AssistedTicketModal suporta busca de cliente, categoria, departamento e anexos', () => {
      const src = readOrgSrc('components/AssistedTicketModal.jsx')
      expect(src).toContain('clientSearch')
      expect(src).toContain('CategoryTreeSelect')
      expect(src).toContain('catalogCategoryId')
      expect(src).toContain('departmentId')
      expect(src).toContain('ticketService.uploadAttachments')
    })
  })
})
