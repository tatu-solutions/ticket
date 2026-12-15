import { expect } from 'chai';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '../../../portalClientEmpresa');
const readBackendSrc = (rel) => fs.readFileSync(path.resolve(__dirname, '../../src', rel), 'utf8');
const readClientSrc = (rel) => fs.readFileSync(path.resolve(clientRoot, 'src', rel), 'utf8');

const listClientSourceFiles = (dir) => {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listClientSourceFiles(full));
    } else if (/\.(js|jsx)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
};

describe('Wave F — Portal do Cliente P2 (Polimento UX, Dark Mode, Mobile e Quick-Wins)', () => {
  describe('F1 — Eliminação de alert()/confirm() nativos', () => {
    it('não existem chamadas a window.alert, window.confirm, alert() ou confirm() em portalClientEmpresa/src', () => {
      const files = listClientSourceFiles(path.join(clientRoot, 'src'));
      const nativeDialogRegex = /\bwindow\.(alert|confirm|prompt)\s*\(|(?<![.\w$])(alert|confirm|prompt)\s*\(/;
      const offenders = [];

      for (const file of files) {
        const content = fs.readFileSync(file, 'utf8');
        if (nativeDialogRegex.test(content)) {
          offenders.push(path.relative(clientRoot, file));
        }
      }

      expect(offenders, `Diálogos nativos encontrados em: ${offenders.join(', ')}`).to.deep.equal([]);
    });

    it('alerts.js usa SweetAlert2 com suporte a dark mode em confirmDelete e confirmAction', () => {
      const alertsSrc = readClientSrc('utils/alerts.js');
      expect(alertsSrc).to.include("import Swal from 'sweetalert2'");
      expect(alertsSrc).to.include('Swal.fire(');
      expect(alertsSrc).to.include('getSwalTheme');
    });
  });

  describe('F2 — TodoList (canEdit: false só-leitura, overflow-x-auto & modais)', () => {
    it('todoController expõe canEdit e TodoList respeita colaboradores só-leitura', () => {
      const todoCtrlSrc = readBackendSrc('modules/todos/todoController.js');
      expect(todoCtrlSrc).to.include('const canEdit = isOwner || Boolean(myCollaboration?.canEdit)');

      const todoSrc = readClientSrc('pages/TodoList.jsx');
      expect(todoSrc).to.include('canEditTodo');
      expect(todoSrc).to.include('Só leitura');
      expect(todoSrc).to.include('draggable={editable}');
      expect(todoSrc).to.include('overflow-x-auto');
      expect(todoSrc).to.include('confirmDelete');
    });

    it('Modal, TodoModal e CollaboratorModal suportam fecho via backdrop click', () => {
      expect(readClientSrc('components/Modal.jsx')).to.include('onClick={onClose}');
      expect(readClientSrc('components/TodoModal.jsx')).to.include('onClick={onClose}');
      expect(readClientSrc('components/CollaboratorModal.jsx')).to.include('onClick={onClose}');
    });
  });

  describe('F3 — Traduções de Slugs Crus, Prazos < 24h & Branding T-Desk', () => {
    it('MyAssetDetail traduz asset.status e asset.type e aplica overflow-x-auto nas tabs', () => {
      const src = readClientSrc('pages/MyAssetDetail.jsx');
      expect(src).to.include('getStatusLabel(asset.status)');
      expect(src).to.include('getTypeLabel(asset.type)');
      expect(src).to.include("laptop: 'Portátil'");
      expect(src).to.include('overflow-x-auto');
    });

    it('MyProjectDetail traduz metodologia, RAID e status de tickets ligados', () => {
      const src = readClientSrc('pages/MyProjectDetail.jsx');
      expect(src).to.include('METHODOLOGY_LABELS[project.methodology]');
      expect(src).to.include('RAID_TYPE_LABELS[item.type]');
      expect(src).to.include('RAID_STATUS_LABELS[item.status]');
      expect(src).to.include('TICKET_STATUS_LABELS[t.status]');
      expect(src).to.include("em_progresso: 'Em Progresso'");
    });

    it('ServiceCatalogEnhanced formata prazos < 24h em horas e protege Number(estimatedCost).toFixed(2)', () => {
      const src = readClientSrc('pages/ServiceCatalogEnhanced.jsx');
      expect(src).to.include('item.estimatedDeliveryTime < 24');
      expect(src).to.include('selectedItem.estimatedDeliveryTime < 24');
      expect(src).to.include('Number(item.estimatedCost).toFixed(2)');
      expect(src).to.include('Number(selectedItem.estimatedCost).toFixed(2)');
    });

    it('ContextSelector suporta contextType e traduz roles; scripts públicos usam branding T-Desk', () => {
      const ctxSrc = readClientSrc('components/ContextSelector.jsx');
      expect(ctxSrc).to.include('ctx?.contextType || ctx?.type');
      expect(ctxSrc).to.include('ROLE_LABELS[context.role]');

      const unixScript = fs.readFileSync(path.join(clientRoot, 'public/scripts/inventory-scan-unix.sh'), 'utf8');
      const winScript = fs.readFileSync(path.join(clientRoot, 'public/scripts/inventory-scan-windows.ps1'), 'utf8');
      expect(unixScript).to.not.include('TatuTicket');
      expect(winScript).to.not.include('TatuTicket');
      expect(unixScript).to.include('T-Desk');
      expect(winScript).to.include('T-Desk');

      const usersLegacySrc = readClientSrc('pages/Users.jsx');
      expect(usersLegacySrc).to.not.include('min-w-[500px]');
      expect(usersLegacySrc).to.not.include('min-w-[400px]');
    });
  });

  describe('F4 — Notificações, Links Mortos, Sanitização XSS & ProtectedRoute', () => {
    it('NotificationItem inclui classe group e NotificationPanel aplica max-w responsivo sem link morto /notifications', () => {
      const itemSrc = readClientSrc('components/NotificationItem.jsx');
      expect(itemSrc).to.include('className={`group p-4');

      const panelSrc = readClientSrc('components/NotificationPanel.jsx');
      expect(panelSrc).to.include('max-w-[calc(100vw-2rem)]');
      expect(panelSrc).to.not.include("navigate('/notifications')");
    });

    it('elimina links mortos /tickets e /catalog e sanitiza HTML em KbDeflectionBanner', () => {
      expect(readClientSrc('pages/NewTicket.jsx')).to.not.include("navigate('/tickets')");
      expect(readClientSrc('pages/ServiceCatalog.jsx')).to.not.include("navigate('/tickets')");
      expect(readClientSrc('pages/CatalogAccessDenied.jsx')).to.include('redirectPath="/service-catalog"');

      const kbBannerSrc = readClientSrc('components/KbDeflectionBanner.jsx');
      expect(kbBannerSrc).to.include('sanitizeHtml(previewArticle.content');
    });

    it('App.jsx protege rotas administrativas e restritas com ProtectedRoute', () => {
      const appSrc = readClientSrc('App.jsx');
      expect(appSrc).to.include("import ProtectedRoute from './components/ProtectedRoute'");
      expect(appSrc).to.include('<ProtectedRoute');
      expect(appSrc).to.include('adminOrPerm');
      expect(appSrc).to.include('resource="hours_bank"');
      expect(appSrc).to.include('resource="assets"');

      const protectedSrc = readClientSrc('components/ProtectedRoute.jsx');
      expect(protectedSrc).to.include('adminOrPerm');
      expect(protectedSrc).to.include('anyPermissions');
      expect(protectedSrc).to.include('showDenied');
    });
  });
});
