import { useState, useEffect } from 'react';
import { Search, Filter, X, BookmarkPlus } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';
import CategoryTreeSelect from './CategoryTreeSelect';
import { promptInput } from '../utils/alerts';

const EMPTY_FILTERS = {
  search: '',
  status: '',
  priority: '',
  type: '',
  categoryId: '',
  departmentId: '',
  assigneeId: '',
  clientId: '',
  dateFrom: '',
  dateTo: ''
};

const STATUS_LABELS = {
  novo: 'Novo',
  aguardando_aprovacao: 'Aguardando Aprovação',
  em_progresso: 'Em Progresso',
  aguardando_cliente: 'Aguardando Cliente',
  resolvido: 'Resolvido',
  fechado: 'Fechado',
  cancelado: 'Cancelado'
};

const PRIORITY_LABELS = {
  baixa: 'Baixa',
  media: 'Média',
  alta: 'Alta',
  urgente: 'Urgente',
  critica: 'Crítica'
};

const TYPE_LABELS = {
  incidente: 'Incidente',
  requisicao: 'Requisição',
  problema: 'Problema',
  mudanca: 'Mudança'
};

const FILTER_LABELS = {
  search: 'Pesquisa',
  status: 'Status',
  priority: 'Prioridade',
  type: 'Tipo',
  categoryId: 'Categoria',
  departmentId: 'Departamento',
  assigneeId: 'Atribuído a',
  clientId: 'Solicitante',
  dateFrom: 'De',
  dateTo: 'Até'
};

