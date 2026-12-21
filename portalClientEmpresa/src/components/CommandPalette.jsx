import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Search,
  Home,
  ShoppingCart,
  Ticket,
  BookOpen,
  Clock,
  Laptop,
  FolderKanban,
  CheckSquare,
  Building2,
  Download,
  User,
  X,
} from 'lucide-react'
import { usePermissions } from '../hooks/usePermissions'

const CLIENT_COMMANDS = [
  { id: 'dashboard', label: 'Ir para Dashboard', keywords: 'inicio home painel resumo', path: '/', icon: Home },
  { id: 'catalog', label: 'Nova Solicitação (Catálogo de Serviços)', keywords: 'abrir pedido ticket novo servico catalogo', path: '/service-catalog', icon: ShoppingCart },
  { id: 'requests', label: 'Minhas Solicitações & Tickets', keywords: 'tickets chamados pedidos historico', path: '/my-requests', icon: Ticket },
  { id: 'knowledge', label: 'Base de Conhecimento', keywords: 'artigos ajuda faq manuais kb', path: '/knowledge', icon: BookOpen },
  { id: 'projects', label: 'Meus Projetos', keywords: 'projetos cronograma tarefas', path: '/my-projects', icon: FolderKanban },
  { id: 'todos', label: 'Minhas Tarefas', keywords: 'todo lista tarefas pendentes', path: '/todos', icon: CheckSquare },
  { id: 'hours', label: 'Bolsa de Horas', keywords: 'horas saldo consumo banco tempo', path: '/hours-bank', icon: Clock, resource: 'hours_bank', action: 'view' },
  { id: 'assets', label: 'Meus Equipamentos', keywords: 'ativos inventario pc computador hardware', path: '/my-assets', icon: Laptop, resource: 'assets', action: 'view' },
  { id: 'organization', label: 'Minha Organização', keywords: 'empresa utilizadores departamentos direcoes equipa', path: '/organization', icon: Building2 },
  { id: 'agent', label: 'Download Desktop Agent', keywords: 'agente desktop app windows instalador', path: '/desktop-agent', icon: Download },
  { id: 'profile', label: 'Meu Perfil & Preferências', keywords: 'perfil senha tema conta configuracoes', path: '/profile', icon: User },
]

const CommandPalette = () => {
  const navigate = useNavigate()
  const { can } = usePermissions()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((prev) => !prev)
      } else if (e.key === 'Escape') {
        setOpen(false)
      }
    }

    const onOpenPalette = () => {
      setOpen(true)
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('tdesk-client:open-command-palette', onOpenPalette)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('tdesk-client:open-command-palette', onOpenPalette)
    }
  }, [])

  const filtered = useMemo(() => {
    const allowed = CLIENT_COMMANDS.filter((cmd) => !cmd.resource || can(cmd.resource, cmd.action || 'view'))
    const q = query.trim().toLowerCase()
    if (!q) return allowed
    return allowed.filter(
      (cmd) =>
        cmd.label.toLowerCase().includes(q) ||
        cmd.keywords.toLowerCase().includes(q) ||
        cmd.path.toLowerCase().includes(q)
    )
  }, [query, can])

  useEffect(() => {
    setSelectedIndex(0)
  }, [query, open])

  if (!open) return null

  const execute = (item) => {
    if (!item) return
    setOpen(false)
    setQuery('')
    navigate(item.path)
  }

  const handleInputKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex((prev) => (filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0))
    } else if (e.key === 'Enter' && filtered[selectedIndex]) {
      e.preventDefault()
      execute(filtered[selectedIndex])
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-black/50 backdrop-blur-xs"
      onClick={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Pesquisa rápida"
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-gray-800 rounded-xl shadow-2xl border border-gray-200 dark:border-gray-700 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center px-4 py-3 border-b border-gray-200 dark:border-gray-700 gap-3">
          <Search className="w-5 h-5 text-gray-400" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Ir para página ou ação... (ex: Solicitações, Catálogo, Ajuda)"
            className="flex-1 bg-transparent text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-0.5">
          {filtered.length === 0 ? (
            <p className="text-center text-sm text-gray-500 dark:text-gray-400 py-8">
              Nenhum resultado para &ldquo;{query}&rdquo;
            </p>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon
              const isSelected = idx === selectedIndex
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => execute(item)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left text-sm transition-colors ${
                    isSelected
                      ? 'bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 font-medium'
                      : 'text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700/60'
                  }`}
                >
                  <Icon className="w-4 h-4 flex-shrink-0" />
                  <span className="flex-1 truncate">{item.label}</span>
                  <span className="text-xs text-gray-400 dark:text-gray-500 hidden sm:inline">
                    {item.path}
                  </span>
                </button>
              )
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 flex items-center justify-between text-[11px] text-gray-500 dark:text-gray-400">
          <span>↑↓ para navegar • Enter para abrir</span>
          <span>ESC para fechar</span>
        </div>
      </div>
    </div>
  )
}

export default CommandPalette
