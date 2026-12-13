import { expect } from 'chai';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../../..');

describe('Wave 6 (Desktop Agent Security & DevOps Hardening)', () => {
  it('validates http/https protocol before shell.openExternal in desktop-agent', () => {
    const mainJs = fs.readFileSync(path.join(repoRoot, 'desktop-agent/src/main/main.js'), 'utf8');
    expect(mainJs).to.include("['https:', 'http:'].includes(parsed.protocol)");
  });

  it('disables arbitrary remote shell execution in desktop-agent remoteAccess.js', () => {
    const remoteJs = fs.readFileSync(path.join(repoRoot, 'desktop-agent/src/modules/remoteAccess.js'), 'utf8');
    expect(remoteJs).to.not.include('await this.executeCommand(data.command)');
    expect(remoteJs).to.include('desativada por política de segurança');
  });

  it('includes post-deploy backend healthcheck in scripts/deploy-qas.sh', () => {
    const deploySh = fs.readFileSync(path.join(repoRoot, 'scripts/deploy-qas.sh'), 'utf8');
    expect(deploySh).to.include('http://127.0.0.1:4003/api/health');
  });

  it('provides automated VPS backup script scripts/backup-vps.sh', () => {
    const backupPath = path.join(repoRoot, 'scripts/backup-vps.sh');
    expect(fs.existsSync(backupPath)).to.equal(true);
    const content = fs.readFileSync(backupPath, 'utf8');
    expect(content).to.include('pg_dump');
    expect(content).to.include('RETENTION_DAYS');
  });

  it('does not hardcode JWT_SECRET in docker-compose.yml and defines backend healthcheck', () => {
    const compose = fs.readFileSync(path.join(repoRoot, 'docker-compose.yml'), 'utf8');
    expect(compose).to.not.include('your-super-secret-jwt-key-change-in-production');
    expect(compose).to.include('${JWT_SECRET:?');
    expect(compose).to.include('/api/health');
  });
});
