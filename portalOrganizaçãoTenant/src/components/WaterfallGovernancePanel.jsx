import { useState } from 'react';
import { Flag, GitBranch, Lock, Save, AlertTriangle, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { updateMethodologyConfig } from '../services/projectService';

const WaterfallGovernancePanel = ({ projectId, governance, onRefresh }) => {
  const [objectives, setObjectives] = useState(governance?.objectives || '');
  const [scope, setScope] = useState(governance?.scope || '');
  const [saving, setSaving] = useState(false);

  const milestones = governance?.milestones || [];
  const criticalTasks = governance?.criticalPath?.criticalTasks || [];
  const durationDays = governance?.criticalPath?.projectDurationDays || 0;
  const variance = governance?.baselineVarianceDays;

  const handleSaveCharter = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await updateMethodologyConfig(projectId, { objectives, scope });
      toast.success('Objetivos e escopo do Termo de Abertura guardados!');
      onRefresh();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao guardar Termo de Abertura');
    } finally {
      setSaving(false);
    }
  };

  const handleFreezeBaseline = async () => {
    try {
      setSaving(true);
      await updateMethodologyConfig(projectId, { freezeBaseline: true });
      toast.success('Linha de Base (Baseline) congelada com sucesso!');
      onRefresh();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao congelar Baseline');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Baseline & Critical Path Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-gray-800 rounded-xl p-5 border border-gray-200 dark:border-gray-700">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">Linha de Base (Baseline)</span>
            <button
              type="button"
              disabled={saving}
              onClick={handleFreezeBaseline}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:text-primary-700 dark:text-primary-400"
            >
              <Lock className="w-3.5 h-3.5" />
              Congelar Baseline
            </button>
          </div>
          {governance?.baselineEndDate ? (
            <>
              <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                {governance.baselineStartDate || '—'} → {governance.baselineEndDate}
              </p>
              <p className={`text-xs mt-1 font-medium ${variance > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                {variance === null || variance === 0
                  ? 'No prazo da Baseline (0 dias)'
                  : variance > 0
                    ? `Desvio de +${variance} dia(s) face à Baseline`
                    : `${Math.abs(variance)} dia(s) adiantado face à Baseline`}
              </p>
            </>
          ) : (
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Nenhuma baseline congelada. Clique em &quot;Congelar Baseline&quot; após aprovar o cronograma inicial.
            </p>
          )}
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl p-5 border border-gray-200 dark:border-gray-700">
          <span className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">Caminho Crítico (CPM)</span>
          <p className="text-2xl font-bold text-red-600 dark:text-red-400 mt-1">
            {criticalTasks.length} <span className="text-sm font-normal text-gray-500">tarefa(s)</span>
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            Duração crítica estimada: <strong>{durationDays} dia(s)</strong>
          </p>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl p-5 border border-gray-200 dark:border-gray-700">
          <span className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">Marcos (Milestones)</span>
          <p className="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">{milestones.length}</p>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            {milestones.filter((m) => m.status === 'done').length} concluído(s)
          </p>
        </div>
      </div>

      {/* Critical Path Tasks & Milestones */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
          <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-red-600" />
            <h3 className="font-semibold text-sm">Tarefas no Caminho Crítico (Folga = 0d)</h3>
          </div>
          <div className="divide-y divide-gray-100 dark:divide-gray-700/60">
            {criticalTasks.length === 0 ? (
              <div className="p-5 text-xs text-gray-500 dark:text-gray-400 text-center">
                Adicione tarefas e dependências para calcular o Caminho Crítico (CPM).
              </div>
            ) : (
              criticalTasks.map((t) => (
                <div key={t.id} className="px-4 py-3 flex items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900 dark:text-gray-100 truncate flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-red-500 flex-shrink-0" />
                      {t.title}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {t.phaseName || 'Sem fase'} · {t.startDate || '?'} → {t.dueDate || '?'}
                    </p>
                  </div>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300">
                    Folga 0d
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
          <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex items-center gap-2">
            <Flag className="w-4 h-4 text-indigo-600" />
            <h3 className="font-semibold text-sm">Marcos de Entrega (Milestones)</h3>
          </div>
          <div className="divide-y divide-gray-100 dark:divide-gray-700/60">
            {milestones.length === 0 ? (
              <div className="p-5 text-xs text-gray-500 dark:text-gray-400 text-center">
                Nenhum marco definido ainda. Marque entregas-chave como &quot;Marco (Milestone)&quot; para destacá-las no Gantt.
              </div>
            ) : (
              milestones.map((m) => (
                <div key={m.id} className="px-4 py-3 flex items-center justify-between gap-2 text-sm">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className={`w-4 h-4 flex-shrink-0 ${m.status === 'done' ? 'text-emerald-500' : 'text-gray-400'}`} />
                    <span className="truncate font-medium">{m.title}</span>
                  </div>
                  <span className="text-xs text-gray-500 dark:text-gray-400">{m.dueDate || 'Sem data'}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Termo de Abertura (Objetivos & Escopo) */}
      <form onSubmit={handleSaveCharter} className="bg-white dark:bg-gray-800 rounded-xl p-5 border border-gray-200 dark:border-gray-700 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-sm">Termo de Abertura (Objetivos & Escopo)</h3>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-xs font-medium disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            Guardar TAP
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Objetivos do Projeto</label>
            <textarea
              rows={3}
              value={objectives}
              onChange={(e) => setObjectives(e.target.value)}
              placeholder="Principais objetivos de negócio e critérios de sucesso..."
              className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Escopo & Exclusões</label>
            <textarea
              rows={3}
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              placeholder="O que está incluído e o que está fora do escopo deste projeto..."
              className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700"
            />
          </div>
        </div>
      </form>
    </div>
  );
};

export default WaterfallGovernancePanel;
