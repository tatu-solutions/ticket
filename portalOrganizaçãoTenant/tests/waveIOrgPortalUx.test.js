import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..', '..');

const readRepoFile = (relPath) =>
  fs.readFileSync(path.join(repoRoot, relPath), 'utf8');

describe('Onda I - Portal da Organização (Produtividade, Ergonomia, Dark Mode & Limpeza)', () => {
  it('expõe gatilho visível Ctrl+K e breadcrumbs dinâmicos no Header ligados ao CommandPalette', () => {
    const palette = readRepoFile('portalOrganizaçãoTenant/src/components/CommandPalette.jsx');
    const header = readRepoFile('portalOrganizaçãoTenant/src/components/Header.jsx');

    expect(palette).toContain('tdesk:open-command-palette');
    expect(header).toContain('tdesk:open-command-palette');
    expect(header).toContain('Ctrl+K');
    expect(header).toContain('Navegação estrutural');
  });

  it('persiste o estado recolhido da Sidebar no desktop em localStorage', () => {
    const layout = readRepoFile('portalOrganizaçãoTenant/src/components/Layout.jsx');
    const sidebar = readRepoFile('portalOrganizaçãoTenant/src/components/Sidebar.jsx');

    expect(layout).toContain('tdesk-org-sidebar-collapsed');
    expect(sidebar).toContain('justify-center');
  });

  it('torna o Dashboard operacional com KPIs clicáveis, Aprovações, Tickets Recentes, Skeleton e Retry', () => {
    const dashboard = readRepoFile('portalOrganizaçãoTenant/src/pages/Dashboard.jsx');

    expect(dashboard).toContain('aguardandoAprovacao');
    expect(dashboard).toContain('/tickets?status=aguardando_aprovacao');
    expect(dashboard).toContain('Tickets Recentes');
    expect(dashboard).toContain('animate-pulse');
    expect(dashboard).toContain('Tentar novamente');
  });

  it('suporta filtros ?status= e ?origin= na URL e fecha menu Exportar por clique fora/ESC em Tickets.jsx', () => {
    const tickets = readRepoFile('portalOrganizaçãoTenant/src/pages/Tickets.jsx');

    expect(tickets).toContain("searchParams.get('status')");
    expect(tickets).toContain("searchParams.get('origin')");
    expect(tickets).toContain('exportMenuRef');
    expect(tickets).toContain("event.key === 'Escape'");
    expect(tickets).toContain('Criados por Mim');
  });

  it('aplica overflow-x-auto na tabela de ServiceCatalog e Dark Mode nos gráficos e AttachmentViewer', () => {
    const catalog = readRepoFile('portalOrganizaçãoTenant/src/pages/ServiceCatalog.jsx');
    expect(catalog).toContain('overflow-x-auto');

    const chartFiles = [
      'portalOrganizaçãoTenant/src/components/charts/BarChartComponent.jsx',
      'portalOrganizaçãoTenant/src/components/charts/LineChartComponent.jsx',
      'portalOrganizaçãoTenant/src/components/charts/PieChartComponent.jsx',
    ];
    for (const file of chartFiles) {
      const src = readRepoFile(file);
      expect(src).toContain('useThemeStore');
      expect(src).toContain('dark:bg-gray-800');
    }

    const viewer = readRepoFile('portalOrganizaçãoTenant/src/components/AttachmentViewer.jsx');
    expect(viewer).toContain('bg-white dark:bg-gray-900');
  });

  it('remove os 11 ficheiros órfãos do Portal da Organização', () => {
    const removedFiles = [
      'portalOrganizaçãoTenant/src/components/AttachmentList.jsx',
      'portalOrganizaçãoTenant/src/components/CustomFieldsEditor.jsx',
      'portalOrganizaçãoTenant/src/components/FeatureGate.jsx',
      'portalOrganizaçãoTenant/src/components/RemoteAccessSession.jsx',
      'portalOrganizaçãoTenant/src/components/TaskList.jsx',
      'portalOrganizaçãoTenant/src/components/TimeHistory.jsx',
      'portalOrganizaçãoTenant/src/components/Timer.jsx',
      'portalOrganizaçãoTenant/src/pages/ClientesB2B/ClientesB2BList.jsx',
      'portalOrganizaçãoTenant/src/templates/ModalExamples.jsx',
      'portalOrganizaçãoTenant/src/templates/ModalTemplate.jsx',
      'portalOrganizaçãoTenant/src/utils/browserInventory.js',
    ];

    for (const rel of removedFiles) {
      expect(fs.existsSync(path.join(repoRoot, rel))).toBe(false);
    }
  });
});
