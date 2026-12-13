import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'

describe('Wave 9 — Governança PMO (RAID, EVM, Calendário, Workload) & Portal Cliente', () => {
  const orgRoot = path.resolve(__dirname, '../src')
  const clientRoot = path.resolve(__dirname, '../../portalClientEmpresa/src')

  it('integra abas RAID Log, Orçamento/EVM, Calendário e Recursos em ProjectDetail.jsx', () => {
    const src = fs.readFileSync(path.join(orgRoot, 'pages/ProjectDetail.jsx'), 'utf8')
    expect(src).toContain('ProjectRaidLog')
    expect(src).toContain('ProjectBudgetEvm')
    expect(src).toContain('ProjectCalendarView')
    expect(src).toContain('ProjectWorkloadView')
    expect(src).toContain("id: 'raid'")
    expect(src).toContain("id: 'budget'")
    expect(src).toContain("id: 'calendar'")
    expect(src).toContain("id: 'workload'")
  })

  it('oferece visão de Carga da Equipa (Portfólio) em Projects.jsx', () => {
    const src = fs.readFileSync(path.join(orgRoot, 'pages/Projects.jsx'), 'utf8')
    expect(src).toContain('ProjectWorkloadView')
    expect(src).toContain('Carga da Equipa')
  })

  it('implementa matriz 5x5 no RAID Log, indicadores SPI/CPI no EVM e export .ics no Calendário', () => {
    const raidSrc = fs.readFileSync(path.join(orgRoot, 'components/ProjectRaidLog.jsx'), 'utf8')
    const evmSrc = fs.readFileSync(path.join(orgRoot, 'components/ProjectBudgetEvm.jsx'), 'utf8')
    const calSrc = fs.readFileSync(path.join(orgRoot, 'components/ProjectCalendarView.jsx'), 'utf8')

    expect(raidSrc).toContain('Matriz Probabilidade')
    expect(raidSrc).toContain('clientVisible')
    expect(evmSrc).toContain('SPI (Prazo)')
    expect(evmSrc).toContain('CPI (Custo)')
    expect(evmSrc).toContain('EAC (Projeção Final)')
    expect(calSrc).toContain('downloadProjectCalendarIcs')
    expect(calSrc).toContain('Exportar .ics')
  })

  it('disponibiliza vista read-only Meus Projetos no Portal Cliente com rotas e menu', () => {
    const appSrc = fs.readFileSync(path.join(clientRoot, 'App.jsx'), 'utf8')
    const sidebarSrc = fs.readFileSync(path.join(clientRoot, 'components/Sidebar.jsx'), 'utf8')
    const listSrc = fs.readFileSync(path.join(clientRoot, 'pages/MyProjects.jsx'), 'utf8')
    const detailSrc = fs.readFileSync(path.join(clientRoot, 'pages/MyProjectDetail.jsx'), 'utf8')

    expect(appSrc).toContain('/my-projects')
    expect(appSrc).toContain('/my-projects/:id')
    expect(sidebarSrc).toContain('Meus Projetos')
    expect(listSrc).toContain('clientProjectService')
    expect(detailSrc).toContain('Somente Leitura')
    expect(detailSrc).toContain('downloadCalendarIcs')
  })
})
