import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { pt } from 'date-fns/locale';
import toast from 'react-hot-toast';
import {
  FolderKanban,
  CheckSquare,
  ExternalLink,
  Link2,
  PlusCircle,
  Unlink,
  X,
} from 'lucide-react';
import {
  getProjects,
  getPhases,
  getTasks,
  linkTicket,
  unlinkTicket,
  convertTicketToTask,
} from '../services/projectService';

const TicketProjectLinker = ({ ticket, onUpdated }) => {
  const [modalMode, setModalMode] = useState(null); // 'link' | 'convert' | null
  const [projects, setProjects] = useState([]);
  const [phases, setPhases] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [selectedPhaseId, setSelectedPhaseId] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const projectInfo = ticket?.projectInfo || null;

  const openModal = async (mode) => {
    setModalMode(mode);
    setSelectedProjectId('');
    setSelectedPhaseId('');
    setSelectedTaskId('');
    setPhases([]);
    setTasks([]);
    setTaskTitle(`[#${ticket.ticketNumber}] ${ticket.subject}`);
    setLoadingProjects(true);
    try {
      const res = await getProjects({ limit: 100 });
      const list = res.projects || res.data || [];
      // Filtrar projetos compatíveis (internos ou do mesmo cliente empresarial)
      const compatible = list.filter(
        (p) => !p.clientId || !ticket.clientId || p.clientId === ticket.clientId
      );
      setProjects(compatible);
    } catch {
      toast.error('Erro ao carregar projetos disponíveis');
    } finally {
      setLoadingProjects(false);
    }
  };

  useEffect(() => {
    if (!selectedProjectId || !modalMode) return;
    const loadChildren = async () => {
      try {
        if (modalMode === 'convert') {
          const res = await getPhases(selectedProjectId);
          const list = res.phases || res.data || [];
          setPhases(list);
          setSelectedPhaseId(list[0]?.id || '');
        } else {
          const res = await getTasks(selectedProjectId);
          setTasks(res.tasks || res.data || []);
          setSelectedTaskId('');
        }
      } catch {
        setPhases([]);
        setTasks([]);
      }
    };
    loadChildren();
  }, [selectedProjectId, modalMode]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedProjectId) {
      toast.error('Selecione um projeto');
      return;
    }
    try {
      setSubmitting(true);
      if (modalMode === 'convert') {
        await convertTicketToTask(selectedProjectId, ticket.id, {
          phaseId: selectedPhaseId || undefined,
          title: taskTitle.trim() || undefined,
        });
        toast.success('Ticket convertido em tarefa e associado ao projeto!');
      } else {
        await linkTicket(selectedProjectId, ticket.id, selectedTaskId || null);
        toast.success('Ticket associado ao projeto com sucesso!');
      }
      setModalMode(null);
      if (onUpdated) await onUpdated();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao associar ticket ao projeto');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnlink = async () => {
    if (!projectInfo?.project?.id) return;
    try {
      setSubmitting(true);
      await unlinkTicket(projectInfo.project.id, ticket.id);
      toast.success('Ticket desassociado do projeto');
      if (onUpdated) await onUpdated();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Erro ao desassociar ticket');
    } finally {
      setSubmitting(false);
    }
  };

  const methodologyLabel = (m) => {
    const map = {
      waterfall: 'Waterfall',
      agile: 'Agile',
      scrum: 'Scrum',
      kanban: 'Kanban',
      hybrid: 'Híbrido',
    };
    return map[m] || m;
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold flex items-center gap-2 text-gray-900 dark:text-gray-100">
          <FolderKanban className="w-5 h-5 text-primary-600" />
          Projeto Associado
        </h3>
        {projectInfo && (
          <button
            type="button"
            disabled={submitting}
            onClick={handleUnlink}
            title="Desassociar projeto"
            className="p-1.5 text-gray-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg transition-colors"
          >
            <Unlink className="w-4 h-4" />
          </button>
        )}
      </div>

      {projectInfo ? (
        <div className="space-y-3">
          <div className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg border border-gray-200 dark:border-gray-600">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                Projeto
              </span>
              <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300">
                {projectInfo.project.status}
              </span>
            </div>
            <Link
              to={`/projects/${projectInfo.project.id}`}
              className="group flex items-center gap-2 text-primary-600 hover:text-primary-700 dark:text-primary-400"
            >
              <span className="font-medium">{projectInfo.project.code}</span>
              <span className="text-gray-500">-</span>
              <span className="truncate">{projectInfo.project.name}</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-70 group-hover:opacity-100 flex-shrink-0" />
            </Link>
            <div className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Metodologia: {methodologyLabel(projectInfo.project.methodology)}
            </div>
          </div>

          {projectInfo.task && (
            <div className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg border border-gray-200 dark:border-gray-600">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase flex items-center gap-1">
                  <CheckSquare className="w-3.5 h-3.5" />
                  Tarefa
                </span>
                <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-gray-200 dark:bg-gray-600 text-gray-700 dark:text-gray-200">
                  {projectInfo.task.status}
                </span>
              </div>
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                {projectInfo.task.title}
              </p>
            </div>
          )}

          {projectInfo.linkedAt && (
            <div className="text-xs text-gray-500 dark:text-gray-400 text-center">
              Associado em {format(new Date(projectInfo.linkedAt), 'dd/MM/yyyy', { locale: pt })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Este ticket ainda não está vinculado a nenhum projeto.
          </p>
          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={() => openModal('link')}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 transition-colors"
            >
              <Link2 className="w-3.5 h-3.5" />
              Associar a Projeto Existente
            </button>
            <button
              type="button"
              onClick={() => openModal('convert')}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg bg-primary-600 hover:bg-primary-700 text-white transition-colors"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              Converter em Tarefa de Projeto
            </button>
          </div>
        </div>
      )}

      {modalMode && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => setModalMode(null)}
        >
          <div
            className="bg-white dark:bg-gray-800 rounded-xl p-6 max-w-md w-full shadow-xl border border-gray-200 dark:border-gray-700"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                {modalMode === 'convert'
                  ? 'Converter Ticket em Tarefa de Projeto'
                  : 'Associar Ticket a Projeto'}
              </h4>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Projeto *
                </label>
                <select
                  required
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  disabled={loadingProjects}
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white"
                >
                  <option value="">
                    {loadingProjects ? 'A carregar projetos...' : 'Selecione um projeto'}
                  </option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </select>
              </div>

              {modalMode === 'convert' ? (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      Fase de Destino
                    </label>
                    <select
                      value={selectedPhaseId}
                      onChange={(e) => setSelectedPhaseId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white"
                    >
                      {phases.length === 0 ? (
                        <option value="">Criar fase padrão &quot;Execução&quot;</option>
                      ) : (
                        phases.map((ph) => (
                          <option key={ph.id} value={ph.id}>
                            {ph.name}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      Título da Tarefa
                    </label>
                    <input
                      type="text"
                      value={taskTitle}
                      onChange={(e) => setTaskTitle(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white"
                    />
                  </div>
                </>
              ) : (
                selectedProjectId && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      Tarefa Específica (opcional)
                    </label>
                    <select
                      value={selectedTaskId}
                      onChange={(e) => setSelectedTaskId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white"
                    >
                      <option value="">Apenas ao projeto (sem tarefa específica)</option>
                      {tasks.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                        </option>
                      ))}
                    </select>
                  </div>
                )
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="px-4 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting || !selectedProjectId}
                  className="px-4 py-2 text-sm bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-medium disabled:opacity-50"
                >
                  {submitting
                    ? 'A guardar...'
                    : modalMode === 'convert'
                      ? 'Converter em Tarefa'
                      : 'Associar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default TicketProjectLinker;
