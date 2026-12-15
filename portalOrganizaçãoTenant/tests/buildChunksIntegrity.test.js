import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'

const repoRoot = path.resolve(__dirname, '../..')

const detectCircularChunkCycles = (assetsDir) => {
  if (!fs.existsSync(assetsDir)) return []

  const jsFiles = fs.readdirSync(assetsDir).filter((f) => f.endsWith('.js'))
  const graph = new Map()

  for (const file of jsFiles) {
    const content = fs.readFileSync(path.join(assetsDir, file), 'utf8')
    const deps = new Set()
    const importRegex = /\bfrom\s*["']\.\/([^"']+\.js)["']/g
    let match
    while ((match = importRegex.exec(content)) !== null) {
      deps.add(match[1])
    }
    graph.set(file, Array.from(deps))
  }

  const visited = new Set()
  const stack = new Set()
  const cycles = []

  const dfs = (node, trail) => {
    visited.add(node)
    stack.add(node)

    for (const next of graph.get(node) || []) {
      if (stack.has(next)) {
        const startIdx = trail.indexOf(next)
        cycles.push([...trail.slice(startIdx), next].join(' -> '))
      } else if (!visited.has(next) && graph.has(next)) {
        dfs(next, [...trail, next])
      }
    }

    stack.delete(node)
  }

  for (const node of graph.keys()) {
    if (!visited.has(node)) {
      dfs(node, [node])
    }
  }

  return cycles
}

describe('Build & Chunk Integrity (Zero Circular ES Module Vendor Cycles)', () => {
  it('portalOrganizaçãoTenant e portalBackofficeSis usam manualChunks estático seguro (sem função manualChunks(id) que gera ciclo vendor-react <-> vendor-antd)', () => {
    const orgVite = fs.readFileSync(path.join(repoRoot, 'portalOrganizaçãoTenant/vite.config.js'), 'utf8')
    const boVite = fs.readFileSync(path.join(repoRoot, 'portalBackofficeSis/vite.config.js'), 'utf8')

    expect(orgVite).not.toContain('manualChunks(id)')
    expect(orgVite).not.toContain('vendor-antd')
    expect(orgVite).toContain("'vendor-react': ['react', 'react-dom', 'react-router-dom']")

    expect(boVite).not.toContain('manualChunks(id)')
    expect(boVite).toContain("'vendor-react': ['react', 'react-dom', 'react-router-dom']")
  })

  it('quando dist/assets existe nos portais, não há dependências circulares entre chunks ES Module', () => {
    const portals = [
      'portalOrganizaçãoTenant',
      'portalClientEmpresa',
      'portalBackofficeSis',
      'portalSaaS',
    ]

    for (const portal of portals) {
      const assetsDir = path.join(repoRoot, portal, 'dist', 'assets')
      const cycles = detectCircularChunkCycles(assetsDir)
      expect(cycles, `Ciclos encontrados em ${portal}: ${cycles.join('; ')}`).toEqual([])
    }
  })
})
