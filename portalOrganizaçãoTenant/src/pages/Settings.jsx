import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Mail,
  Server,
  Save,
  Send,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Globe,
  Copy,
  RefreshCw,
  Building2,
  ExternalLink,
  Loader2,
  FileText,
  Activity,
  Sparkles,
  Clock,
  Calendar,
  MessageSquare,
} from 'lucide-react';
import api from '../services/api';
import EmailUnitsTab from '../components/settings/EmailUnitsTab';
import EmailTemplatesTab from '../components/settings/EmailTemplatesTab';
import EmailLogsDnsTab from '../components/settings/EmailLogsDnsTab';
import EmailAutomationTab from '../components/settings/EmailAutomationTab';
import BusinessHoursTab from '../components/settings/BusinessHoursTab';
import ScheduledReportsTab from '../components/settings/ScheduledReportsTab';
import OmnichannelTab from '../components/settings/OmnichannelTab';

const DEFAULT_FORM = {
  usePlatformDefault: true,
  isActive: true,
  outboundProvider: 'resend',
  smtpHost: '',
  smtpPort: 587,
  smtpSecure: false,
  smtpUser: '',
  smtpPassword: '',
  apiKey: '',
  fromName: '',
  fromEmail: '',
  replyToEmail: '',
  inboundEnabled: false,
  inboundMode: 'webhook',
  imapHost: '',
  imapPort: 993,
  imapTls: true,
  imapUser: '',
  imapPassword: '',
  unknownSenderPolicy: 'reject',
  autoReplyEnabled: true,
  autoReopenOnReply: true,
  reopenWindowDays: 7,
  ccAsWatchers: true,
};

