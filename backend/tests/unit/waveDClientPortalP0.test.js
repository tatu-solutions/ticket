import { expect } from 'chai';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { deriveServiceRequestStatus } from '../../src/modules/catalog/catalogControllerV2.js';
import { clientTicketAction } from '../../src/modules/tickets/ticketController.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readBackendSrc = (rel) => fs.readFileSync(path.resolve(__dirname, '../../src', rel), 'utf8');
const readClientSrc = (rel) => fs.readFileSync(path.resolve(__dirname, '../../../portalClientEmpresa/src', rel), 'utf8');

describe('Wave D — Portal do Cliente P0 (Self-Service, Aprovações, Catálogo Dinâmico & RBAC)', () => {
  describe('D1 — Backend Self-Service & Derivação de Estado', () => {
    it('deriveServiceRequestStatus deriva corretamente cancelled, rejected, pending_approval, completed, in_progress e approved', () => {
      expect(deriveServiceRequestStatus({ status: 'fechado', metadata: { cancelledByClient: true } })).to.equal('cancelled');
      expect(deriveServiceRequestStatus({ status: 'fechado', approvalStatus: 'cancelled' })).to.equal('cancelled');
      expect(deriveServiceRequestStatus({ status: 'fechado', approvalStatus: 'rejected' })).to.equal('rejected');
      expect(deriveServiceRequestStatus({ status: 'aguardando_aprovacao', approvalStatus: 'pending' })).to.equal('pending_approval');
      expect(deriveServiceRequestStatus({ status: 'resolvido', approvalStatus: 'approved' })).to.equal('completed');
      expect(deriveServiceRequestStatus({ status: 'fechado', approvalStatus: 'approved' })).to.equal('completed');
      expect(deriveServiceRequestStatus({ status: 'em_progresso', approvalStatus: 'approved' })).to.equal('in_progress');
      expect(deriveServiceRequestStatus({ status: 'novo', approvalStatus: 'approved' })).to.equal('approved');
    });

    it('clientTicketAction rejeita ação inválida com HTTP 400 antes de aceder à BD', async () => {
      let statusCode = null;
      let jsonBody = null;
      const req = {
        params: { id: 'ticket-1' },
        body: { action: 'delete_everything' },
        user: { id: 'u1', organizationId: 'org-1', role: 'client-user', userType: 'client' }
      };
      const res = {
        status(code) { statusCode = code; return this; },
        json(payload) { jsonBody = payload; return this; }
      };

      await clientTicketAction(req, res, (err) => { throw err; });
      expect(statusCode).to.equal(400);
      expect(jsonBody.success).to.equal(false);
    });

    it('regista POST /tickets/:id/client-action e POST /tickets/:id/cancel com isolamento multi-tenant e visibilidade cliente', () => {
      const routesSrc = readBackendSrc('routes/index.js');
      expect(routesSrc).to.include("router.post('/tickets/:id/client-action'");
      expect(routesSrc).to.include("router.post('/tickets/:id/cancel'");
      expect(routesSrc).to.include('ticketController.clientTicketAction');
      expect(routesSrc).to.include('ticketController.cancelTicket');

      const ctrlSrc = readBackendSrc('modules/tickets/ticketController.js');
      expect(ctrlSrc).to.include('export const clientTicketAction');
      expect(ctrlSrc).to.include('export const cancelTicket');
      expect(ctrlSrc).to.include('clientTicketVisibilityService.canViewTicket');
      expect(ctrlSrc).to.include("['aguardando_aprovacao', 'novo'].includes(ticket.status)");
      expect(ctrlSrc).to.include('cancelledByClient: true');
    });
  });

  describe('D2 — TicketResolutionPanel, TicketDetail, Dashboard & RequestDetail', () => {
    it('TicketResolutionPanel usa /client-action, sincroniza com useEffect e oculta-se em tickets rejeitados/cancelados', () => {
      const panelSrc = readClientSrc('components/TicketResolutionPanel.jsx');
      expect(panelSrc).to.include('/client-action');
      expect(panelSrc).to.include("action: 'confirm_resolution'");
      expect(panelSrc).to.include("action: 'reopen'");
      expect(panelSrc).to.include('useEffect(');
      expect(panelSrc).to.include('isRejectedOrCancelled');
      expect(panelSrc).to.not.include('api.put(`/tickets/${ticket.id}`');
    });

    it('TicketDetail expõe badges aguardando_aprovacao/rejeitado/cancelado, motivo de rejeição e botão Cancelar Solicitação', () => {
      const detailSrc = readClientSrc('pages/TicketDetail.jsx');
      expect(detailSrc).to.include('aguardando_aprovacao:');
      expect(detailSrc).to.include('rejeitado:');
      expect(detailSrc).to.include('cancelado:');
      expect(detailSrc).to.include('Cancelar Solicitação');
      expect(detailSrc).to.include('ticketService.cancel');
      expect(detailSrc).to.include('ticket.rejectionReason');
      expect(detailSrc).to.include('ticket.approvalComments');
    });

    it('RequestDetail corrige crash Number(estimatedCost).toFixed(2) e exibe ticketNumber', () => {
      const reqDetailSrc = readClientSrc('pages/RequestDetail.jsx');
      expect(reqDetailSrc).to.include('Number(request.catalogItem.estimatedCost).toFixed(2)');
      expect(reqDetailSrc).to.include('request.ticket?.ticketNumber');
    });
  });

  describe('D3 — ServiceCatalogHierarchical (18 campos, validação, crash fixes & pesquisa)', () => {
    it('suporta todos os 18 tipos de campos customizados, liga submit ao form, corrige crash toFixed, preserva itemCount e adiciona pesquisa', () => {
      const catSrc = readClientSrc('pages/ServiceCatalogHierarchical.jsx');
      const requiredFieldTypes = [
        'text', 'textarea', 'number', 'email', 'phone', 'url',
        'date', 'time', 'datetime', 'dropdown', 'radio', 'checkbox',
        'multiselect', 'file', 'currency', 'rating', 'slider', 'color'
      ];

      for (const ft of requiredFieldTypes) {
        expect(catSrc, `tipo de campo ${ft} ausente`).to.include(`case '${ft}':`);
      }

      expect(catSrc).to.include('id="service-request-form"');
      expect(catSrc).to.include('form="service-request-form"');
      expect(catSrc).to.include('validateCustomFields');
      expect(catSrc).to.include('closeRequestModal');
      expect(catSrc).to.include('itemCount: sub.itemCount ?? 0');
      expect(catSrc).to.include('formatEstimatedCost(');
      expect(catSrc).to.not.include('item.estimatedCost.toFixed(2)');
      expect(catSrc).to.not.include('selectedItem.estimatedCost.toFixed(2)');
      expect(catSrc).to.include('Pesquisar serviços ou categorias...');
      expect(catSrc).to.include('group relative bg-white');
    });
  });

  describe('D4 — RBAC Cliente (read <-> view, isClientAdmin) & Redirects de Rotas Legadas', () => {
    it('usePermissions unifica read <-> view, inclui client-admin em isClientAdmin e exporta hasPermission', () => {
      const permSrc = readClientSrc('hooks/usePermissions.js');
      expect(permSrc).to.include('expandActionAliases');
      expect(permSrc).to.include("if (action === 'view') aliases.add('read')");
      expect(permSrc).to.include("if (action === 'read') aliases.add('view')");
      expect(permSrc).to.include("hasRole('client-admin')");
      expect(permSrc).to.include('hasPermission,');
    });

    it('App.jsx redireciona /users, /directions, /departments e /sections para /organization?tab=...', () => {
      const appSrc = readClientSrc('App.jsx');
      expect(appSrc).to.include('path="/users" element={<Navigate to="/organization?tab=users" replace />}');
      expect(appSrc).to.include('path="/directions" element={<Navigate to="/organization?tab=directions" replace />}');
      expect(appSrc).to.include('path="/departments" element={<Navigate to="/organization?tab=departments" replace />}');
      expect(appSrc).to.include('path="/sections" element={<Navigate to="/organization?tab=sections" replace />}');

      const orgSrc = readClientSrc('pages/Organization.jsx');
      expect(orgSrc).to.include('useSearchParams');
      expect(orgSrc).to.include('isClientAdmin');
    });
  });
});
