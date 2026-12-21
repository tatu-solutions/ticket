import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const APP_TITLE = 'T-Desk Backoffice';

const EXACT_TITLES = {
  '/': 'Dashboard',
  '/login': 'Iniciar Sessão',
  '/dashboard': 'Dashboard',
  '/organizations': 'Organizações',
  '/organizations/new': 'Nova Organização',
  '/users': 'Utilizadores',
  '/users/new': 'Novo Utilizador',
  '/plans': 'Planos',
  '/plans/new': 'Novo Plano',
  '/subscriptions': 'Subscrições',
  '/subscriptions/pending': 'Aprovações Pendentes',
  '/monitoring': 'Estado do Sistema',
  '/monitoring/logs': 'Logs do Sistema',
  '/monitoring/performance': 'Performance',
  '/reports': 'Relatórios de Uso',
  '/reports/financial': 'Relatórios Financeiros',
  '/reports/support': 'Relatórios de Suporte',
  '/settings': 'Configurações Gerais',
  '/settings/email': 'Configurações de Email',
  '/settings/security': 'Segurança',
  '/settings/integrations': 'Integrações',
  '/settings/landing-page': 'Landing Page',
  '/audit': 'Logs de Auditoria',
  '/audit/history': 'Histórico de Alterações',
  '/downloads/desktop-agent': 'Desktop Agent',
};

const PREFIX_TITLES = [
  ['/organizations/', 'Organização'],
  ['/users/', 'Editar Utilizador'],
  ['/plans/', 'Editar Plano'],
];

const resolveTitle = (pathname) => {
  if (EXACT_TITLES[pathname]) return EXACT_TITLES[pathname];
  for (const [prefix, label] of PREFIX_TITLES) {
    if (pathname.startsWith(prefix)) return label;
  }
  return 'Provider';
};

const PageTitleManager = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    const section = resolveTitle(pathname);
    document.title = `${section} • ${APP_TITLE}`;
  }, [pathname]);

  return null;
};

export default PageTitleManager;
