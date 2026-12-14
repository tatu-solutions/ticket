import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'

describe('Wave 12 — Gestão de Mudanças / RFC (ITIL v4) UI', () => {
  const orgRoot = path.resolve(__dirname, '../src')

  it('implementa página Changes.jsx com CAB, Plano de Rollback, Conflitos e Calendário FSC .ics', () => {
    const src = fs.readFileSync(path.join(orgRoot, 'pages/Changes.jsx'), 'utf8')
    expect(src).toContain('/itsm/changes/fsc.ics')
    expect(src).toContain('/cab/vote')
    expect(src).toContain('/transition')
    expect(src).toContain('Plano de Rollback')
    expect(src).toContain('Forward Schedule of Changes (FSC)')
    expect(src).toContain('Conflito de Janela')
  })

  it('regista rota /changes em App.jsx, Sidebar.jsx, CommandPalette.jsx e botão Criar RFC em Problems.jsx', () => {
    const appSrc = fs.readFileSync(path.join(orgRoot, 'App.jsx'), 'utf8')
    const sidebarSrc = fs.readFileSync(path.join(orgRoot, 'components/Sidebar.jsx'), 'utf8')
    const paletteSrc = fs.readFileSync(path.join(orgRoot, 'components/CommandPalette.jsx'), 'utf8')
    const problemsSrc = fs.readFileSync(path.join(orgRoot, 'pages/Problems.jsx'), 'utf8')

    expect(appSrc).toContain('path="/changes"')
    expect(sidebarSrc).toContain('Mudanças / RFC')
    expect(paletteSrc).toContain('/changes')
    expect(problemsSrc).toContain('Criar RFC')
    expect(problemsSrc).toContain('fromProblem')
  })
})
