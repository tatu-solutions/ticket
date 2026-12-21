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

describe('Onda H - Portal SaaS (Footers Duplicados, Newsletter, Dark Mode, Responsividade & Limpeza)', () => {
  it('elimina footers duplicados em Features.jsx e Pricing.jsx', () => {
    const features = readRepoFile('portalSaaS/src/pages/Features.jsx');
    const pricing = readRepoFile('portalSaaS/src/pages/Pricing.jsx');

    expect(features).not.toMatch(/<footer\b/i);
    expect(pricing).not.toMatch(/<footer\b/i);
  });

  it('torna a Newsletter funcional no Footer e elimina resíduos TatuTicket', () => {
    const footer = readRepoFile('portalSaaS/src/components/Footer.jsx');
    expect(footer).toContain('handleNewsletterSubmit');
    expect(footer).toContain('saasAPI.sendContact');
    expect(footer).toContain('new Date().getFullYear()');
    expect(footer).not.toMatch(/tatuticket/i);

    const files = listSourceFiles('portalSaaS/src');
    const brandOffenders = files
      .filter((file) => /tatuticket/i.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(repoRoot, file));
    expect(brandOffenders).toEqual([]);
  });

  it('adiciona fecho por click-outside/ESC e Dark Mode completo no Header do Portal SaaS', () => {
    const header = readRepoFile('portalSaaS/src/components/Header.jsx');
    expect(header).toContain('handleClickOutside');
    expect(header).toContain("event.key === 'Escape'");
    expect(header).toContain('dark:bg-slate-800');
    expect(header).toContain('tdesk-organizacao.tatusolutions.com');
    expect(header).toContain('tdesk-cliente.tatusolutions.com');
  });

  it('corrige responsividade em Home, Pricing e OnboardingNew (md:scale-105, stepper e ThemeToggle)', () => {
    const home = readRepoFile('portalSaaS/src/pages/Home.jsx');
    const pricing = readRepoFile('portalSaaS/src/pages/Pricing.jsx');
    const onboarding = readRepoFile('portalSaaS/src/pages/OnboardingNew.jsx');

    expect(home).toContain('md:scale-105');
    expect(home).not.toMatch(/(?<!md:)scale-105/);
    expect(pricing).toContain('md:scale-105');
    expect(pricing).not.toMatch(/(?<!md:)scale-105/);

    expect(onboarding).toContain('ThemeToggle');
    expect(onboarding).toContain('sm:grid grid-cols-5');
    expect(onboarding).not.toContain('console.log(');
    expect(pricing).not.toContain('console.log(');
  });

  it('fornece feedback toast no formulário Contact e 404 navegável em App.jsx', () => {
    const contact = readRepoFile('portalSaaS/src/pages/Contact.jsx');
    expect(contact).toContain('toast.success');
    expect(contact).toContain('toast.error');
    expect(contact).toContain('getLandingPageConfig');

    const app = readRepoFile('portalSaaS/src/App.jsx');
    expect(app).toContain('NotFoundPage');
    expect(app).toContain('Voltar ao Início');
  });

  it('remove os 16 ficheiros legados/mortos do Portal SaaS', () => {
    const removedFiles = [
      'portalSaaS/src/pages/Onboarding.jsx',
      'portalSaaS/src/pages/Trial.jsx',
      'portalSaaS/src/pages/SaasDashboard.jsx',
      'portalSaaS/src/components/saas/Analytics.jsx',
      'portalSaaS/src/components/saas/DashboardOverview.jsx',
      'portalSaaS/src/components/saas/Organizations.jsx',
      'portalSaaS/src/components/saas/SaasSettings.jsx',
      'portalSaaS/src/components/saas/UserManagement.jsx',
      'portalSaaS/src/components/onboarding/AdminUserStep.jsx',
      'portalSaaS/src/components/onboarding/CompanyInfoStep.jsx',
      'portalSaaS/src/components/onboarding/ConfigurationStep.jsx',
      'portalSaaS/src/components/onboarding/PaymentStep.jsx',
      'portalSaaS/src/components/onboarding/StepProgress.jsx',
      'portalSaaS/src/components/onboarding/SuccessStep.jsx',
      'portalSaaS/src/components/onboarding/SummaryStep.jsx',
      'portalSaaS/src/components/payments/PaymentStep.jsx',
    ];

    for (const rel of removedFiles) {
      expect(fs.existsSync(path.join(repoRoot, rel))).toBe(false);
    }
  });
});
