import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'

describe('Wave 10 — ITSM Enterprise UI (Org & Client Portals)', () => {
  const orgRoot = path.resolve(__dirname, '../src')
  const clientRoot = path.resolve(__dirname, '../../portalClientEmpresa/src')

  it('integra GlobalTimerWidget no Header e eventos tdesk:timer-changed no TimeTracker', () => {
    const headerSrc = fs.readFileSync(path.join(orgRoot, 'components/Header.jsx'), 'utf8')
    const trackerSrc = fs.readFileSync(path.join(orgRoot, 'components/TimeTracker.jsx'), 'utf8')
    expect(headerSrc).toContain('GlobalTimerWidget')
    expect(trackerSrc).toContain('tdesk:timer-changed')
  })

  it('integra ações em massa e abertura assistida em nome de cliente em Tickets.jsx', () => {
    const ticketsSrc = fs.readFileSync(path.join(orgRoot, 'pages/Tickets.jsx'), 'utf8')
    expect(ticketsSrc).toContain('/tickets/bulk')
    expect(ticketsSrc).toContain('AssistedTicketModal')
    expect(ticketsSrc).toContain('Em Nome de Cliente')
    expect(ticketsSrc).toContain('selectedTicketIds')
  })

  it('implementa deteção de colisão de agentes via Socket.IO em TicketDetail.jsx', () => {
    const detailSrc = fs.readFileSync(path.join(orgRoot, 'pages/TicketDetail.jsx'), 'utf8')
    expect(detailSrc).toContain('ticket_viewers_updated')
    expect(detailSrc).toContain('Colisão de Agentes')
    expect(detailSrc).toContain('joinTicket')
  })

  it('integra abas Expediente & Feriados e Relatórios Agendados em Settings.jsx e página Problemas ITIL em /problems', () => {
    const settingsSrc = fs.readFileSync(path.join(orgRoot, 'pages/Settings.jsx'), 'utf8')
    const appSrc = fs.readFileSync(path.join(orgRoot, 'App.jsx'), 'utf8')
    const sidebarSrc = fs.readFileSync(path.join(orgRoot, 'components/Sidebar.jsx'), 'utf8')

    expect(settingsSrc).toContain('BusinessHoursTab')
    expect(settingsSrc).toContain('ScheduledReportsTab')
    expect(appSrc).toContain('/problems')
    expect(sidebarSrc).toContain('Problemas (ITIL)')
  })

  it('integra deflexão inteligente de Base de Conhecimento no Portal Cliente', () => {
    const newTicketSrc = fs.readFileSync(path.join(clientRoot, 'pages/NewTicket.jsx'), 'utf8')
    const catalogSrc = fs.readFileSync(path.join(clientRoot, 'pages/ServiceCatalogHierarchical.jsx'), 'utf8')
    const bannerSrc = fs.readFileSync(path.join(clientRoot, 'components/KbDeflectionBanner.jsx'), 'utf8')

    expect(newTicketSrc).toContain('KbDeflectionBanner')
    expect(catalogSrc).toContain('KbDeflectionBanner')
    expect(bannerSrc).toContain('/knowledge/suggest')
  })
})