const Settings = () => {
  const [activeTab, setActiveTab] = useState('server');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testingImap, setTestingImap] = useState(false);
  const [imapTestStatus, setImapTestStatus] = useState(null);
  const [testEmailAddress, setTestEmailAddress] = useState('');
  const [formData, setFormData] = useState(DEFAULT_FORM);
  const [meta, setMeta] = useState({
    hasSmtpPassword: false,
    hasApiKey: false,
    maskedApiKey: '',
    hasImapPassword: false,
    webhookUrl: '',
    lastVerifiedAt: null,
    lastError: null,
    isConfigured: false,
    organizationalAddresses: [],
  });

  const loadSettings = useCallback(async () => {
    try {
      setLoading(true);
      const { data } = await api.get('/settings/email');
      const cfg = data.emailConfig || data;
      setFormData({
        usePlatformDefault: Boolean(cfg.usePlatformDefault),
        isActive: cfg.isActive !== false,
        outboundProvider: cfg.outboundProvider || 'smtp',
        smtpHost: cfg.smtpHost || '',
        smtpPort: cfg.smtpPort || 587,
        smtpSecure: Boolean(cfg.smtpSecure),
        smtpUser: cfg.smtpUser || '',
        smtpPassword: '',
        apiKey: '',
        fromName: cfg.fromName || data.organization?.name || 'T-Desk',
        fromEmail: cfg.fromEmail || '',
        replyToEmail: cfg.replyToEmail || '',
        inboundEnabled: Boolean(cfg.inboundEnabled),
        inboundMode: cfg.inboundMode || 'webhook',
        imapHost: cfg.imapHost || '',
        imapPort: cfg.imapPort || 993,
        imapTls: cfg.imapTls !== false,
        imapUser: cfg.imapUser || '',
        imapPassword: '',
        unknownSenderPolicy: cfg.unknownSenderPolicy || 'reject',
        autoReplyEnabled: cfg.autoReplyEnabled !== false,
        autoReopenOnReply: cfg.autoReopenOnReply !== false,
        reopenWindowDays: cfg.reopenWindowDays || 7,
        ccAsWatchers: cfg.ccAsWatchers !== false,
        csatEnabled: cfg.csatEnabled !== false,
        autoCloseEnabled: cfg.autoCloseEnabled !== false,
        inactivityReminderDays: cfg.inactivityReminderDays || 3,
        autoCloseDays: cfg.autoCloseDays || 7,
      });
      setMeta({
        hasSmtpPassword: Boolean(cfg.hasSmtpPassword),
        hasApiKey: Boolean(cfg.hasApiKey),
        maskedApiKey: cfg.maskedApiKey || '',
        hasImapPassword: Boolean(cfg.hasImapPassword),
        webhookUrl: cfg.webhookUrl || '',
        lastVerifiedAt: cfg.lastVerifiedAt || null,
        lastError: cfg.lastError || null,
        isConfigured: Boolean(cfg.isConfigured),
        organizationalAddresses: data.organizationalAddresses || [],
      });
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Erro ao carregar configurações de email');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const { data } = await api.put('/settings/email', formData);
      const cfg = data.emailConfig || data;
      setFormData((prev) => ({
        ...prev,
        smtpPassword: '',
        apiKey: '',
        imapPassword: '',
      }));
      setMeta((prev) => ({
        ...prev,
        hasSmtpPassword: Boolean(cfg.hasSmtpPassword),
        hasApiKey: Boolean(cfg.hasApiKey),
        maskedApiKey: cfg.maskedApiKey || '',
        hasImapPassword: Boolean(cfg.hasImapPassword),
        webhookUrl: cfg.webhookUrl || prev.webhookUrl,
        isConfigured: Boolean(cfg.isConfigured),
      }));
      toast.success('Configurações de email guardadas com sucesso!');
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Erro ao guardar configurações de email');
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerateSecret = async () => {
    try {
      setSaving(true);
      const { data } = await api.put('/settings/email', {
        ...formData,
        regenerateWebhookSecret: true,
      });
      const cfg = data.emailConfig || data;
      setMeta((prev) => ({ ...prev, webhookUrl: cfg.webhookUrl || '' }));
      toast.success('Segredo do webhook regenerado');
    } catch {
      toast.error('Erro ao regenerar segredo');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (!testEmailAddress.trim()) {
      toast.error('Indique um endereço de email para o teste');
      return;
    }
    try {
      setTesting(true);
      const { data } = await api.post('/settings/email/test', {
        email: testEmailAddress.trim(),
      });
      toast.success(data.message || 'Email de teste enviado com sucesso!');
      await loadSettings();
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Falha ao enviar email de teste');
      await loadSettings();
    } finally {
      setTesting(false);
    }
  };

  const copyWebhookUrl = () => {
    if (!meta.webhookUrl) return;
    navigator.clipboard?.writeText(meta.webhookUrl);
    toast.success('URL do webhook copiada!');
  };

  const handleTestImap = async () => {
    try {
      setTestingImap(true);
      setImapTestStatus(null);
      const { data } = await api.post('/settings/email/test-imap', {
        imapHost: formData.imapHost,
        imapPort: formData.imapPort,
        imapTls: formData.imapTls,
        imapUser: formData.imapUser,
        imapPassword: formData.imapPassword || undefined,
      });
      setImapTestStatus({ ok: true, message: data.message || 'Conexão IMAP validada com sucesso!' });
      toast.success(data.message || 'Conexão IMAP validada com sucesso!');
    } catch (error) {
      const msg = error?.response?.data?.error || 'Falha ao conectar ao servidor IMAP';
      setImapTestStatus({ ok: false, message: msg });
      toast.error(msg);
    } finally {
      setTestingImap(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-primary-600" />
      </div>
    );
  }

  const isHttpsApi = formData.outboundProvider === 'resend' || formData.outboundProvider === 'brevo';
  const usingOwnServer = !formData.usePlatformDefault;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white">
          Configurações da Organização
        </h1>
        <p className="text-gray-600 dark:text-gray-400 mt-1">
          Configure o servidor de email da sua organização, caixas por unidade, templates e diagnóstico DNS
        </p>
      </div>

      {/* Abas da Gestão de Email */}
      <div className="border-b border-gray-200 dark:border-gray-700 overflow-x-auto">
        <nav className="flex gap-2 -mb-px min-w-max">
          {[
            { id: 'server', label: 'Servidor & Receção', icon: Server },
            { id: 'units', label: 'Caixas por Unidade', icon: Building2 },
            { id: 'templates', label: 'Templates de Email', icon: FileText },
            { id: 'automation', label: 'Automação & CSAT', icon: Sparkles },
            { id: 'business-hours', label: 'Expediente & Feriados', icon: Clock },
            { id: 'scheduled-reports', label: 'Relatórios Agendados', icon: Calendar },
            { id: 'omnichannel', label: 'Omnichannel', icon: MessageSquare },
            { id: 'logs', label: 'Logs & Diagnóstico DNS', icon: Activity },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                  active
                    ? 'border-primary-600 text-primary-600 dark:text-primary-400 dark:border-primary-400'
                    : 'border-transparent text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 hover:border-gray-300 dark:hover:border-gray-600'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {activeTab === 'units' && <EmailUnitsTab />}

      {activeTab === 'templates' && <EmailTemplatesTab />}

      {activeTab === 'automation' && (
        <EmailAutomationTab
          emailConfig={formData}
          onSaveEmailPolicies={async (policyUpdates) => {
            const merged = { ...formData, ...policyUpdates };
            await api.put('/settings/email', merged);
            setFormData(merged);
            toast.success('Políticas de automação guardadas com sucesso!');
          }}
        />
      )}

      {activeTab === 'business-hours' && <BusinessHoursTab />}

      {activeTab === 'scheduled-reports' && <ScheduledReportsTab />}

      {activeTab === 'omnichannel' && <OmnichannelTab />}

      {activeTab === 'logs' && (
        <EmailLogsDnsTab
          defaultDomain={
            formData.fromEmail && formData.fromEmail.includes('@')
              ? formData.fromEmail.split('@')[1]
              : ''
          }
        />
      )}

      {activeTab === 'server' && (
      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Origem do Envio */}
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-primary-600" />
                  Identidade e Servidor de Email
                </h2>
                <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                  Desative o padrão da plataforma para enviar emails com o domínio e servidor da sua organização.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  name="usePlatformDefault"
                  checked={formData.usePlatformDefault}
                  onChange={handleChange}
                  className="w-4 h-4 text-primary-600 rounded focus:ring-primary-500"
                />
                <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
                  Usar padrão da plataforma
                </span>
              </label>
            </div>
          </div>

          {/* Servidor de Envio Próprio */}
          {usingOwnServer && (
            <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 shadow-sm space-y-4">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                <Server className="w-5 h-5 text-primary-600" />
                Servidor de Envio (Outbound)
              </h2>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  Provedor de Envio
                </label>
                <select
                  name="outboundProvider"
                  value={formData.outboundProvider}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                >
                  <option value="resend">Resend — API HTTPS (Porta 443 • Recomendado)</option>
                  <option value="brevo">Brevo — API HTTPS (Porta 443)</option>
                  <option value="smtp">SMTP Próprio (Host / Porta 465 ou 587)</option>
                </select>
              </div>

              {isHttpsApi ? (
                <div className="p-4 rounded-lg bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 space-y-3">
                  <p className="text-xs text-blue-800 dark:text-blue-300 flex items-center gap-1.5">
                    <Globe className="w-4 h-4 shrink-0" />
                    Envio via API HTTPS (porta 443) sem bloqueios de portas SMTP.
                  </p>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      {meta.hasApiKey
                        ? `API Key (${meta.maskedApiKey} — deixe vazio para manter)`
                        : 'API Key'}
                    </label>
                    <input
                      type="password"
                      name="apiKey"
                      value={formData.apiKey}
                      onChange={handleChange}
                      placeholder={
                        formData.outboundProvider === 'resend' ? 're_xxxxxxxxxxxx' : 'xkeysib-xxxxxxxxxxxx'
                      }
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      Host SMTP
                    </label>
                    <input
                      type="text"
                      name="smtpHost"
                      value={formData.smtpHost}
                      onChange={handleChange}
                      placeholder="smtp.suaempresa.com"
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        Porta SMTP
                      </label>
                      <input
                        type="number"
                        name="smtpPort"
                        value={formData.smtpPort}
                        onChange={handleChange}
                        className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                      />
                    </div>
                    <div className="flex items-end pb-2">
                      <label className="inline-flex items-center gap-2 cursor-pointer text-sm text-gray-700 dark:text-gray-300">
                        <input
                          type="checkbox"
                          name="smtpSecure"
                          checked={formData.smtpSecure}
                          onChange={handleChange}
                          className="w-4 h-4 text-primary-600 rounded"
                        />
                        SSL/TLS direto (porta 465)
                      </label>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        Utilizador SMTP
                      </label>
                      <input
                        type="text"
                        name="smtpUser"
                        value={formData.smtpUser}
                        onChange={handleChange}
                        placeholder="suporte@suaempresa.com"
                        className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        {meta.hasSmtpPassword ? 'Senha SMTP (✓ guardada — vazio para manter)' : 'Senha SMTP'}
                      </label>
                      <input
                        type="password"
                        name="smtpPassword"
                        value={formData.smtpPassword}
                        onChange={handleChange}
                        placeholder="••••••••"
                        className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-4 border-t border-gray-200 dark:border-gray-700 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Nome do Remetente
                  </label>
                  <input
                    type="text"
                    name="fromName"
                    value={formData.fromName}
                    onChange={handleChange}
                    placeholder="Suporte Empresa"
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Email do Remetente (From)
                  </label>
                  <input
                    type="email"
                    name="fromEmail"
                    value={formData.fromEmail}
                    onChange={handleChange}
                    placeholder="suporte@suaempresa.com"
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Email de Resposta (Reply-To)
                  </label>
                  <input
                    type="email"
                    name="replyToEmail"
                    value={formData.replyToEmail}
                    onChange={handleChange}
                    placeholder="suporte@suaempresa.com"
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Receção de Emails */}
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                <Mail className="w-5 h-5 text-primary-600" />
                Receção de Emails (Abrir & Responder Tickets por Email)
              </h2>
              <label className="inline-flex items-center gap-2 cursor-pointer text-sm font-medium text-gray-700 dark:text-gray-300">
                <input
                  type="checkbox"
                  name="inboundEnabled"
                  checked={formData.inboundEnabled}
                  onChange={handleChange}
                  className="w-4 h-4 text-primary-600 rounded"
                />
                Ativo
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Modo de Receção
                </label>
                <select
                  name="inboundMode"
                  value={formData.inboundMode}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                >
                  <option value="webhook">Webhook HTTPS (Cloudflare / Resend / Brevo)</option>
                  <option value="imap">IMAP (Porta 993)</option>
                  <option value="both">Híbrido (Webhook + IMAP)</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Política para Remetentes Não Registados
                </label>
                <select
                  name="unknownSenderPolicy"
                  value={formData.unknownSenderPolicy}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                >
                  <option value="reject">Rejeitar e avisar remetente</option>
                  <option value="allow_known_client_domains">Permitir domínios de clientes B2B cadastrados</option>
                  <option value="create_guest">Criar ticket externo automaticamente</option>
                </select>
              </div>
            </div>

            {(formData.inboundMode === 'webhook' || formData.inboundMode === 'both') && meta.webhookUrl && (
              <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700">
                <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1">
                  URL de Entrada (Webhook HTTPS)
                </label>
                <div className="flex items-center gap-2">
                  <code className="flex-1 text-xs bg-white dark:bg-gray-800 px-2.5 py-2 rounded border border-gray-200 dark:border-gray-700 truncate">
                    {meta.webhookUrl}
                  </code>
                  <button
                    type="button"
                    onClick={copyWebhookUrl}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copiar
                  </button>
                  <button
                    type="button"
                    onClick={handleRegenerateSecret}
                    className="p-2 rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700"
                    title="Regenerar segredo"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {(formData.inboundMode === 'imap' || formData.inboundMode === 'both') && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-gray-200 dark:border-gray-700">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Host IMAP
                  </label>
                  <input
                    type="text"
                    name="imapHost"
                    value={formData.imapHost}
                    onChange={handleChange}
                    placeholder="imap.suaempresa.com"
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Porta IMAP
                  </label>
                  <input
                    type="number"
                    name="imapPort"
                    value={formData.imapPort}
                    onChange={handleChange}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Utilizador IMAP
                  </label>
                  <input
                    type="text"
                    name="imapUser"
                    value={formData.imapUser}
                    onChange={handleChange}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    {meta.hasImapPassword ? 'Senha IMAP (✓ guardada — vazio para manter)' : 'Senha IMAP'}
                  </label>
                  <input
                    type="password"
                    name="imapPassword"
                    value={formData.imapPassword}
                    onChange={handleChange}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                  />
                </div>
                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-sm text-gray-700 dark:text-gray-300">
                    <input
                      type="checkbox"
                      name="imapTls"
                      checked={formData.imapTls}
                      onChange={handleChange}
                      className="w-4 h-4 text-primary-600 rounded"
                    />
                    Usar SSL/TLS (porta 993)
                  </label>
                  <button
                    type="button"
                    onClick={handleTestImap}
                    disabled={testingImap}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-100 disabled:opacity-50"
                  >
                    {testingImap ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                    {testingImap ? 'A testar IMAP...' : 'Testar Conexão IMAP'}
                  </button>
                </div>
                {imapTestStatus && (
                  <div
                    className={`sm:col-span-2 p-2.5 rounded-lg text-xs flex items-center gap-2 ${
                      imapTestStatus.ok
                        ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-800 dark:text-emerald-300'
                        : 'bg-red-50 dark:bg-red-900/20 text-red-800 dark:text-red-300'
                    }`}
                  >
                    {imapTestStatus.ok ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{imapTestStatus.message}</span>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-6 pt-2">
              <label className="inline-flex items-center gap-2 cursor-pointer text-sm text-gray-700 dark:text-gray-300">
                <input
                  type="checkbox"
                  name="autoReplyEnabled"
                  checked={formData.autoReplyEnabled}
                  onChange={handleChange}
                  className="w-4 h-4 text-primary-600 rounded"
                />
                Auto-resposta ao criar ticket
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer text-sm text-gray-700 dark:text-gray-300">
                <input
                  type="checkbox"
                  name="autoReopenOnReply"
                  checked={formData.autoReopenOnReply}
                  onChange={handleChange}
                  className="w-4 h-4 text-primary-600 rounded"
                />
                Reabrir ticket resolvido ao receber resposta
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer text-sm text-gray-700 dark:text-gray-300">
                <input
                  type="checkbox"
                  name="ccAsWatchers"
                  checked={formData.ccAsWatchers}
                  onChange={handleChange}
                  className="w-4 h-4 text-primary-600 rounded"
                />
                Adicionar CC como Watchers
              </label>
            </div>
          </div>

          {/* Roteamento por Estrutura Organizacional */}
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                  Endereços por Estrutura Organizacional
                </h2>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Emails enviados para estes endereços abrem tickets automaticamente na unidade correspondente (Secção → Departamento → Direção).
                </p>
              </div>
              <div className="flex gap-2 text-xs shrink-0">
                <Link
                  to="/directions"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 font-medium"
                >
                  Direções <ExternalLink className="w-3 h-3" />
                </Link>
                <Link
                  to="/departments"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 font-medium"
                >
                  Departamentos <ExternalLink className="w-3 h-3" />
                </Link>
                <Link
                  to="/sections"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 font-medium"
                >
                  Secções <ExternalLink className="w-3 h-3" />
                </Link>
              </div>
            </div>

            {meta.organizationalAddresses.length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-gray-400 italic py-3">
                Ainda não há emails configurados em Direções, Departamentos ou Secções. Use os atalhos acima para definir emails como operacoes@empresa.com ou comercial@empresa.com.
              </p>
            ) : (
              <div className="divide-y divide-gray-200 dark:divide-gray-700">
                {meta.organizationalAddresses.map((unit) => (
                  <div
                    key={`${unit.type}-${unit.id}`}
                    className="py-2.5 flex items-center justify-between text-sm"
                  >
                    <div>
                      <span className="inline-block px-2 py-0.5 text-xs font-medium rounded bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 mr-2">
                        {unit.typeLabel}
                      </span>
                      <span className="font-medium text-gray-900 dark:text-gray-100">{unit.name}</span>
                    </div>
                    <code className="text-xs text-gray-600 dark:text-gray-300">{unit.email}</code>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Coluna Lateral: Estado, Guardar e Teste Real */}
        <div className="space-y-6">
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 shadow-sm space-y-4">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              Estado
            </h2>

            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-600 dark:text-gray-400">Servidor ativo</span>
              <span
                className={`font-semibold ${
                  !usingOwnServer
                    ? 'text-blue-600 dark:text-blue-400'
                    : meta.isConfigured
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {!usingOwnServer
                  ? 'Padrão da Plataforma'
                  : meta.isConfigured
                    ? 'Próprio Configurado'
                    : 'Pendente'}
              </span>
            </div>

            {meta.lastVerifiedAt && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 text-emerald-800 dark:text-emerald-300 text-xs">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>Verificado em {new Date(meta.lastVerifiedAt).toLocaleString('pt-PT')}</span>
              </div>
            )}

            {meta.lastError && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-800 dark:text-red-300 text-xs">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>Último erro: {meta.lastError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-lg transition-colors disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {saving ? 'A guardar...' : 'Guardar Configurações'}
            </button>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 shadow-sm space-y-3">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              Testar Envio Real
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Guarde primeiro as alterações acima e envie um email de teste para validar a entrega.
            </p>
            <input
              type="email"
              value={testEmailAddress}
              onChange={(e) => setTestEmailAddress(e.target.value)}
              placeholder="seuemail@exemplo.com"
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 text-sm"
            />
            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-100 font-medium rounded-lg transition-colors disabled:opacity-50 text-sm"
            >
              {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {testing ? 'A enviar...' : 'Enviar Email de Teste'}
            </button>
          </div>
        </div>
      </form>
      )}
    </div>
  );
};

export default Settings;
