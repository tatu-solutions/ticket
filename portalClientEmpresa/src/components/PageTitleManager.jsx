import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

const APP_TITLE = 'Portal Cliente T-Desk'

const EXACT_TITLES = {
  '/': 'Dashboard',
  '/login': 'Iniciar Sessão',
  '/register': 'Criar Conta',
  '/service-catalog': 'Catálogo de Serviços',
  '/my-requests': 'Minhas Solicitações',
  '/knowledge': 'Base de Conhecimento',
  '/hours-bank': 'Bolsa de Horas',
  '/my-assets': 'Meus Equipamentos',
  '/my-projects': 'Meus Projetos',
  '/todos': 'Minhas Tarefas',
  '/organization': 'Minha Organização',
  '/desktop-agent': 'Desktop Agent',
  '/profile': 'Meu Perfil',
  '/catalog/access-denied': 'Acesso Restrito ao Catálogo',
}

const PREFIX_TITLES = [
  ['/tickets/', 'Detalhe do Ticket'],
  ['/my-requests/', 'Detalhe da Solicitação'],
  ['/my-projects/', 'Detalhe do Projeto'],
  ['/my-assets/', 'Detalhe do Equipamento'],
]

const resolveTitle = (pathname) => {
  if (EXACT_TITLES[pathname]) return EXACT_TITLES[pathname]
  for (const [prefix, label] of PREFIX_TITLES) {
    if (pathname.startsWith(prefix)) return label
  }
  return 'Início'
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
