import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Home,
  Ticket,
  PlusCircle,
  Users,
  Building2,
  BarChart3,
  Settings,
  Timer,
  BookOpen,
  FolderKanban,
  ShoppingCart,
  CreditCard,
  CheckSquare,
  Bug,
  GitPullRequest,
  ThumbsUp,
  X,
} from 'lucide-react';
import { usePermissions } from '../hooks/usePermissions';

const COMMANDS = [
  { id: 'dashboard', label: 'Ir para Dashboard', keywords: 'inicio home painel', path: '/', icon: Home, permission: 'dashboard.view' },
  { id: 'tickets', label: 'Listar Tickets', keywords: 'chamados suporte fila', path: '/tickets', icon: Ticket, permission: 'tickets.view' },
  { id: 'problems', label: 'Gestão de Problemas (ITIL v4)', keywords: 'problemas causa raiz rca kedb workaround', path: '/problems', icon: Bug, permission: 'tickets.view' },
  { id: 'changes', label: 'Gestão de Mudanças / RFC (CAB)', keywords: 'mudancas rfc cab rollback manutencao fsc itil', path: '/changes', icon: GitPullRequest, permission: 'tickets.view' },
  { id: 'new-ticket', label: 'Criar Novo Ticket', keywords: 'abrir chamado novo', path: '/tickets/new', icon: PlusCircle, permission: 'tickets.create' },
  { id: 'clients', label: 'Empresas Clientes', keywords: 'clientes empresas contas', path: '/clients', icon: Building2, permission: 'clients.view' },
  { id: 'users', label: 'Equipa & Utilizadores', keywords: 'agentes usuarios equipa', path: '/users', icon: Users, permission: 'users.view' },
  { id: 'catalog', label: 'Catálogo de Serviços', keywords: 'servicos categorias itens', path: '/catalog', icon: ShoppingCart, permission: 'catalog.view' },
  { id: 'catalog-approvals', label: 'Aprovações de Solicitações', keywords: 'aprovar aprovacoes pendentes catalogo', path: '/catalog/approvals', icon: ThumbsUp, permission: 'catalog.approve' },
  { id: 'projects', label: 'Projetos', keywords: 'gantt kanban fases tarefas', path: '/projects', icon: FolderKanban, permission: 'projects.view' },
  { id: 'todos', label: 'Minhas Tarefas', keywords: 'todo tarefas lista', path: '/todos', icon: CheckSquare },
  { id: 'hours', label: 'Bolsa de Horas', keywords: 'horas banco tempo', path: '/hours-bank', icon: Timer, permission: 'hours_bank.view' },
  { id: 'knowledge', label: 'Base de Conhecimento', keywords: 'artigos kb faq', path: '/knowledge', icon: BookOpen, permission: 'knowledge.view' },
  { id: 'reports', label: 'Relatórios & Analytics', keywords: 'relatorios graficos sla', path: '/reports', icon: BarChart3, permission: 'reports.view' },
  { id: 'settings', label: 'Configurações (Email, CSAT, Triagem, DNS)', keywords: 'smtp imap email csat triagem dns', path: '/settings', icon: Settings, permission: 'settings.view' },
  { id: 'subscription', label: 'Subscrição & Plano', keywords: 'plano faturacao pagamento upgrade', path: '/subscription', icon: CreditCard, permission: 'settings.view' },
];

const CommandPalette = () => {
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    const onOpenPalette = () => {
      setOpen(true);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('tdesk:open-command-palette', onOpenPalette);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('tdesk:open-command-palette', onOpenPalette);
    };
  }, []);

  const filtered = useMemo(() => {
    const allowed = COMMANDS.filter((cmd) => !cmd.permission || hasPermission(cmd.permission));
    const q = query.trim().toLowerCase();
    if (!q) return allowed;
    return allowed.filter(
      (cmd) =>
        cmd.label.toLowerCase().includes(q) ||
        cmd.keywords.toLowerCase().includes(q) ||
        cmd.path.toLowerCase().includes(q)
    );
  }, [query, hasPermission]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, open]);

  if (!open) return null;

  const execute = (item) => {
    if (!item) return;
    setOpen(false);
    setQuery('');
    navigate(item.path);
  };

  const handleInputKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === 'Enter' && filtered[selectedIndex]) {
      e.preventDefault();
      execute(filtered[selectedIndex]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-black/50 backdrop-blur-xs"
      onClick={() => setOpen(false)}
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
            placeholder="Ir para página ou ação... (ex: Tickets, Email, Relatórios)"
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

        <ul className="max-h-80 overflow-y-auto py-2">
          {filtered.length === 0 ? (
            <li className="px-4 py-6 text-center text-sm text-gray-500 dark:text-gray-400">
              Nenhum comando encontrado para &quot;{query}&quot;
            </li>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === selectedIndex;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => execute(item)}
                    className={`w-full flex items-center gap-3 px-4 py-2.5 text-left text-sm transition-colors ${
                      active
                        ? 'bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300'
                        : 'text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700/50'
                    }`}
                  >
                    <Icon className="w-4 h-4 flex-shrink-0" />
                    <span className="flex-1 font-medium">{item.label}</span>
                    <span className="text-xs text-gray-400">{item.path}</span>
                  </button>
                </li>
              );
            })
          )}
        </ul>

        <div className="px-4 py-2 bg-gray-50 dark:bg-gray-900/50 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
          <span>↑↓ navegar · Enter abrir · Esc fechar</span>
          <kbd className="px-1.5 py-0.5 rounded bg-gray-200 dark:bg-gray-700 font-mono">Ctrl+K</kbd>
        </div>
      </div>
    </div>
  );
};

export default CommandPalette;
