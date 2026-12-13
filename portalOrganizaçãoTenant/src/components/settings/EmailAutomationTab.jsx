import { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import {
  Star,
  Sparkles,
  Plus,
  Trash2,
  Save,
  Clock,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import api from '../../services/api';

const EMPTY_RULE = {
  name: '',
  isActive: true,
  matchMode: 'any',
  subjectContains: '',
  bodyContains: '',
  senderDomain: '',
  priority: '',
  unitKey: '',
  tags: '',
};

const EmailAutomationTab = ({ emailConfig, onSaveEmailPolicies }) => {
  const [loading, setLoading] = useState(true);
  const [savingRules, setSavingRules] = useState(false);
  const [savingPolicies, setSavingPolicies] = useState(false);
  const [csatStats, setCsatStats] = useState(null);
  const [rules, setRules] = useState([]);
  const [units, setUnits] = useState([]);
  const [newRule, setNewRule] = useState(EMPTY_RULE);
  const [policies, setPolicies] = useState({
    csatEnabled: emailConfig?.csatEnabled !== false,
    autoCloseEnabled: emailConfig?.autoCloseEnabled !== false,
    inactivityReminderDays: emailConfig?.inactivityReminderDays || 3,
    autoCloseDays: emailConfig?.autoCloseDays || 7,
  });

  useEffect(() => {
    setPolicies({
      csatEnabled: emailConfig?.csatEnabled !== false,
      autoCloseEnabled: emailConfig?.autoCloseEnabled !== false,
      inactivityReminderDays: emailConfig?.inactivityReminderDays || 3,
      autoCloseDays: emailConfig?.autoCloseDays || 7,
    });
  }, [emailConfig]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [csatRes, rulesRes, unitsRes] = await Promise.all([
        api.get('/settings/email/csat-stats'),
        api.get('/settings/email/triage-rules'),
        api.get('/settings/email/units'),
      ]);
      setCsatStats(csatRes.data?.stats || null);
      setRules(rulesRes.data?.rules || []);
      setUnits(unitsRes.data?.units || []);
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Erro ao carregar dados de automação');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSavePolicies = async () => {
    try {
      setSavingPolicies(true);
      await onSaveEmailPolicies(policies);
    } finally {
      setSavingPolicies(false);
    }
  };

  const persistRules = async (nextRules) => {
    try {
      setSavingRules(true);
      const { data } = await api.put('/settings/email/triage-rules', { rules: nextRules });
      setRules(data.rules || nextRules);
      toast.success('Regras de triagem guardadas com sucesso!');
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Erro ao guardar regras de triagem');
    } finally {
      setSavingRules(false);
    }
  };

  const handleAddRule = async (e) => {
    e.preventDefault();
    if (!newRule.name.trim()) {
      toast.error('Indique um nome para a regra');
      return;
    }
    if (!newRule.subjectContains.trim() && !newRule.bodyContains.trim() && !newRule.senderDomain.trim()) {
      toast.error('Defina pelo menos uma condição (assunto, corpo ou domínio)');
      return;
    }

    const actions = {
      priority: newRule.priority || null,
      tags: newRule.tags,
      directionId: null,
      departmentId: null,
      sectionId: null,
    };

    if (newRule.unitKey) {
      const [type, id] = newRule.unitKey.split(':');
      if (type === 'direction') actions.directionId = id;
      if (type === 'department') actions.departmentId = id;
      if (type === 'section') actions.sectionId = id;
    }

    const created = {
      id: `rule-${Date.now()}`,
      name: newRule.name.trim(),
      isActive: true,
      matchMode: newRule.matchMode,
      conditions: {
        subjectContains: newRule.subjectContains,
        bodyContains: newRule.bodyContains,
        senderDomain: newRule.senderDomain,
      },
      actions,
    };

    await persistRules([...rules, created]);
    setNewRule(EMPTY_RULE);
  };

  const handleToggleRule = async (id) => {
    const next = rules.map((r) => (r.id === id ? { ...r, isActive: !r.isActive } : r));
    await persistRules(next);
  };

  const handleDeleteRule = async (id) => {
    const next = rules.filter((r) => r.id !== id);
    await persistRules(next);
  };

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="w-7 h-7 animate-spin text-primary-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Bloco 1: Métricas CSAT */}
      <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 shadow-sm space-y-4">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
          <Star className="w-5 h-5 text-amber-500" />
          Satisfação do Cliente (CSAT — Avaliação 1 Clique por Email)
        </h3>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-4 rounded-lg bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700">
            <p className="text-xs text-gray-500 dark:text-gray-400">Nota Média</p>
            <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
              {csatStats?.averageRating || 0} <span className="text-sm text-amber-500">/ 5 ★</span>
            </p>
          </div>
          <div className="p-4 rounded-lg bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700">
            <p className="text-xs text-gray-500 dark:text-gray-400">Índice Positivo (4–5★)</p>
            <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
              {csatStats?.satisfactionScore || 0}%
            </p>
          </div>
          <div className="p-4 rounded-lg bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700">
            <p className="text-xs text-gray-500 dark:text-gray-400">Avaliações Recebidas</p>
            <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
              {csatStats?.totalRated || 0}
            </p>
          </div>
          <div className="p-4 rounded-lg bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700">
            <p className="text-xs text-gray-500 dark:text-gray-400">Taxa de Resposta</p>
            <p className="text-2xl font-bold text-primary-600 dark:text-primary-400 mt-1">
              {csatStats?.responseRate || 0}%
            </p>
          </div>
        </div>

        {csatStats?.recentFeedback?.length > 0 && (
          <div className="pt-2 space-y-2">
            <p className="text-xs font-semibold text-gray-600 dark:text-gray-400">Últimas avaliações</p>
            <div className="divide-y divide-gray-200 dark:divide-gray-700">
              {csatStats.recentFeedback.slice(0, 5).map((fb) => (
                <div key={fb.ticketId} className="py-2 flex items-start justify-between gap-4 text-xs">
                  <div>
                    <span className="font-mono text-primary-600 dark:text-primary-400 mr-2">#{fb.ticketNumber}</span>
                    <span className="font-medium text-gray-900 dark:text-gray-100">{fb.subject}</span>
                    {fb.comment && <p className="text-gray-600 dark:text-gray-300 mt-0.5 italic">"{fb.comment}"</p>}
                  </div>
                  <span className="text-amber-500 font-bold shrink-0">{'★'.repeat(fb.rating)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bloco 2: Políticas de CSAT e Auto-Fecho */}
      <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
            <Clock className="w-5 h-5 text-primary-600" />
            Políticas de CSAT e Fecho Automático por Inatividade
          </h3>
          <button
            type="button"
            disabled={savingPolicies}
            onClick={handleSavePolicies}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-primary-600 hover:bg-primary-700 text-white disabled:opacity-50"
          >
            {savingPolicies ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Guardar Políticas
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="flex items-start gap-2.5 p-3.5 rounded-lg border border-gray-200 dark:border-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={policies.csatEnabled}
              onChange={(e) => setPolicies((p) => ({ ...p, csatEnabled: e.target.checked }))}
              className="mt-1 w-4 h-4 text-primary-600 rounded"
            />
            <div>
              <span className="text-sm font-medium text-gray-900 dark:text-gray-100">
                Enviar inquérito CSAT ao resolver ticket
              </span>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Dispara email com 5 botões de avaliação em 1 clique assim que o ticket passa a Resolvido.
              </p>
            </div>
          </label>

          <label className="flex items-start gap-2.5 p-3.5 rounded-lg border border-gray-200 dark:border-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={policies.autoCloseEnabled}
              onChange={(e) => setPolicies((p) => ({ ...p, autoCloseEnabled: e.target.checked }))}
              className="mt-1 w-4 h-4 text-primary-600 rounded"
            />
            <div>
              <span className="text-sm font-medium text-gray-900 dark:text-gray-100">
                Encerrar tickets inativos em Aguardando Cliente
              </span>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Envia um lembrete automático e fecha o ticket caso o solicitante não responda.
              </p>
            </div>
          </label>
        </div>

        {policies.autoCloseEnabled && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                Enviar lembrete após (dias sem resposta)
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={policies.inactivityReminderDays}
                onChange={(e) => setPolicies((p) => ({ ...p, inactivityReminderDays: Number(e.target.value) || 3 }))}
                className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                Fechar ticket automaticamente após (dias)
              </label>
              <input
                type="number"
                min={2}
                max={60}
                value={policies.autoCloseDays}
                onChange={(e) => setPolicies((p) => ({ ...p, autoCloseDays: Number(e.target.value) || 7 }))}
                className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
              />
            </div>
          </div>
        )}
      </div>

      {/* Bloco 3: Regras Automáticas de Triagem */}
      <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 shadow-sm space-y-5">
        <div>
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-primary-600" />
            Regras Automáticas de Triagem de Emails
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Classifique automaticamente prioridade, tags e unidade organizacional quando um email corresponder a palavras-chave ou domínio do remetente.
          </p>
        </div>

        <form onSubmit={handleAddRule} className="p-4 rounded-lg bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              value={newRule.name}
              onChange={(e) => setNewRule((r) => ({ ...r, name: e.target.value }))}
              placeholder="Nome da regra (ex: Faturação Urgente)"
              className="px-3 py-2 text-xs border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            />
            <input
              type="text"
              value={newRule.subjectContains}
              onChange={(e) => setNewRule((r) => ({ ...r, subjectContains: e.target.value }))}
              placeholder="Assunto contém (sep. por vírgula: fatura, pagamento)"
              className="px-3 py-2 text-xs border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            />
            <input
              type="text"
              value={newRule.senderDomain}
              onChange={(e) => setNewRule((r) => ({ ...r, senderDomain: e.target.value }))}
              placeholder="Domínio remetente (ex: bancox.ao)"
              className="px-3 py-2 text-xs border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <select
              value={newRule.priority}
              onChange={(e) => setNewRule((r) => ({ ...r, priority: e.target.value }))}
              className="px-3 py-2 text-xs border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="">Prioridade (manter padrão)</option>
              <option value="baixa">Baixa</option>
              <option value="media">Média</option>
              <option value="alta">Alta</option>
              <option value="urgente">Urgente</option>
            </select>

            <select
              value={newRule.unitKey}
              onChange={(e) => setNewRule((r) => ({ ...r, unitKey: e.target.value }))}
              className="px-3 py-2 text-xs border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="">Unidade destino (opcional)</option>
              {units.map((u) => (
                <option key={`${u.type}:${u.id}`} value={`${u.type}:${u.id}`}>
                  [{u.typeLabel}] {u.name}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={newRule.tags}
              onChange={(e) => setNewRule((r) => ({ ...r, tags: e.target.value }))}
              placeholder="Tags (ex: financeiro, vip)"
              className="px-3 py-2 text-xs border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            />

            <button
              type="submit"
              disabled={savingRules}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-primary-600 hover:bg-primary-700 text-white disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              Adicionar Regra
            </button>
          </div>
        </form>

        {rules.length === 0 ? (
          <p className="text-center text-sm text-gray-500 dark:text-gray-400 py-4">
            Nenhuma regra de triagem configurada ainda.
          </p>
        ) : (
          <div className="divide-y divide-gray-200 dark:divide-gray-700">
            {rules.map((rule) => (
              <div key={rule.id} className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-gray-900 dark:text-white">{rule.name}</span>
                    {rule.actions?.priority && (
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300 font-medium">
                        Prioridade: {rule.actions.priority}
                      </span>
                    )}
                    {rule.actions?.tags?.length > 0 && (
                      <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300">
                        Tags: {rule.actions.tags.join(', ')}
                      </span>
                    )}
                  </div>
                  <p className="text-gray-500 dark:text-gray-400">
                    {rule.conditions?.subjectContains?.length > 0 && `Assunto: [${rule.conditions.subjectContains.join(', ')}] `}
                    {rule.conditions?.senderDomain?.length > 0 && `Domínio: [${rule.conditions.senderDomain.join(', ')}]`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleRule(rule.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-medium ${
                      rule.isActive
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                        : 'bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-400'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {rule.isActive ? 'Ativa' : 'Pausada'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteRule(rule.id)}
                    className="p-1.5 rounded text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                    title="Remover regra"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default EmailAutomationTab;
