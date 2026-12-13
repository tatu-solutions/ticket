import { useState, useEffect, useCallback } from 'react';
import { FileText, Save, RotateCcw, Sparkles } from 'lucide-react';
import Card from '../common/Card';
import Button from '../common/Button';
import Loading from '../common/Loading';
import { showSuccess, showError } from '../../utils/alerts';

const EmailTemplatesPanel = ({ loadTemplates, saveTemplates }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [templates, setTemplates] = useState({});
  const [selectedKey, setSelectedKey] = useState('auto_response');

  const fetchTemplates = useCallback(async () => {
    if (!loadTemplates) return;
    try {
      setLoading(true);
      const data = await loadTemplates();
      setTemplates(data.templates || {});
    } catch (err) {
      showError(err?.response?.data?.error || 'Erro ao carregar templates de email');
    } finally {
      setLoading(false);
    }
  }, [loadTemplates]);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  const current = templates[selectedKey];

  const handleFieldChange = (field, value) => {
    setTemplates((prev) => ({
      ...prev,
      [selectedKey]: {
        ...prev[selectedKey],
        [field]: value,
      },
    }));
  };

  const insertVariable = (varName) => {
    const token = `{{${varName}}}`;
    handleFieldChange('html', `${current?.html || ''}${token}`);
    showSuccess(`Variável ${token} adicionada`);
  };

  const handleSave = async () => {
    if (!current || !saveTemplates) return;
    try {
      setSaving(true);
      const data = await saveTemplates({
        [selectedKey]: {
          subject: current.subject,
          html: current.html,
        },
      });
      setTemplates(data.templates || templates);
      showSuccess('Template de email guardado com sucesso!');
    } catch (err) {
      showError(err?.response?.data?.error || 'Erro ao guardar template');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!saveTemplates) return;
    try {
      setSaving(true);
      const data = await saveTemplates({
        [selectedKey]: { resetToDefault: true },
      });
      setTemplates(data.templates || {});
      showSuccess('Template restaurado para o padrão!');
    } catch (err) {
      showError(err?.response?.data?.error || 'Erro ao restaurar template');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loading />;

  const keys = Object.keys(templates);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="space-y-3">
        {keys.map((key) => {
          const tpl = templates[key];
          const active = key === selectedKey;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelectedKey(key)}
              className={`w-full text-left p-4 rounded-xl border transition-colors ${
                active
                  ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-900/20 dark:border-indigo-500'
                  : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sm text-gray-900 dark:text-white flex items-center gap-2">
                  <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                  {tpl.label}
                </span>
                {tpl.isCustomized && (
                  <span className="px-2 py-0.5 text-[11px] font-medium rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                    Custom
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{tpl.description}</p>
            </button>
          );
        })}
      </div>

      {current && (
        <div className="lg:col-span-2">
          <Card>
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{current.label}</h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">{current.description}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    icon={<RotateCcw className="w-3.5 h-3.5" />}
                    disabled={saving || !current.isCustomized}
                    onClick={handleReset}
                  >
                    Restaurar Padrão
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    icon={<Save className="w-3.5 h-3.5" />}
                    loading={saving}
                    onClick={handleSave}
                  >
                    Guardar Template
                  </Button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Assunto do Email
                </label>
                <input
                  type="text"
                  value={current.subject || ''}
                  onChange={(e) => handleFieldChange('subject', e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-gray-700 dark:text-gray-300">
                    Variáveis disponíveis (clique para inserir)
                  </label>
                  <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(current.variables || []).map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => insertVariable(v)}
                      className="px-2 py-1 text-xs font-mono rounded bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/40"
                    >
                      {`{{${v}}}`}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Corpo HTML do Email
                </label>
                <textarea
                  rows={12}
                  value={current.html || ''}
                  onChange={(e) => handleFieldChange('html', e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100"
                />
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};

export default EmailTemplatesPanel;
