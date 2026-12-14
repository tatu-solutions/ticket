import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'

const readPortalSrc = (rel) => fs.readFileSync(path.resolve(__dirname, '../src', rel), 'utf8')

describe('Wave B — Portal da Organização (P0 Fixes)', () => {
  it('TicketDetail expõe banner e modal de aprovação/rejeição direta, sanitiza XSS e corrige roles', () => {
    const src = readPortalSrc('pages/TicketDetail.jsx')
    expect(src).toContain("ticket.status === 'aguardando_aprovacao'")
    expect(src).toContain('/tickets/${id}/approve')
    expect(src).toContain('/tickets/${id}/reject')
    expect(src).toContain('sanitizeTicketHtml')
    expect(src).toContain("'org-admin'")
    expect(src).toContain("hasPermission('catalog.approve')")
  })

  it('StatusManager inclui aguardando_aprovacao, useEffect e classes Tailwind estáticas; RemoteAccessButton suporta clientes B2B', () => {
    const statusSrc = readPortalSrc('components/StatusManager.jsx')
    expect(statusSrc).toContain("value: 'aguardando_aprovacao'")
    expect(statusSrc).toContain('useEffect(')
    expect(statusSrc).not.toContain('bg-${getStatusColor')

    const remoteSrc = readPortalSrc('components/RemoteAccessButton.jsx')
    expect(remoteSrc).toContain("ticket?.requesterType === 'client'")
    expect(remoteSrc).toContain("requesterRole.startsWith('client-')")
  })

  it('corrige crashes em CatalogApprovals (setApprovalComments) e Categories (Tag import)', () => {
    const approvalsSrc = readPortalSrc('pages/CatalogApprovals.jsx')
    expect(approvalsSrc).not.toContain("setApprovalComment('')")
    expect(approvalsSrc).toContain("setApprovalComments('')")

    const catSrc = readPortalSrc('pages/Categories.jsx')
    expect(catSrc).toMatch(/import\s*\{[^}]*\bTag\b[^}]*\}\s*from\s*'lucide-react'/)
  })

  it('corrige sessão/perfil (401 em alteração de senha), referências de pagamento e roteamento do catálogo', () => {
    const apiSrc = readPortalSrc('services/api.js')
    expect(apiSrc).toContain("requestUrl.includes('/users/password')")

    const upgradeSrc = readPortalSrc('components/subscription/UpgradeModal.jsx')
    expect(upgradeSrc).toContain('transaction.referenceCode || transaction.reference')
    expect(upgradeSrc).toContain('newPlanId: selectedPlan?.id')
    expect(upgradeSrc).not.toContain('AO06.0000.0000.0000.0000.0000.0')

    const renewSrc = readPortalSrc('components/subscription/RenewModal.jsx')
    expect(renewSrc).toContain('transaction.referenceCode || transaction.reference')
    expect(renewSrc).not.toContain('AO06.0000.0000.0000.0000.0000.0')

    const svcCatSrc = readPortalSrc('pages/ServiceCatalog.jsx')
    expect(svcCatSrc).toContain('defaultDirectionId: item.defaultDirectionId')
    expect(svcCatSrc).toContain('defaultDepartmentId: item.defaultDepartmentId')
    expect(svcCatSrc).toContain('defaultSectionId: item.defaultSectionId')

    const paletteSrc = readPortalSrc('components/CommandPalette.jsx')
    expect(paletteSrc).not.toContain("path: '/service-catalog'")
    expect(paletteSrc).toContain("path: '/catalog'")
    expect(paletteSrc).toContain("path: '/catalog/approvals'")
    expect(paletteSrc).toContain('usePermissions')
  })

  it('corrige contratos de Reports, TimeReports, reportsService, CatalogAnalytics, ProjectReports e barra de Tickets', () => {
    const reportsSrc = readPortalSrc('pages/Reports.jsx')
    expect(reportsSrc).toContain('ticketStats?.byStatus?.emProgresso')
    expect(reportsSrc).toContain('bank.totalHours ?? bank.dataValues?.totalHours')

    const repSvcSrc = readPortalSrc('services/reportsService.js')
    expect(repSvcSrc).toContain("case 'by-ticket':")
    expect(repSvcSrc).toContain("case 'summary':")

    const timeRepSrc = readPortalSrc('pages/TimeReports.jsx')
    expect(timeRepSrc).toContain('renderTableSummary')

    const projRepSrc = readPortalSrc('pages/ProjectReports.jsx')
    expect(projRepSrc).toContain('project.startDate || project.start_date')
    expect(projRepSrc).toContain('selectedReportType === reportType.id')

    const ticketsSrc = readPortalSrc('pages/Tickets.jsx')
    expect(ticketsSrc).toContain('whitespace-nowrap')
    expect(ticketsSrc).toContain('flex-wrap items-center')
  })
})
