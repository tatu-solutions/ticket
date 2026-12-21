import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..', '..');

const readRepoFile = (relPath) =>
  fs.readFileSync(path.join(repoRoot, relPath), 'utf8');

describe('Onda J - Portal do Cliente (Dashboard Unificado, Z-Index, Modais Acessíveis & Limpeza)', () => {
  it('alinha Dashboard com /tickets/my-tickets (todos os canais), skeletons, retry e drill-down em MyRequests', () => {
    const dashboard = readRepoFile('portalClientEmpresa/src/pages/Dashboard.jsx');
    const myRequests = readRepoFile('portalClientEmpresa/src/pages/MyRequests.jsx');

    expect(dashboard).toContain("api.get('/tickets/my-tickets'");
    expect(dashboard).not.toContain("api.get('/catalog/requests'");
    expect(dashboard).toContain('animate-pulse');
    expect(dashboard).toContain('Tentar novamente');
    expect(dashboard).toContain('/my-requests?status=aguardando_aprovacao');

    expect(myRequests).toContain("params.get('status')");
  });

  it('corrige z-index do Header mobile (z-10), adiciona CTA Nova Solicitação e persiste Sidebar', () => {
    const header = readRepoFile('portalClientEmpresa/src/components/Header.jsx');
    const layout = readRepoFile('portalClientEmpresa/src/components/Layout.jsx');
    const sidebar = readRepoFile('portalClientEmpresa/src/components/Sidebar.jsx');
    const app = readRepoFile('portalClientEmpresa/src/App.jsx');

    expect(header).toContain('sticky top-0 z-10');
    expect(header).not.toContain('sticky top-0 z-20');
    expect(header).toContain('Nova Solicitação');

    expect(layout).toContain('tdesk-client-sidebar-collapsed');
    expect(sidebar).toContain('justify-center');
    expect(app).toContain('<Route path="/catalog" element={<Navigate to="/service-catalog" replace />} />');
  });

  it('unifica os 6 modais manuais no componente Modal acessível (role="dialog", ESC, sem zIndex: 999999)', () => {
    const modal = readRepoFile('portalClientEmpresa/src/components/Modal.jsx');
    expect(modal).toContain('role="dialog"');
    expect(modal).toContain('aria-modal="true"');
    expect(modal).toContain("e.key === 'Escape'");

    const migratedFiles = [
      'portalClientEmpresa/src/pages/HoursBank.jsx',
      'portalClientEmpresa/src/pages/KnowledgeBase.jsx',
      'portalClientEmpresa/src/components/organization/DirectionsTab.jsx',
      'portalClientEmpresa/src/components/organization/DepartmentsTab.jsx',
      'portalClientEmpresa/src/components/organization/SectionsTab.jsx',
      'portalClientEmpresa/src/components/organization/UsersTab.jsx',
    ];

    for (const file of migratedFiles) {
      const src = readRepoFile(file);
      expect(src).toContain('<Modal');
      expect(src).not.toContain('zIndex: 999999');
      expect(src).not.toContain("position: 'fixed'");
    }
  });

  it('aplica Dark Mode no AttachmentViewer e remove os 6 ficheiros legados sem referências', () => {
    const viewer = readRepoFile('portalClientEmpresa/src/components/AttachmentViewer.jsx');
    expect(viewer).toContain('bg-white dark:bg-gray-900');

    const removedFiles = [
      'portalClientEmpresa/src/pages/MyTickets.jsx',
      'portalClientEmpresa/src/pages/Users/UsersList.jsx',
      'portalClientEmpresa/src/pages/Settings/RoleManagement.jsx',
      'portalClientEmpresa/src/pages/Departments.jsx',
      'portalClientEmpresa/src/pages/Directions.jsx',
      'portalClientEmpresa/src/pages/Sections.jsx',
    ];

    for (const rel of removedFiles) {
      expect(fs.existsSync(path.join(repoRoot, rel))).toBe(false);
    }
  });
});
