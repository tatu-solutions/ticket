import { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { FileText, Save, RotateCcw, Loader2, Sparkles } from 'lucide-react';
import api from '../../services/api';

const EmailTemplatesTab = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [templates, setTemplates] = useState({});
  const [selectedKey, setSelectedKey] = useState('auto_response');

  const loadTemplates = useCallback(async () => {
    try {
      setLoading(true);
      const { data } = await api.get('/settings/email/templates');
      setTemplates(data.templates || {});
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Erro ao carregar templates de email');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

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
    toast.success(`Variável ${token} adicionada ao corpo`);
  };

  const handleSave = async () => {
    if (!current) return;
    try {
      setSaving(true);
      const { data } = await api.put('/settings/email/templates', {
        templates: {
          [selectedKey]: {
            subject: current.subject,
            html: current.html,
          },
        },
      });
      setTemplates(data.templates || templates);
      toast.success('Template guardado com sucesso!');
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Erro ao guardar template');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    try {
      setSaving(true);
      const { data } = await api.put('/settings/email/templates', {
        templates: {
          [selectedKey]: { resetToDefault: true },
        },
      });
      setTemplates(data.templates || {});
      toast.success('Template restaurado para o padrão do sistema!');
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Erro ao restaurar template');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-7 h-7 animate-spin text-primary-600" />
      </div>
    );
  }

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
                  ? 'border-primary-500 bg-primary-50/70 dark:bg-primary-900/20 dark:border-primary-500'
                  : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sm text-gray-900 dark:text-white flex items-center gap-2">
                  <FileText className="w-4 h-4 text-primary-600 shrink-0" />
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
        <div className="lg:col-span-2 bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{current.label}</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">{current.description}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving || !current.isCustomized}
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-40"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restaurar Padrão
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-primary-600 hover:bg-primary-700 text-white disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                Guardar Template
              </button>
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
              className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300">
                Variáveis disponíveis (clique para inserir)
              </label>
              <Sparkles className="w-3.5 h-3.5 text-primary-500" />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(current.variables || []).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => insertVariable(v)}
                  className="px-2 py-1 text-xs font-mono rounded bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-200 hover:bg-primary-100 dark:hover:bg-primary-900/40"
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
      )}
    </div>
  );
};

export default EmailTemplatesTab;
