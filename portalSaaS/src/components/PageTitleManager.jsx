import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const APP_TITLE = 'T-Desk';

const ROUTE_TITLES = {
  '/': 'Gestão de Tickets e Helpdesk Empresarial',
  '/features': 'Funcionalidades',
  '/pricing': 'Preços e Planos',
  '/produtos': 'Produtos',
  '/about': 'Sobre Nós',
  '/contact': 'Contacto',
  '/onboarding': 'Começar Teste Gratuito',
};

const PageTitleManager = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    const section = ROUTE_TITLES[pathname] || 'Plataforma SaaS';
    document.title = `${section} • ${APP_TITLE}`;
  }, [pathname]);

  return null;
};

export default PageTitleManager;
