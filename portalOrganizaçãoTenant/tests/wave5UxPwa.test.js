import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../..');

describe('Wave 5 (Enterprise UX & Mobile PWA)', () => {
  it('provides valid PWA manifests and service workers for Org and Client portals', () => {
    for (const portal of ['portalOrganizaçãoTenant', 'portalClientEmpresa']) {
      const manifestPath = path.join(repoRoot, portal, 'public/manifest.webmanifest');
      const swPath = path.join(repoRoot, portal, 'public/sw.js');
      const indexHtml = fs.readFileSync(path.join(repoRoot, portal, 'index.html'), 'utf8');

      expect(fs.existsSync(manifestPath)).toBe(true);
      expect(fs.existsSync(swPath)).toBe(true);
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      expect(manifest.display).toBe('standalone');
      expect(Array.isArray(manifest.icons)).toBe(true);
      expect(indexHtml).toContain('manifest.webmanifest');
    }
  });

  it('mounts CommandPalette (Ctrl+K) in Portal Organização Layout', () => {
    const layout = fs.readFileSync(path.join(repoRoot, 'portalOrganizaçãoTenant/src/components/Layout.jsx'), 'utf8');
    expect(layout).toContain('CommandPalette');
  });

  it('mounts TicketResolutionPanel (CSAT + Confirm/Reopen) in Portal Cliente TicketDetail', () => {
    const detail = fs.readFileSync(path.join(repoRoot, 'portalClientEmpresa/src/pages/TicketDetail.jsx'), 'utf8');
    expect(detail).toContain('TicketResolutionPanel');
  });
});
