import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Building2,
  Save,
  Copy,
  Check,
  ExternalLink,
  Loader2,
  Search,
  Mail,
  Info,
} from 'lucide-react';
import api from '../../services/api';

const EmailUnitsTab = () => {
  const [loading, setLoading] = useState(true);
  const [units, setUnits] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [savingKey, setSavingKey] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [filterType, setFilterType] = useState('all');
  const [search, setSearch] = useState('');

  const loadUnits = useCallback(async () => {
    try {
      setLoading(true);
      const { data } = await api.get('/settings/email/units');
      const list = data.units || [];
      setUnits(list);
      const nextDrafts = {};
      list.forEach((u) => {
        nextDrafts[`${u.type}:${u.id}`] = u.email || '';
      });
      setDrafts(nextDrafts);
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Erro ao carregar unidades organizacionais');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUnits();
  }, [loadUnits]);

  const handleSaveUnit = async (unit) => {
    const key = `${unit.type}:${unit.id}`;
    const email = (drafts[key] || '').trim();

    try {
      setSavingKey(key);
      const { data } = await api.patch(`/settings/email/units/${unit.type}/${unit.id}`, {
        email: email || null,
      });
      setUnits((prev) =>
        prev.map((item) =>
          item.type === unit.type && item.id === unit.id
            ? { ...item, email: data.unit?.email || '' }
            : item
        )
      );
      toast.success(`Email da unidade "${unit.name}" atualizado!`);
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Erro ao atualizar email da unidade');
    } finally {
      setSavingKey(null);
    }
  };

  const handleCopy = (email, key) => {
    if (!email) return;
    navigator.clipboard?.writeText(email);
    setCopiedId(key);
    toast.success('Endereço copiado!');
    setTimeout(() => setCopiedId(null), 1500);
  };

  const filtered = units.filter((u) => {
    if (filterType !== 'all' && u.type !== filterType) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        u.name.toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.parentName || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const configuredCount = units.filter((u) => Boolean(u.email)).length;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-7 h-7 animate-spin text-primary-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl p-4 flex items-start gap-3">
        <Info className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
        <div className="text-sm text-blue-900 dark:text-blue-200 space-y-1">
          <p className="font-medium">
            Roteamento Automático por Estrutura Organizacional ({configuredCount} de {units.length} unidades com email)
          </p>
          <p className="text-xs text-blue-800 dark:text-blue-300">
            Configure endereços específicos (ex.: <code>operacoes@suaempresa.ao</code>, <code>comercial@suaempresa.ao</code>).
            Quando um email chega para esse endereço, o T-Desk cria o ticket automaticamente na unidade correspondente seguindo a prioridade:
            <strong> Secção (1.º) → Departamento (2.º) → Direção (3.º)</strong>, e usa o mesmo email no <code>Reply-To</code>.
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl p-5 border border-gray-200 dark:border-gray-700 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: `Todas (${units.length})` },
              { id: 'section', label: 'Secções (Prioridade 1)' },
              { id: 'department', label: 'Departamentos (Prioridade 2)' },
              { id: 'direction', label: 'Direções (Prioridade 3)' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterType(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  filterType === tab.id
                    ? 'bg-primary-600 text-white'
                    : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Pesquisar unidade ou email..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="text-center py-10 space-y-3">
            <Building2 className="w-10 h-10 text-gray-400 mx-auto" />
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Nenhuma unidade organizacional encontrada.
            </p>
            <div className="flex justify-center gap-2 text-xs">
              <Link to="/directions" className="inline-flex items-center gap-1 text-primary-600 hover:underline">
                Criar Direções <ExternalLink className="w-3 h-3" />
              </Link>
              <span>•</span>
              <Link to="/departments" className="inline-flex items-center gap-1 text-primary-600 hover:underline">
                Criar Departamentos <ExternalLink className="w-3 h-3" />
              </Link>
              <span>•</span>
              <Link to="/sections" className="inline-flex items-center gap-1 text-primary-600 hover:underline">
                Criar Secções <ExternalLink className="w-3 h-3" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-gray-200 dark:divide-gray-700">
            {filtered.map((unit) => {
              const key = `${unit.type}:${unit.id}`;
              const draft = drafts[key] ?? '';
              const isDirty = draft.trim() !== (unit.email || '');
              const isSaving = savingKey === key;

              return (
                <div
                  key={key}
                  className="py-3.5 flex flex-col md:flex-row md:items-center md:justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 text-xs font-semibold rounded bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300">
                        {unit.typeLabel}
                      </span>
                      <span className="font-medium text-gray-900 dark:text-gray-100 text-sm">
                        {unit.name}
                      </span>
                      {unit.parentName && (
                        <span className="text-xs text-gray-500 dark:text-gray-400">
                          • {unit.parentName}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 w-full md:w-auto">
                    <div className="relative flex-1 md:w-72">
                      <Mail className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        value={draft}
                        onChange={(e) => setDrafts((prev) => ({ ...prev, [key]: e.target.value }))}
                        placeholder="ex: operacoes@empresa.ao"
                        className="w-full pl-9 pr-3 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                      />
                    </div>

                    {unit.email && (
                      <button
                        type="button"
                        onClick={() => handleCopy(unit.email, key)}
                        title="Copiar endereço"
                        className="p-2 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                      >
                        {copiedId === key ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={!isDirty || isSaving}
                      onClick={() => handleSaveUnit(unit)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-primary-600 hover:bg-primary-700 text-white disabled:opacity-40 transition-colors"
                    >
                      {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      Guardar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default EmailUnitsTab;
