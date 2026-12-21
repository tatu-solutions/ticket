import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..', '..');

const readRepoFile = (relPath) =>
  fs.readFileSync(path.join(repoRoot, relPath), 'utf8');

const listSourceFiles = (dirRelPath) => {
  const fullDir = path.join(repoRoot, dirRelPath);
  const results = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (/\.(js|jsx)$/.test(entry.name)) {
        results.push(fullPath);
      }
    }
  };
  walk(fullDir);
  return results;
};

describe('Onda G - Resiliência Cross-Portal (ErrorBoundary) & Portal Backoffice UX/Dark Mode', () => {
  it('protege todos os 4 portais web com ErrorBoundary envolvendo as rotas', () => {
    const portals = [
      {
        app: 'portalOrganizaçãoTenant/src/App.jsx',
        boundary: 'portalOrganizaçãoTenant/src/components/ErrorBoundary.jsx',
      },
      {
        app: 'portalClientEmpresa/src/App.jsx',
        boundary: 'portalClientEmpresa/src/components/ErrorBoundary.jsx',
      },
      {
        app: 'portalBackofficeSis/src/App.jsx',
        boundary: 'portalBackofficeSis/src/components/common/ErrorBoundary.jsx',
      },
      {
        app: 'portalSaaS/src/App.jsx',
        boundary: 'portalSaaS/src/components/ErrorBoundary.jsx',
      },
    ];

    for (const portal of portals) {
      expect(fs.existsSync(path.join(repoRoot, portal.boundary))).toBe(true);
      const boundarySrc = readRepoFile(portal.boundary);
      expect(boundarySrc).toContain('getDerivedStateFromError');
      expect(boundarySrc).toContain('componentDidCatch');
      expect(boundarySrc).toContain('Recarregar página');

      const appSrc = readRepoFile(portal.app);
      expect(appSrc).toContain('<ErrorBoundary>');
      expect(appSrc).toContain('</ErrorBoundary>');
    }
  });

  it('garante zero diálogos nativos (alert/confirm/prompt) em todo o Portal Backoffice', () => {
    const files = listSourceFiles('portalBackofficeSis/src');
    const offenders = [];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const stripped = content
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      if (/\b(?:window\.)?(?:alert|confirm|prompt)\s*\(/.test(stripped)) {
        offenders.push(path.relative(repoRoot, file));
      }
    }

    expect(offenders).toEqual([]);
  });

  it('elimina resíduos da marca TatuTicket em todo o Portal Backoffice', () => {
    const files = listSourceFiles('portalBackofficeSis/src');
    const offenders = [];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      if (/tatuticket/i.test(content)) {
        offenders.push(path.relative(repoRoot, file));
      }
    }

    expect(offenders).toEqual([]);
  });

  it('remove dados mockados de ChangeHistory e localhost hardcoded de LandingPage', () => {
    const changeHistory = readRepoFile('portalBackofficeSis/src/pages/Audit/ChangeHistory.jsx');
    expect(changeHistory).not.toContain('mockChanges');
    expect(changeHistory).toContain('EmptyState');

    const landingPage = readRepoFile('portalBackofficeSis/src/pages/Settings/LandingPage.jsx');
    expect(landingPage).toContain('VITE_SAAS_PORTAL_URL');
    expect(landingPage).toContain('ConfirmModal');
    expect(landingPage).not.toContain('href="http://localhost:5176"');
  });

  it('assegura Dark Mode global no CSS do Backoffice, Login e Dashboard', () => {
    const css = readRepoFile('portalBackofficeSis/src/index.css');
    expect(css).toContain('html.dark .bg-white');
    expect(css).toContain('html.dark .text-gray-900');

    const login = readRepoFile('portalBackofficeSis/src/pages/Login.jsx');
    expect(login).toContain('ThemeToggle');
    expect(login).toContain('dark:bg-gray-800');
    expect(login).toContain('EyeOff');

    const dashboard = readRepoFile('portalBackofficeSis/src/pages/Dashboard.jsx');
    expect(dashboard).toContain('dark:bg-gray-800');
    expect(dashboard).not.toContain('h-screen');
  });

  it('torna Header e Sidebar do Backoffice funcionais e responsivos', () => {
    const header = readRepoFile('portalBackofficeSis/src/components/layout/Header.jsx');
    expect(header).toContain('organizationService');
    expect(header).toContain('subscriptionService.getPending');
    expect(header).toContain('hidden md:block');

    const sidebar = readRepoFile('portalBackofficeSis/src/components/layout/Sidebar.jsx');
    expect(sidebar).toContain('/TDESK.png');
    expect((sidebar.match(/onClick=\{onNavigate\}/g) || []).length).toBeGreaterThanOrEqual(2);
  });

  it('remove os 11 ficheiros órfãos do Portal Backoffice', () => {
    const removedFiles = [
      'portalBackofficeSis/src/components/charts/AreaChart.jsx',
      'portalBackofficeSis/src/components/charts/BarChart.jsx',
      'portalBackofficeSis/src/components/charts/LineChart.jsx',
      'portalBackofficeSis/src/components/charts/PieChart.jsx',
      'portalBackofficeSis/src/hooks/useOrganizations.js',
      'portalBackofficeSis/src/hooks/usePlans.js',
      'portalBackofficeSis/src/hooks/useUsers.js',
      'portalBackofficeSis/src/pages/Settings/RoleManagement.jsx',
      'portalBackofficeSis/src/services/rbacService.js',
      'portalBackofficeSis/src/pages/Tenants/CreateTenant.jsx',
      'portalBackofficeSis/src/pages/Tenants/TenantsList.jsx',
    ];

    for (const rel of removedFiles) {
      expect(fs.existsSync(path.join(repoRoot, rel))).toBe(false);
    }
  });
});
