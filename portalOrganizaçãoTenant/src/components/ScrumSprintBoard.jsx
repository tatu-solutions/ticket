import { useState } from 'react';
import {
  Play,
  CheckCircle2,
  Plus,
  TrendingDown,
  Zap,
  ArrowRightLeft,
  ListChecks,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  createSprint,
  startSprint,
  completeSprint,
  updateTaskMethodology,
  TASK_TYPES,
} from '../services/projectService';

const FIBONACCI_POINTS = [1, 2, 3, 5, 8, 13, 21];

const BurndownChart = ({ series = [] }) => {
  if (!series || series.length < 2) {
    return (
      <div className="text-center py-6 text-xs text-gray-500 dark:text-gray-400">
        Inicie uma sprint com tarefas para visualizar a curva de Burndown.
      </div>
    );
  }

  const width = 460;
  const height = 160;
  const pad = 24;
  const maxVal = Math.max(1, ...series.map((p) => Math.max(p.ideal || 0, p.actual ?? 0)));
  const x = (idx) => pad + (idx / Math.max(1, series.length - 1)) * (width - pad * 2);
  const y = (val) => height - pad - (val / maxVal) * (height - pad * 2);

  const idealPath = series.map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(i)} ${y(p.ideal)}`).join(' ');
  const actualPoints = series
    .map((p, i) => (p.actual !== null && p.actual !== undefined ? { i, v: p.actual } : null))
    .filter(Boolean);
  const actualPath = actualPoints
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${x(pt.i)} ${y(pt.v)}`)
    .join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-44">
      <line x1={pad} y1={height - pad} x2={width - pad} y2={height - pad} stroke="currentColor" className="text-gray-300 dark:text-gray-700" />
      <line x1={pad} y1={pad} x2={pad} y2={height - pad} stroke="currentColor" className="text-gray-300 dark:text-gray-700" />
      <path d={idealPath} fill="none" stroke="#94a3b8" strokeWidth="2" strokeDasharray="5 4" />
      {actualPath && <path d={actualPath} fill="none" stroke="#2563eb" strokeWidth="2.5" />}
      {actualPoints.map((pt) => (
        <circle key={pt.i} cx={x(pt.i)} cy={y(pt.v)} r="3" fill="#2563eb" />
      ))}
      <text x={pad} y={14} fontSize="10" fill="currentColor" className="text-gray-500">
        {maxVal} pts
      </text>
      <text x={width - pad - 85} y={14} fontSize="10" fill="#2563eb">
        — Real   -- Ideal
      </text>
    </svg>
  );
};

