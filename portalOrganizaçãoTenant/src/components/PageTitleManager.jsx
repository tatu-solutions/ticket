import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

const APP_TITLE = 'T-Desk'

const EXACT_TITLES = {
  '/': 'Dashboard',
  '/login': 'Iniciar Sessão',
  '/tickets': 'Tickets',
  '/tickets/new': 'Novo Ticket',
  '/tickets/kanban': 'Tickets Kanban',
  '/problems': 'Problemas (ITIL)',
  '/changes': 'Mudanças / RFC',
  '/projects': 'Projetos',
  '/projects/new': 'Novo Projeto',
  '/projects/reports': 'Relatórios de Projetos',
  '/clients': 'Clientes',
  '/users': 'Utilizadores',
  '/directions': 'Direções',
  '/departments': 'Departamentos',
  '/sections': 'Secções',
  '/catalog': 'Catálogo de Serviços',
  '/catalog/categories': 'Categorias do Catálogo',
  '/catalog/approvals': 'Aprovações de Solicitações',
  '/catalog/analytics': 'Analytics do Catálogo',
  '/inventory': 'Inventário',
  '/inventory/dashboard': 'Dashboard de Inventário',
  '/inventory/licenses': 'Licenças',
  '/inventory/organization': 'Inventário da Organização',
  '/inventory/clients': 'Inventário de Clientes',
  '/reports': 'Relatórios',
  '/reports/dashboard': 'Dashboard de Relatórios',
  '/reports/time': 'Relatório de Horas',
  '/reports/analytics': 'Analytics Avançado',
  '/knowledge': 'Base de Conhecimento',
  '/hours-bank': 'Bolsa de Horas',
  '/todos': 'Minhas Tarefas',
  '/slas': 'SLAs',
  '/priorities': 'Prioridades',
  '/types': 'Tipos de Ticket',
  '/tags': 'Tags',
  '/templates': 'Templates de Resposta',
  '/settings': 'Configurações',
  '/settings/roles': 'Gestão de Permissões',
  '/subscription': 'Subscrição & Plano',
  '/desktop-agent': 'Desktop Agent',
  '/profile': 'Meu Perfil',
}

const PREFIX_TITLES = [
  ['/tickets/', 'Detalhe do Ticket'],
  ['/projects/', 'Detalhe do Projeto'],
  ['/clients/', 'Detalhe do Cliente'],
  ['/inventory/', 'Detalhe do Ativo'],
  ['/settings/', 'Configurações'],
]

const resolveTitle = (pathname) => {
  if (EXACT_TITLES[pathname]) return EXACT_TITLES[pathname]
  for (const [prefix, label] of PREFIX_TITLES) {
    if (pathname.startsWith(prefix)) return label
  }
  return 'Portal Organização'
}

const PageTitleManager = () => {
  const { pathname } = useLocation()

  useEffect(() => {
    const section = resolveTitle(pathname)
    document.title = `${section} • ${APP_TITLE}`
  }, [pathname])

  return null
}

export default PageTitleManager
