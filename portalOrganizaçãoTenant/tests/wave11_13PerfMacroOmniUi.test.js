import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import {
  extractSlashCommand,
  interpolateMacroVariables,
  applyMacroToCommentHtml
} from '../src/components/QuickMacroMenu'

describe('Waves 11 & 13 — Code-Splitting, Atalho /macros & Omnichannel UI', () => {
  const orgRoot = path.resolve(__dirname, '../src')
  const backofficeRoot = path.resolve(__dirname, '../../portalBackofficeSis/src')

  it('usa React.lazy + Suspense no Portal Organização e no Portal Backoffice', () => {
    const orgApp = fs.readFileSync(path.join(orgRoot, 'App.jsx'), 'utf8')
    const boApp = fs.readFileSync(path.join(backofficeRoot, 'App.jsx'), 'utf8')

    expect(orgApp).toContain('lazy(')
    expect(orgApp).toContain('<Suspense')
    expect(boApp).toContain('lazy(')
    expect(boApp).toContain('<Suspense')
  })

  it('deteta atalhos /comando, interpola variáveis do ticket e aplica no HTML do comentário', () => {
    expect(extractSlashCommand('<p>Olá /saudacao</p>')).toBe('saudacao')
    expect(extractSlashCommand('<p>/</p>')).toBe('')
    expect(extractSlashCommand('<p>Texto normal sem barra</p>')).toBe(null)

    const rendered = interpolateMacroVariables(
      'Olá {{client_name}}, ticket {{ticket_number}} por {{agent_name}}',
      { clientName: 'Carlos', ticketNumber: 'TKT-2026-1001', agentName: 'Ana' }
    )
    expect(rendered).toBe('Olá Carlos, ticket TKT-2026-1001 por Ana')

    const applied = applyMacroToCommentHtml('<p>/saudacao</p>', '<p>Olá Carlos!</p>')
    expect(applied).toBe('<p>Olá Carlos!</p>')
  })

  it('integra QuickMacroMenu em TicketDetail.jsx e OmnichannelTab em Settings.jsx', () => {
    const detailSrc = fs.readFileSync(path.join(orgRoot, 'pages/TicketDetail.jsx'), 'utf8')
    const settingsSrc = fs.readFileSync(path.join(orgRoot, 'pages/Settings.jsx'), 'utf8')
    const omniSrc = fs.readFileSync(path.join(orgRoot, 'components/settings/OmnichannelTab.jsx'), 'utf8')

    expect(detailSrc).toContain('QuickMacroMenu')
    expect(settingsSrc).toContain('OmnichannelTab')
    expect(omniSrc).toContain('/settings/omnichannel')
    expect(omniSrc).toContain('Slack')
    expect(omniSrc).toContain('Microsoft Teams')
    expect(omniSrc).toContain('WhatsApp')
  })
})
