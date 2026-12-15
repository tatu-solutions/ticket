import { expect } from 'chai';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { schemas } from '../../src/middleware/validate.js';
import {
  normalizeOptionalUuid,
  normalizeOptionalText,
  createClientUser,
  resetClientUserPassword
} from '../../src/modules/clients/clientStructureController.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readBackendSrc = (rel) => fs.readFileSync(path.resolve(__dirname, '../../src', rel), 'utf8');
const readClientSrc = (rel) => fs.readFileSync(path.resolve(__dirname, '../../../portalClientEmpresa/src', rel), 'utf8');

describe('Wave E — Portal do Cliente P1 (Estabilidade, Dados Reais e Contratos)', () => {
  describe('E1 — Profile, Sessão & ContextSwitcher', () => {
    it('schemas.updateProfile aceita phone vazio ou null sem retornar HTTP 400', () => {
      const emptyPhone = schemas.updateProfile.validate({ name: 'Pedro Cliente', phone: '' });
      expect(emptyPhone.error).to.equal(undefined);

      const nullPhone = schemas.updateProfile.validate({ name: 'Pedro Cliente', phone: null });
      expect(nullPhone.error).to.equal(undefined);
    });

    it('Profile hidrata via GET /auth/profile, api.js protege /auth/change-password e ContextSwitcher prioriza clientName + contextType', () => {
      const profileSrc = readClientSrc('pages/Profile.jsx');
      expect(profileSrc).to.include('authService.getProfile()');

      const apiSrc = readClientSrc('services/api.js');
      expect(apiSrc).to.include("/auth/change-password");
      expect(apiSrc).to.include("/users/password");

      const storeSrc = readClientSrc('store/authStore.js');
      expect(storeSrc).to.include('context: null');
      expect(storeSrc).to.include('mergeUserWithContext');

      const loginSrc = readClientSrc('pages/Login.jsx');
      expect(loginSrc).to.include('setAuth(response.user, response.token, response.context || null)');

      const switcherSrc = readClientSrc('components/ContextSwitcher.jsx');
      expect(switcherSrc).to.include('ctx?.contextType || ctx?.type');
      expect(switcherSrc).to.include("const currentPortal = 'client'");
      expect(switcherSrc).to.include('activeContext?.clientName');
      expect(switcherSrc).to.not.include("window.location.hostname.includes('organizacao')");
    });
  });

  describe('E2 — MyRequests & GET /api/tickets/my-tickets Server-Side', () => {
    it('getMyTickets suporta dateFrom, dateTo, pesquisa em CatalogItem, estados derivados e counts agregados', () => {
      const ctrlSrc = readBackendSrc('modules/tickets/ticketController.js');
      expect(ctrlSrc).to.include('classifyMyTicketStatus');
      expect(ctrlSrc).to.include('dateFrom');
      expect(ctrlSrc).to.include('dateTo');
      expect(ctrlSrc).to.include("status === 'cancelado'");
      expect(ctrlSrc).to.include("status === 'rejeitado'");
      expect(ctrlSrc).to.include('counts,');

      const myReqSrc = readClientSrc('pages/MyRequests.jsx');
      expect(myReqSrc).to.include('debouncedSearch');
      expect(myReqSrc).to.include("api.get('/tickets/my-tickets', { params })");
      expect(myReqSrc).to.include('response.data?.pagination');
      expect(myReqSrc).to.include('response.data?.counts');
    });
  });

  describe('E3 — TimeTrackerReadOnly & timeTrackingController', () => {
    it('timeTrackingController valida visibilidade de cliente, expõe técnico no timer ativo e TimeTrackerReadOnly lê lastPauseAt', () => {
      const timerCtrlSrc = readBackendSrc('modules/timeTracking/timeTrackingController.js');
      expect(timerCtrlSrc).to.include('verifyClientTicketTimerAccess');
      expect(timerCtrlSrc).to.include('clientTicketVisibilityService.canViewTicket');
      expect(timerCtrlSrc).to.include("as: 'user'");

      const timerUiSrc = readClientSrc('components/TimeTrackerReadOnly.jsx');
      expect(timerUiSrc).to.include('timer.lastPauseAt || timer.lastPauseStart');
      expect(timerUiSrc).to.include('timer.user?.name');
    });
  });

  describe('E4 & E5 — KnowledgeBase & HoursBank', () => {
    it('KnowledgeBase lê catalogCategory + authorOrgUser, achata subcategorias, protege content nulo e sanitiza HTML', () => {
      const kbSrc = readClientSrc('pages/KnowledgeBase.jsx');
      expect(kbSrc).to.include('flattenCategoriesTree');
      expect(kbSrc).to.include('article?.catalogCategory');
      expect(kbSrc).to.include('article?.authorOrgUser?.name');
      expect(kbSrc).to.include('sanitizeHtml(');
    });

    it('HoursBank exibe performedByOrgUser, protege NaN%, formata .toFixed(1) e calcula sinal correto em ajustes', () => {
      const hbSrc = readClientSrc('pages/HoursBank.jsx');
      expect(hbSrc).to.include('transaction.performedByOrgUser || transaction.performedBy');
      expect(hbSrc).to.include('total > 0 ? Math.max(0, (used / total) * 100) : 0');
      expect(hbSrc).to.include("transaction.type === 'ajuste' && rawHours >= 0");
      expect(hbSrc).to.include('Math.abs(rawHours).toFixed(1)');
    });
  });

  describe('E6 — MyAssets & Isolamento de Licenças no Inventário', () => {
    it('inventoryController isola getStatistics, getLicenses e getLicenseById por clientId para clientes e MyAssets mantém filtros visíveis', () => {
      const invSrc = readBackendSrc('modules/inventory/inventoryController.js');
      expect(invSrc).to.include('isClientInventoryUser');
      expect(invSrc).to.include('where: { organizationId, clientId: req.user.clientId }');

      const assetsSrc = readClientSrc('pages/MyAssets.jsx');
      expect(assetsSrc).to.include('(statistics || assets.length > 0 || filterType || searchTerm)');
      expect(assetsSrc).to.include('Limpar filtros');
      expect(assetsSrc).to.not.include('browser-collect');

      const collectorSrc = readClientSrc('components/BrowserInventoryCollector.jsx');
      expect(collectorSrc).to.not.include('sendInventoryToServer');
      expect(collectorSrc).to.include('/desktop-agent');
    });
  });

  describe('E7 — Organização do Cliente (UUIDs, Inativos, Reativação e Reset de Senha)', () => {
    it('normalizeOptionalUuid e normalizeOptionalText convertem strings vazias para null e preservam valores válidos', () => {
      expect(normalizeOptionalUuid('')).to.equal(null);
      expect(normalizeOptionalUuid('   ')).to.equal(null);
      expect(normalizeOptionalUuid(null)).to.equal(null);
      expect(normalizeOptionalUuid(undefined)).to.equal(undefined);
      expect(normalizeOptionalUuid('123e4567-e89b-12d3-a456-426614174000')).to.equal('123e4567-e89b-12d3-a456-426614174000');

      expect(normalizeOptionalText('')).to.equal(null);
      expect(normalizeOptionalText('  TI  ')).to.equal('TI');
    });

    it('createClientUser rejeita nome/email em falta com HTTP 400 antes da BD', async () => {
      let statusCode = null;
      let body = null;
      const req = {
        body: { name: '', email: '' },
        user: { id: 'admin-1', organizationId: 'org-1', clientId: 'client-1', email: 'admin@client.com' }
      };
      const res = {
        status(code) { statusCode = code; return this; },
        json(payload) { body = payload; return this; }
      };

      await createClientUser(req, res, (err) => { throw err; });
      expect(statusCode).to.equal(400);
      expect(body.success).to.equal(false);
    });

    it('regista rotas activate e reset-password de /client/users e integra nos separadores da Organização', () => {
      expect(resetClientUserPassword).to.be.a('function');

      const routesSrc = readBackendSrc('routes/index.js');
      expect(routesSrc).to.include("router.put('/client/users/:id/activate'");
      expect(routesSrc).to.include("router.put('/client/users/:id/reset-password'");

      const structSrc = readBackendSrc('modules/clients/clientStructureController.js');
      expect(structSrc).to.include('export const activateClientUser');
      expect(structSrc).to.include('export const resetClientUserPassword');
      expect(structSrc).to.not.include("clientId,\n        isActive: true");

      const deptSrc = readClientSrc('components/organization/DepartmentsTab.jsx');
      expect(deptSrc).to.include('directionId: formData.directionId ? formData.directionId : null');
      expect(deptSrc).to.include('error.response?.data?.error || error.response?.data?.message');
      expect(deptSrc).to.not.include('o departments');

      const secSrc = readClientSrc('components/organization/SectionsTab.jsx');
      expect(secSrc).to.include('departmentId: formData.departmentId ? formData.departmentId : null');
      expect(secSrc).to.include('error.response?.data?.error || error.response?.data?.message');

      const usersSrc = readClientSrc('components/organization/UsersTab.jsx');
      expect(usersSrc).to.include('activateClientUser');
      expect(usersSrc).to.include('resetClientUserPassword');
      expect(usersSrc).to.include('statusFilter');
      expect(usersSrc).to.include('Senha Inicial (Opcional)');
    });
  });

  describe('E8 — FileUpload Reset & TicketDetail Error/Resolvido UX', () => {
    it('FileUpload limpa estado interno via resetTrigger e TicketDetail trata erro com retry e guia utilizador em status resolvido', () => {
      const uploadSrc = readClientSrc('components/FileUpload.jsx');
      expect(uploadSrc).to.include('resetTrigger');
      expect(uploadSrc).to.include('URL.revokeObjectURL');
      expect(uploadSrc).to.include("inputRef.current.value = ''");

      const detailSrc = readClientSrc('pages/TicketDetail.jsx');
      expect(detailSrc).to.include('resetTrigger={uploadResetKey}');
      expect(detailSrc).to.include('Tentar novamente');
      expect(detailSrc).to.include("ticket.status !== 'resolvido'");
      expect(detailSrc).to.include('Este ticket foi marcado como resolvido.');
      expect(detailSrc).to.include('sanitizeHtml(');
    });
  });
});
