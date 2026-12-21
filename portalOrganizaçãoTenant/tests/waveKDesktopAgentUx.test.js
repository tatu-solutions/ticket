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

describe('Onda K - Desktop Agent (CSP, HTML/DOM, Dark Mode, Modais Internos & Identidade T-Desk)', () => {
  it('corrige CSP, remove CDN externo de Chart.js, elimina </header> órfão e IDs duplicados em index.html', () => {
    const html = readRepoFile('desktop-agent/src/renderer/index.html');

    expect(html).not.toContain('http://localhost:3000');
    expect(html).not.toContain('cdn.jsdelivr.net');
    expect(html).toContain('http://localhost:4003');
    expect(html).toContain('https://*.tatusolutions.com');
    expect(html).toContain('node_modules/chart.js/dist/chart.umd.js');

    // Sem tag órfã </header>
    expect(html).not.toContain('</header>');

    // IDs userName e userRole únicos (cabeçalho usa headerUserName e headerUserRole)
    expect((html.match(/id="userName"/g) || []).length).toBe(1);
    expect((html.match(/id="userRole"/g) || []).length).toBe(1);
    expect(html).toContain('id="headerUserName"');
    expect(html).toContain('id="headerUserRole"');

    // Sem estilos inline claros hardcoded no index.html
    expect(html).not.toContain('color: #1e293b;');
    expect(html).not.toContain('color: #64748b;');
    expect(html).not.toContain('background: white;');
  });

  it('elimina 100% dos diálogos nativos (alert/confirm/prompt) e o componente React órfão no renderer do Desktop Agent', () => {
    expect(
      fs.existsSync(path.join(repoRoot, 'desktop-agent/src/renderer/components/RemoteAccessNotification.jsx'))
    ).toBe(false);

    const files = listSourceFiles('desktop-agent/src/renderer');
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

  it('implementa modais internos acessíveis, sincroniza headerUserName e remove cores claras hardcoded em app.js', () => {
    const appJs = readRepoFile('desktop-agent/src/renderer/app.js');

    expect(appJs).toContain('function showConfirmDialog');
    expect(appJs).toContain('function showPromptDialog');
    expect(appJs).toContain("getElementById('headerUserName')");
    expect(appJs).toContain("getElementById('headerUserRole')");

    expect(appJs).not.toContain('color: #1e293b');
    expect(appJs).not.toContain('color: #64748b');
    expect(appJs).not.toContain('background: white');
    expect(appJs).not.toContain('background: #f8fafc');
  });

  it('alinha paleta T-Desk Blue em themes.css, declara chart.js em package.json e ajusta minWidth em main.js', () => {
    const themes = readRepoFile('desktop-agent/src/renderer/themes.css');
    expect(themes).toContain('--color-primary: #2563eb;');
    expect(themes).toContain('.app-dialog-overlay');
    expect(themes).toContain('.app-dialog-card');

    const pkg = JSON.parse(readRepoFile('desktop-agent/package.json'));
    expect(pkg.dependencies['chart.js']).toBeTruthy();
    expect(pkg.build.publish.owner).toBe('tatu-solutions');

    const mainJs = readRepoFile('desktop-agent/src/main/main.js');
    expect(mainJs).toContain('minWidth: 720');
  });
});
