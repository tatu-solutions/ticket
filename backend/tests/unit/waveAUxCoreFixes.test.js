import { expect } from 'chai';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  formatTicketStatus,
  formatSlaTimeRemaining,
  buildSlaHighlightHtml,
} from '../../src/services/emailLayoutBuilder.js';
import emailProcessor from '../../src/services/emailProcessor.js';
import notificationService, {
  resolveTicketRequester,
  notifyTicketRejected,
} from '../../src/modules/notifications/notificationService.js';
import { schemas } from '../../src/middleware/validate.js';
import ticketVisibilityService from '../../src/services/ticketVisibilityService.js';
import clientTicketVisibilityService from '../../src/services/clientTicketVisibilityService.js';
import { PERMISSION_HIERARCHY } from '../../src/middleware/smartPermission.js';
import { requireAnyPermission } from '../../src/middleware/permission.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readSrc = (relPath) => fs.readFileSync(path.resolve(__dirname, '../../src', relPath), 'utf8');

describe('Wave A — Backend Core, Emails/SLA, Tickets, RBAC & Catalog Fixes', () => {
  describe('A1 — Emails, SLA e Notificações', () => {
    it('formata { hours, minutes } de SLA sem produzir "[object Object]" e suporta aguardando_aprovacao', () => {
      expect(formatTicketStatus('aguardando_aprovacao').label).to.equal('Aguardando Aprovação');
      expect(formatSlaTimeRemaining({ hours: 1, minutes: 25 })).to.equal('1h 25min');
      expect(formatSlaTimeRemaining({ hours: 0, minutes: 45 })).to.equal('45 min');

      const slaHtml = buildSlaHighlightHtml({
        mode: 'warning',
        type: 'resolution',
        percentage: 90,
        timeRemaining: { hours: 1, minutes: 15 },
      });
      expect(slaHtml).to.include('1h 15min');
      expect(slaHtml).to.not.include('[object Object]');

      const emailData = emailProcessor.buildTicketUpdateEmailData(
        { id: 't1', ticketNumber: 'TKT-1', subject: 'Teste SLA', status: 'aguardando_aprovacao', priority: 'alta' },
        { slaWarning: { type: 'resolution', percentage: 75, timeRemaining: { hours: 2, minutes: 10 } } },
        { organizationName: 'Org Teste' }
      );
      expect(emailData.html).to.include('2h 10min');
      expect(emailData.text).to.include('2h 10min');
      expect(emailData.html).to.not.include('[object Object]');
      expect(emailData.text).to.not.include('[object Object]');
    });

    it('resolveTicketRequester suporta tickets polimórficos com requesterId null e exporta notifyTicketRejected', () => {
      expect(resolveTicketRequester({ requesterId: null, requesterClientUserId: 'cu-1' })).to.deep.equal({
        id: 'cu-1',
        type: 'client',
      });
      expect(resolveTicketRequester({ requesterId: null, requesterOrgUserId: 'ou-1' })).to.deep.equal({
        id: 'ou-1',
        type: 'organization',
      });
      expect(typeof notifyTicketRejected).to.equal('function');
      expect(typeof notificationService.notifyTicketRejected).to.equal('function');

      const notifSrc = readSrc('modules/notifications/notificationService.js');
      expect(notifSrc).to.include("'catalogCategoryId'");
      expect(notifSrc).to.not.include("'categoryId'");
    });

    it('slaMonitor pausa em aguardando_aprovacao, usa OrganizationUser em findSupervisor e subscriptionNotificationService usa config/email.js', () => {
      const slaSrc = readSrc('jobs/slaMonitor.js');
      expect(slaSrc).to.include("'aguardando_aprovacao'");
      expect(slaSrc).to.not.include('await User.findOne');

      const subSrc = readSrc('services/subscriptionNotificationService.js');
      expect(subSrc).to.include("from '../config/email.js'");
      expect(subSrc).to.not.include('emailService.sendEmail');
    });
  });

  describe('A2 — Validação, Segurança, Visibilidade, Comentários, Merge e Isolamento', () => {
    it('schemas.updateTicket preserva os 7 campos de roteamento/categoria/tipo e schemas.updateProfile aceita phone vazio', () => {
      const validUuid = '11111111-1111-4111-8111-111111111111';
      const { error: updErr, value: updVal } = schemas.updateTicket.validate(
        {
          catalogCategoryId: validUuid,
          directionId: validUuid,
          sectionId: '',
          type: 'incidente',
          internalPriority: 'alta',
          resolutionStatus: 'em_analise',
        },
        { stripUnknown: true }
      );
      expect(updErr).to.equal(undefined);
      expect(updVal.catalogCategoryId).to.equal(validUuid);
      expect(updVal.directionId).to.equal(validUuid);
      expect(updVal.type).to.equal('incidente');
      expect(updVal.internalPriority).to.equal('alta');
      expect(updVal.resolutionStatus).to.equal('em_analise');

      const { error: profErr } = schemas.updateProfile.validate({ name: 'Maria Silva', phone: '' });
      expect(profErr).to.equal(undefined);

      const { error: createErr } = schemas.createTicket.validate({
        subject: 'Assunto válido',
        description: 'Descrição suficientemente longa para validar.',
        source: 'telefone',
      });
      expect(createErr).to.equal(undefined);

      const { error: deptErr } = schemas.updateDepartment.validate({ name: 'Suporte N2' });
      expect(deptErr).to.equal(undefined);
    });

    it('ticketVisibilityService permite ao próprio criador ver o seu ticket e clientTicketVisibilityService casa watchers por email', () => {
      expect(
        ticketVisibilityService.canViewTicket(
          { id: 'org-u1', role: 'agent', directionId: 'dir-a' },
          { requesterOrgUserId: 'org-u1', directionId: 'dir-b', assigneeId: 'org-u2', orgWatchers: [] }
        )
      ).to.equal(true);

      expect(
        clientTicketVisibilityService.canViewTicket(
          { id: 'cu-2', email: 'Maria@Cliente.ao', role: 'client-user', clientId: 'cli-1' },
          { requesterClientUserId: 'cu-1', clientWatchers: ['maria@cliente.ao'] }
        )
      ).to.equal(true);
    });

    it('protege contra SQL Injection em globalSearchService, status inválido em ticketMerge e vazamento em getMyTickets / hoursController', () => {
      const searchSrc = readSrc('services/globalSearchService.js');
      expect(searchSrc).to.include('plainto_tsquery');
      expect(searchSrc).to.include('sequelize.escape');
      expect(searchSrc).to.not.include("to_tsquery('portuguese', '${tsquery}')");

      const mergeSrc = readSrc('modules/tickets/ticketMergeController.js');
      expect(mergeSrc).to.not.include("'cancelado'");
      expect(mergeSrc).to.include('TimeEntry.update');

      const ticketSrc = readSrc('modules/tickets/ticketController.js');
      expect(ticketSrc).to.include('where[Op.and] = andConditions');
      expect(ticketSrc).to.include('notifyTicketApproved(ticket, userId, req.user.name)');
      expect(ticketSrc).to.include('notifyTicketRejected(ticket, userId, req.user.name, reason)');
      expect(ticketSrc).to.include("error: 'Aprovação pendente'");

      const hoursSrc = readSrc('modules/hours/hoursController.js');
      expect(hoursSrc).to.include('if (isClientActor(req.user))');
    });
  });

  describe('A3 — RBAC Unificado & Catálogo V2 + Anexos', () => {
    it('smartPermission mapeia equivalência read <-> view e manage, e requireAnyPermission suporta variádico e array', () => {
      expect(PERMISSION_HIERARCHY.read).to.include('view');
      expect(PERMISSION_HIERARCHY.view).to.include('read');
      expect(PERMISSION_HIERARCHY.create).to.include('manage');
      expect(PERMISSION_HIERARCHY.update).to.include('manage');
      expect(PERMISSION_HIERARCHY.approve).to.include('manage');

      expect(typeof requireAnyPermission(['catalog', 'approve'], ['tickets', 'update'])).to.equal('function');
      expect(typeof requireAnyPermission([['catalog', 'approve'], ['tickets', 'update']])).to.equal('function');
    });

    it('catalogService preserva anexos base64 e catalogControllerV2 devolve requiresApproval e approvalStatus real', () => {
      const catSvc = readSrc('services/catalogService.js');
      expect(catSvc).to.include('rawAttachments');
      expect(catSvc).to.include("sequelize.col('request_count')");

      const catCtrl = readSrc('modules/catalog/catalogControllerV2.js');
      expect(catCtrl).to.include('requiresApproval: Boolean(result.requiresApproval)');
      expect(catCtrl).to.not.include('where.requestStatus');
      expect(catCtrl).to.not.include('ticket.requestFormData');

      const catOrg = readSrc('modules/catalog/catalogOrganizationController.js');
      expect(catOrg).to.include('req.files');
      expect(catOrg).to.include('Attachment.create');
    });
  });
});