const ScrumSprintBoard = ({ projectId, scrum, onRefresh }) => {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [completingSprint, setCompletingSprint] = useState(null);
  const [retroNotes, setRetroNotes] = useState('');
  const [carryOverSprintId, setCarryOverSprintId] = useState('');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', goal: '', startDate: '', endDate: '', capacityPoints: '' });

  const sprints = scrum?.sprints || [];
  const backlogTasks = scrum?.backlogTasks || [];
  const burndown = scrum?.burndown || [];
  const velocityHistory = scrum?.velocityHistory || [];
  const averageVelocity = scrum?.averageVelocity || 0;
  const activeSprint = sprints.find((s) => s.status === 'active') || null;
  const plannedSprints = sprints.filter((s) => s.status === 'planned');

  const handleCreateSprint = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await createSprint(projectId, form);
      toast.success('Sprint criada!');
      setShowCreateModal(false);
      setForm({ name: '', goal: '', startDate: '', endDate: '', capacityPoints: '' });
      onRefresh();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao criar sprint');
    } finally {
      setSaving(false);
    }
  };

  const handleStartSprint = async (sprintId) => {
    try {
      await startSprint(projectId, sprintId);
      toast.success('Sprint iniciada!');
      onRefresh();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao iniciar sprint');
    }
  };

  const handleCompleteSprint = async (e) => {
    e.preventDefault();
    if (!completingSprint) return;
    try {
      setSaving(true);
      const res = await completeSprint(projectId, completingSprint.id, {
        carryOverToSprintId: carryOverSprintId || null,
        retrospectiveNotes: retroNotes,
      });
      toast.success(res.message || 'Sprint concluída!');
      setCompletingSprint(null);
      setRetroNotes('');
      setCarryOverSprintId('');
      onRefresh();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao concluir sprint');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateTaskField = async (taskId, payload) => {
    try {
      await updateTaskMethodology(projectId, taskId, payload);
      toast.success('Item atualizado');
      onRefresh();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao atualizar item');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & KPIs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
            Sprints, Backlog & Velocity
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Velocity média: <strong>{averageVelocity} pts/sprint</strong> · {sprints.length} sprint(s) · {backlogTasks.length} item(ns) no Backlog
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          Nova Sprint
        </button>
      </div>

      {/* Burndown + Velocity Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-gray-800 rounded-xl p-5 border border-gray-200 dark:border-gray-700">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold flex items-center gap-2 text-gray-900 dark:text-gray-100">
              <TrendingDown className="w-4 h-4 text-blue-600" />
              Burndown {activeSprint ? `— ${activeSprint.name}` : ''}
            </h3>
            {activeSprint && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300">
                {activeSprint.completedPoints}/{activeSprint.totalPoints} pts
              </span>
            )}
          </div>
          <BurndownChart series={burndown} />
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl p-5 border border-gray-200 dark:border-gray-700">
          <h3 className="text-sm font-semibold flex items-center gap-2 text-gray-900 dark:text-gray-100 mb-3">
            <Zap className="w-4 h-4 text-amber-500" />
            Velocity por Sprint (Planeado vs Concluído)
          </h3>
          {velocityHistory.length === 0 ? (
            <div className="text-center py-6 text-xs text-gray-500 dark:text-gray-400">
              Crie sprints para acompanhar a evolução de Velocity da equipa.
            </div>
          ) : (
            <div className="space-y-3">
              {velocityHistory.slice(-6).map((v) => {
                const maxPts = Math.max(1, ...velocityHistory.map((x) => Math.max(x.committedPoints, x.completedPoints)));
                return (
                  <div key={v.sprintId} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-gray-700 dark:text-gray-300">{v.name}</span>
                      <span className="text-gray-500 dark:text-gray-400">
                        {v.completedPoints} / {v.committedPoints} pts
                      </span>
                    </div>
                    <div className="w-full bg-gray-100 dark:bg-gray-700 h-2.5 rounded-full overflow-hidden flex">
                      <div
                        className="bg-primary-600 h-full"
                        style={{ width: `${Math.round((v.completedPoints / maxPts) * 100)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Sprints List */}
      <div className="space-y-4">
        {sprints.map((sprint) => (
          <div
            key={sprint.id}
            className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden"
          >
            <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex flex-wrap items-center justify-between gap-3 bg-gray-50/70 dark:bg-gray-900/30">
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-semibold text-gray-900 dark:text-gray-100">{sprint.name}</h4>
                  <span
                    className={`px-2 py-0.5 text-xs rounded-full font-medium ${
                      sprint.status === 'active'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                        : sprint.status === 'completed'
                          ? 'bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-300'
                          : 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                    }`}
                  >
                    {sprint.status === 'active' ? 'Ativa' : sprint.status === 'completed' ? 'Concluída' : 'Planeada'}
                  </span>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    {sprint.startDate || '?'} → {sprint.endDate || '?'}
                  </span>
                </div>
                {sprint.goal && (
                  <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">Meta: {sprint.goal}</p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-medium px-2.5 py-1 rounded-lg bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300">
                  {sprint.completedPoints}/{sprint.totalPoints} pts
                </span>
                {sprint.status === 'planned' && (
                  <button
                    type="button"
                    onClick={() => handleStartSprint(sprint.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Iniciar Sprint
                  </button>
                )}
                {sprint.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => setCompletingSprint(sprint)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Concluir Sprint
                  </button>
                )}
              </div>
            </div>

            <div className="divide-y divide-gray-100 dark:divide-gray-700/60">
              {(sprint.tasks || []).length === 0 ? (
                <div className="p-4 text-xs text-gray-500 dark:text-gray-400 text-center">
                  Nenhum item alocado nesta sprint. Mova itens do Product Backlog abaixo.
                </div>
              ) : (
                sprint.tasks.map((task) => (
                  <div key={task.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="text-[11px] uppercase px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
                        {task.taskType || 'task'}
                      </span>
                      <span className={`truncate ${task.status === 'done' ? 'line-through text-gray-400' : 'text-gray-900 dark:text-gray-100'}`}>
                        {task.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={task.storyPoints ?? ''}
                        onChange={(e) => handleUpdateTaskField(task.id, { storyPoints: e.target.value })}
                        title="Story Points"
                        className="text-xs px-2 py-1 rounded border border-gray-300 dark:border-gray-600 dark:bg-gray-700"
                      >
                        <option value="">Pts</option>
                        {FIBONACCI_POINTS.map((pt) => (
                          <option key={pt} value={pt}>{pt} pts</option>
                        ))}
                      </select>
                      {sprint.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateTaskField(task.id, { sprintId: null })}
                          className="text-xs text-gray-500 hover:text-red-600 px-2 py-1 rounded border border-gray-200 dark:border-gray-700"
                          title="Devolver ao Backlog"
                        >
                          → Backlog
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Product Backlog */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
        <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
          <h3 className="font-semibold flex items-center gap-2 text-gray-900 dark:text-gray-100">
            <ListChecks className="w-4 h-4 text-primary-600" />
            Product Backlog ({backlogTasks.length})
          </h3>
        </div>
        <div className="divide-y divide-gray-100 dark:divide-gray-700/60">
          {backlogTasks.length === 0 ? (
            <div className="p-6 text-center text-sm text-gray-500 dark:text-gray-400">
              Backlog vazio — todas as tarefas estão alocadas em sprints ou concluídas.
            </div>
          ) : (
            backlogTasks.map((task) => (
              <div key={task.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <select
                    value={task.taskType || 'task'}
                    onChange={(e) => handleUpdateTaskField(task.id, { taskType: e.target.value })}
                    className="text-xs px-1.5 py-0.5 rounded border border-gray-300 dark:border-gray-600 dark:bg-gray-700"
                  >
                    {TASK_TYPES.map((tt) => (
                      <option key={tt.value} value={tt.value}>{tt.label}</option>
                    ))}
                  </select>
                  <span className="truncate font-medium text-gray-800 dark:text-gray-100">{task.title}</span>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={task.storyPoints ?? ''}
                    onChange={(e) => handleUpdateTaskField(task.id, { storyPoints: e.target.value })}
                    className="text-xs px-2 py-1 rounded border border-gray-300 dark:border-gray-600 dark:bg-gray-700"
                  >
                    <option value="">Pts</option>
                    {FIBONACCI_POINTS.map((pt) => (
                      <option key={pt} value={pt}>{pt} pts</option>
                    ))}
                  </select>
                  {sprints.filter((s) => s.status !== 'completed').length > 0 && (
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) handleUpdateTaskField(task.id, { sprintId: e.target.value });
                      }}
                      className="text-xs px-2 py-1 rounded border border-primary-300 dark:border-primary-700 bg-primary-50 dark:bg-primary-900/20 text-primary-700 dark:text-primary-300"
                    >
                      <option value="">Alocar na Sprint...</option>
                      {sprints
                        .filter((s) => s.status !== 'completed')
                        .map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                    </select>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Modal Nova Sprint */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setShowCreateModal(false)}>
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 max-w-md w-full shadow-xl border border-gray-200 dark:border-gray-700" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Nova Sprint</h3>
              <button type="button" onClick={() => setShowCreateModal(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleCreateSprint} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Nome *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder={`Sprint ${sprints.length + 1}`}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Objetivo da Sprint (Sprint Goal)</label>
                <textarea
                  rows={2}
                  value={form.goal}
                  onChange={(e) => setForm((p) => ({ ...p, goal: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1">Início</label>
                  <input
                    type="date"
                    value={form.startDate}
                    onChange={(e) => setForm((p) => ({ ...p, startDate: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Fim</label>
                  <input
                    type="date"
                    value={form.endDate}
                    onChange={(e) => setForm((p) => ({ ...p, endDate: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Capacidade (Story Points)</label>
                <input
                  type="number"
                  min={0}
                  value={form.capacityPoints}
                  onChange={(e) => setForm((p) => ({ ...p, capacityPoints: e.target.value }))}
                  placeholder="Ex: 40"
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowCreateModal(false)} className="px-4 py-2 text-sm border rounded-lg">Cancelar</button>
                <button type="submit" disabled={saving} className="px-4 py-2 text-sm bg-primary-600 text-white rounded-lg font-medium">
                  {saving ? 'A criar...' : 'Criar Sprint'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Concluir Sprint */}
      {completingSprint && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setCompletingSprint(null)}>
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 max-w-md w-full shadow-xl border border-gray-200 dark:border-gray-700" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold mb-3 flex items-center gap-2">
              <ArrowRightLeft className="w-5 h-5 text-indigo-600" />
              Concluir {completingSprint.name}
            </h3>
            <form onSubmit={handleCompleteSprint} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Mover itens inacabados para:</label>
                <select
                  value={carryOverSprintId}
                  onChange={(e) => setCarryOverSprintId(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700"
                >
                  <option value="">Devolver ao Product Backlog</option>
                  {plannedSprints.map((ps) => (
                    <option key={ps.id} value={ps.id}>{ps.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Notas de Retrospectiva</label>
                <textarea
                  rows={3}
                  value={retroNotes}
                  onChange={(e) => setRetroNotes(e.target.value)}
                  placeholder="O que funcionou bem? O que melhorar na próxima sprint?"
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setCompletingSprint(null)} className="px-4 py-2 text-sm border rounded-lg">Cancelar</button>
                <button type="submit" disabled={saving} className="px-4 py-2 text-sm bg-indigo-600 text-white rounded-lg font-medium">
                  {saving ? 'A concluir...' : 'Concluir Sprint'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ScrumSprintBoard;
