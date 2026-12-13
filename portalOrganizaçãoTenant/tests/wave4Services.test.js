import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const orgSrc = path.resolve(__dirname, '../src');
const clientSrc = path.resolve(__dirname, '../../portalClientEmpresa/src');

describe('Wave 4 (Portal Organização & Cliente Contracts + Performance)', () => {
  it('planService does not duplicate /api prefix', () => {
    const content = fs.readFileSync(path.join(orgSrc, 'services/planService.js'), 'utf8');
    expect(content).not.toContain('/api/plan-features/');
    expect(content).toContain('/plan-features/organization/current');
  });

  it('hoursService uses plural /hours-banks routes', () => {
    const content = fs.readFileSync(path.join(orgSrc, 'services/hoursService.js'), 'utf8');
    expect(content).not.toMatch(/['"`]\/hours-bank(?:['"`/])/);
    expect(content).toContain("'/hours-banks'");
  });

  it('catalogAccessService uses mounted /catalog-access/client-users routes', () => {
    const content = fs.readFileSync(path.join(orgSrc, 'services/catalogAccessService.js'), 'utf8');
    expect(content).not.toContain('/client-users/${clientUserId}/catalog-access');
    expect(content).toContain('/catalog-access/client-users/${clientUserId}');
  });

  it('Sidebar restores /settings link in bottomMenuItems', () => {
    const content = fs.readFileSync(path.join(orgSrc, 'components/Sidebar.jsx'), 'utf8');
    expect(content).toContain("path: '/settings'");
  });

  it('DynamicIcon in Org and Client portals does not star-import all lucide-react icons', () => {
    const orgDynamic = fs.readFileSync(path.join(orgSrc, 'components/DynamicIcon.jsx'), 'utf8');
    const clientDynamic = fs.readFileSync(path.join(clientSrc, 'components/DynamicIcon.jsx'), 'utf8');
    expect(orgDynamic).not.toContain('import * as LucideIcons');
    expect(clientDynamic).not.toContain('import * as LucideIcons');
  });
});