const AdvancedSearch = ({ onSearch, onSaveSearch, externalFilters }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [filters, setFilters] = useState(EMPTY_FILTERS);

  const [categories, setCategories] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [users, setUsers] = useState([]);
  const [clients, setClients] = useState([]);

  useEffect(() => {
    loadFiltersData();
  }, []);

  // Sincronizar filtros vindos da URL (?status=, ?unassigned=true) ou pesquisas guardadas
  useEffect(() => {
    if (!externalFilters) return;
    const normalized = { ...EMPTY_FILTERS, ...externalFilters };
    if (normalized.assigneeId === 'null') {
      normalized.assigneeId = 'unassigned';
    }
    setFilters((prev) => {
      const changed = Object.keys(EMPTY_FILTERS).some((k) => (prev[k] || '') !== (normalized[k] || ''));
      return changed ? normalized : prev;
    });
  }, [externalFilters]);

  const loadFiltersData = async () => {
    try {
      const [categoriesRes, departmentsRes, usersRes, clientsRes] = await Promise.all([
        api.get('/catalog/categories'),
        api.get('/departments'),
        api.get('/users/assignable'), // Usar endpoint que retorna apenas usuários atribuíveis
        api.get('/clients-b2b')
      ]);

      setCategories(categoriesRes.data.categories || []);
      setDepartments(departmentsRes.data.departments || []);
      setUsers(usersRes.data.users || []);
      setClients(clientsRes.data.clients || []);
    } catch (error) {
      console.error('Erro ao carregar dados dos filtros:', error);
      toast.error('Algumas opções de filtro não puderam ser carregadas.');
    }
  };

  const toActiveFilters = (source) =>
    Object.entries(source).reduce((acc, [key, value]) => {
      if (value) acc[key] = value;
      return acc;
    }, {});

  const handleFilterChange = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }));
  };

  const handleSearch = (overrideFilters) => {
    const target = overrideFilters && typeof overrideFilters === 'object' && !overrideFilters.nativeEvent
      ? overrideFilters
      : filters;
    onSearch(toActiveFilters(target));
  };

  const handleRemoveSingleFilter = (key) => {
    const next = { ...filters, [key]: '' };
    setFilters(next);
    onSearch(toActiveFilters(next));
  };

  const handleClear = () => {
    setFilters(EMPTY_FILTERS);
    onSearch({});
  };

  const resolveFilterChipValue = (key, value) => {
    if (key === 'status') return STATUS_LABELS[value] || value;
    if (key === 'priority') return PRIORITY_LABELS[String(value).toLowerCase()] || value;
    if (key === 'type') return TYPE_LABELS[value] || value;
    if (key === 'assigneeId') {
      if (value === 'unassigned' || value === 'null') return 'Não atribuído';
      return users.find((u) => String(u.id) === String(value))?.name || value;
    }
    if (key === 'departmentId') {
      return departments.find((d) => String(d.id) === String(value))?.name || value;
    }
    if (key === 'clientId') {
      return clients.find((c) => String(c.id) === String(value))?.name || value;
    }
    if (key === 'categoryId') {
      const findInTree = (list) => {
        for (const item of list || []) {
          if (String(item.id) === String(value)) return item.name;
          const nested = findInTree(item.subcategories);
          if (nested) return nested;
        }
        return null;
      };
      return findInTree(categories) || value;
    }
    return value;
  };

  const activeFilterEntries = Object.entries(filters).filter(([, value]) => Boolean(value));

  const handleSave = async () => {
    const activeFilters = Object.entries(filters).reduce((acc, [key, value]) => {
      if (value) acc[key] = value;
      return acc;
    }, {});

    if (Object.keys(activeFilters).length === 0) {
      return;
    }

    const name = await promptInput({
      title: 'Guardar Pesquisa',
      inputPlaceholder: 'Ex: Tickets urgentes em aberto',
      confirmText: 'Guardar',
      required: true,
      requiredMessage: 'Informe um nome para a pesquisa'
    });
    if (name) {
      onSaveSearch?.({ name, filters: activeFilters });
    }
  };

  const activeFiltersCount = Object.values(filters).filter(Boolean).length;

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <Search className="w-5 h-5 text-primary-600" />
          <h3 className="font-semibold">Busca Avançada</h3>
          {activeFiltersCount > 0 && (
            <span className="px-2 py-1 bg-primary-100 text-primary-700 dark:bg-primary-900 dark:text-primary-300 text-xs font-medium rounded-full">
              {activeFiltersCount} filtro{activeFiltersCount > 1 ? 's' : ''}
            </span>
          )}
        </div>
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
        >
          <Filter className="w-4 h-4" />
        </button>
      </div>

      {/* Quick Search */}
      <div className="flex gap-2 mb-3">
        <div className="relative flex-1">
          <input
            type="text"
            value={filters.search}
            onChange={(e) => handleFilterChange('search', e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSearch();
            }}
            placeholder="Pesquisar por número ou assunto..."
            className="w-full pl-4 pr-10 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
          />
          {filters.search && (
            <button
              type="button"
              onClick={() => handleRemoveSingleFilter('search')}
              aria-label="Limpar pesquisa"
              title="Limpar pesquisa"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => handleSearch()}
          className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg flex items-center gap-2 transition-colors"
        >
          <Search className="w-4 h-4" />
          Buscar
        </button>
      </div>

      {/* Chips de filtros ativos */}
      {activeFilterEntries.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 mb-3">
          {activeFilterEntries.map(([key, value]) => (
            <span
              key={key}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 border border-primary-200 dark:border-primary-800"
            >
              <span>
                <strong>{FILTER_LABELS[key] || key}:</strong> {resolveFilterChipValue(key, value)}
              </span>
              <button
                type="button"
                onClick={() => handleRemoveSingleFilter(key)}
                aria-label={`Remover filtro ${FILTER_LABELS[key] || key}`}
                className="p-0.5 rounded-full hover:bg-primary-200/70 dark:hover:bg-primary-800/70 transition-colors"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={handleClear}
            className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline px-1.5 py-1"
          >
            Limpar tudo
          </button>
        </div>
      )}

      {/* Advanced Filters */}
      {isExpanded && (
        <div className="space-y-4 pt-4 border-t border-gray-200 dark:border-gray-700">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Status */}
            <div>
              <label className="block text-sm font-medium mb-2">Status</label>
              <select
                value={filters.status}
                onChange={(e) => handleFilterChange('status', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700"
              >
                <option value="">Todos</option>
                <option value="novo">Novo</option>
                <option value="aguardando_aprovacao">Aguardando Aprovação</option>
                <option value="em_progresso">Em Progresso</option>
                <option value="aguardando_cliente">Aguardando Cliente</option>
                <option value="resolvido">Resolvido</option>
                <option value="fechado">Fechado</option>
                <option value="cancelado">Cancelado</option>
              </select>
            </div>

            {/* Priority */}
            <div>
              <label className="block text-sm font-medium mb-2">Prioridade</label>
              <select
                value={filters.priority}
                onChange={(e) => handleFilterChange('priority', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700"
              >
                <option value="">Todas</option>
                <option value="baixa">Baixa</option>
                <option value="media">Média</option>
                <option value="alta">Alta</option>
                <option value="urgente">Urgente</option>
                <option value="critica">Crítica</option>
              </select>
            </div>

            {/* Type */}
            <div>
              <label className="block text-sm font-medium mb-2">Tipo</label>
              <select
                value={filters.type}
                onChange={(e) => handleFilterChange('type', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700"
              >
                <option value="">Todos</option>
                <option value="incidente">Incidente</option>
                <option value="requisicao">Requisição</option>
                <option value="problema">Problema</option>
                <option value="mudanca">Mudança</option>
              </select>
            </div>

            {/* Category */}
            <div>
              <label className="block text-sm font-medium mb-2">Categoria</label>
              <CategoryTreeSelect
                categories={categories}
                value={filters.categoryId}
                onChange={(value) => handleFilterChange('categoryId', value)}
                placeholder="Todas"
              />
            </div>

            {/* Department */}
            <div>
              <label className="block text-sm font-medium mb-2">Departamento</label>
              <select
                value={filters.departmentId}
                onChange={(e) => handleFilterChange('departmentId', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700"
              >
                <option value="">Todos</option>
                {departments.map(dept => (
                  <option key={dept.id} value={dept.id}>{dept.name}</option>
                ))}
              </select>
            </div>

            {/* Assignee */}
            <div>
              <label className="block text-sm font-medium mb-2">Atribuído a</label>
              <select
                value={filters.assigneeId}
                onChange={(e) => handleFilterChange('assigneeId', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700"
              >
                <option value="">Todos</option>
                <option value="unassigned">Não atribuído</option>
                {users.map(user => (
                  <option key={user.id} value={user.id}>{user.name}</option>
                ))}
              </select>
            </div>

            {/* Requester */}
            <div>
              <label className="block text-sm font-medium mb-2">Solicitante</label>
              <select
                value={filters.clientId}
                onChange={(e) => handleFilterChange('clientId', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700"
              >
                <option value="">Todos</option>
                {clients.map(client => (
                  <option key={client.id} value={client.id}>{client.name}</option>
                ))}
              </select>
            </div>

            {/* Date From */}
            <div>
              <label className="block text-sm font-medium mb-2">Data De</label>
              <input
                type="date"
                value={filters.dateFrom}
                onChange={(e) => handleFilterChange('dateFrom', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700"
              />
            </div>

            {/* Date To */}
            <div>
              <label className="block text-sm font-medium mb-2">Data Até</label>
              <input
                type="date"
                value={filters.dateTo}
                onChange={(e) => handleFilterChange('dateTo', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700"
              />
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-2 pt-4">
            <button
              type="button"
              onClick={() => handleSearch()}
              className="flex-1 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg flex items-center justify-center gap-2"
            >
              <Search className="w-4 h-4" />
              Aplicar Filtros
            </button>
            <button
              onClick={handleSave}
              disabled={activeFiltersCount === 0}
              className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 flex items-center gap-2"
              title="Salvar pesquisa"
            >
              <BookmarkPlus className="w-4 h-4" />
            </button>
            <button
              onClick={handleClear}
              className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 flex items-center gap-2"
            >
              <X className="w-4 h-4" />
              Limpar
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdvancedSearch;
