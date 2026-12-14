import { useState, useEffect, useCallback } from 'react';
import {
  Save,
  Send,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Copy,
  RefreshCw,
  Mail,
  Server,
  Globe,
  Building2,
  Activity,
  FileText,
} from 'lucide-react';
import Card from '../common/Card';
import Button from '../common/Button';
import Input from '../common/Input';
import Loading from '../common/Loading';
import EmailObservabilityPanel from './EmailObservabilityPanel';
import EmailTemplatesPanel from './EmailTemplatesPanel';
import { showSuccess, showError } from '../../utils/alerts';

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
  fromName: 'T-Desk',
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

const EmailConfigForm = ({
  isProvider = false,
  loadConfig,
  saveConfig,
  sendTestEmail,
  testImapConnection,
  checkDns,
  loadLogs,
  retryLog,
  purgeQueue,
  loadTemplates,
  saveTemplates,
  title,
  subtitle,
}) => {
  const [subTab, setSubTab] = useState('config');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testingImap, setTestingImap] = useState(false);
  const [imapTestStatus, setImapTestStatus] = useState(null);
  const [testEmailAddress, setTestEmailAddress] = useState('');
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
  const [formData, setFormData] = useState({
    ...DEFAULT_FORM,
    usePlatformDefault: !isProvider,
  });

  const fetchSettings = useCallback(async () => {
    try {
      setLoading(true);
      const data = await loadConfig();
      const cfg = data.emailConfig || data;
      setFormData({
        usePlatformDefault: isProvider ? false : Boolean(cfg.usePlatformDefault),
        isActive: cfg.isActive !== false,
        outboundProvider: cfg.outboundProvider || 'smtp',
        smtpHost: cfg.smtpHost || '',
        smtpPort: cfg.smtpPort || 587,
        smtpSecure: Boolean(cfg.smtpSecure),
        smtpUser: cfg.smtpUser || '',
        smtpPassword: '',
        apiKey: '',
        fromName: cfg.fromName || 'T-Desk',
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
    } catch {
      showError('Erro ao carregar configurações de email');
    } finally {
      setLoading(false);
    }
  }, [isProvider, loadConfig]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const data = await saveConfig(formData);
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
      showSuccess('Configurações de email guardadas com sucesso (credenciais encriptadas)');
    } catch (err) {
      showError(err?.response?.data?.error || 'Erro ao guardar configurações de email');
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerateSecret = async () => {
    try {
      setSaving(true);
      const data = await saveConfig({ ...formData, regenerateWebhookSecret: true });
      const cfg = data.emailConfig || data;
      setMeta((prev) => ({ ...prev, webhookUrl: cfg.webhookUrl || '' }));
      showSuccess('Segredo do webhook regenerado com sucesso');
    } catch {
      showError('Erro ao regenerar segredo do webhook');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (!testEmailAddress.trim()) {
      showError('Digite um endereço de email para teste');
      return;
    }
    try {
      setTesting(true);
      const res = await sendTestEmail(testEmailAddress.trim());
      showSuccess(res.message || 'Email de teste enviado com sucesso');
      await fetchSettings();
    } catch (err) {
      const msg = err?.response?.data?.error || err?.message || 'Erro ao enviar email de teste';
      showError(msg);
      await fetchSettings();
    } finally {
      setTesting(false);
    }
  };

  const copyToClipboard = (text) => {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    showSuccess('URL copiada para a área de transferência');
  };

  const handleTestImap = async () => {
    if (!testImapConnection) return;
    try {
      setTestingImap(true);
      setImapTestStatus(null);
      const res = await testImapConnection({
        imapHost: formData.imapHost,
        imapPort: formData.imapPort,
        imapTls: formData.imapTls,
        imapUser: formData.imapUser,
        imapPassword: formData.imapPassword || undefined,
      });
      setImapTestStatus({ ok: true, message: res.message || 'Conexão IMAP validada com sucesso!' });
      showSuccess(res.message || 'Conexão IMAP validada com sucesso!');
    } catch (err) {
      const msg = err?.response?.data?.error || err?.message || 'Falha ao conectar ao servidor IMAP';
      setImapTestStatus({ ok: false, message: msg });
      showError(msg);
    } finally {
      setTestingImap(false);
    }
  };

  if (loading) return <Loading />;

  const isHttpsApi = formData.outboundProvider === 'resend' || formData.outboundProvider === 'brevo';
  const usingOwnServer = isProvider || !formData.usePlatformDefault;
  const hasObservability = Boolean(checkDns || loadLogs);
  const hasTemplates = Boolean(loadTemplates && saveTemplates);
  const hasSubTabs = hasObservability || hasTemplates;

  return (
    <div className="space-y-6">
      {(title || subtitle) && (
        <div>
          {title && <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{title}</h1>}
          {subtitle && <p className="text-gray-600 dark:text-gray-400 mt-1">{subtitle}</p>}
        </div>
      )}

      {hasSubTabs && (
        <div className="border-b border-gray-200 dark:border-gray-700 overflow-x-auto">
          <nav className="flex gap-3 -mb-px min-w-max">
            <button
              type="button"
              onClick={() => setSubTab('config')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                subTab === 'config'
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400'
                  : 'border-transparent text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
              }`}
            >
              <Server className="w-4 h-4" />
              Configuração & Receção
            </button>
            {hasTemplates && (
              <button
                type="button"
                onClick={() => setSubTab('templates')}
                className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                  subTab === 'templates'
                    ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400'
                    : 'border-transparent text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                }`}
              >
                <FileText className="w-4 h-4" />
                Templates de Email
              </button>
            )}
            {hasObservability && (
              <button
                type="button"
                onClick={() => setSubTab('observability')}
                className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                  subTab === 'observability'
                    ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400'
                    : 'border-transparent text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                }`}
              >
                <Activity className="w-4 h-4" />
                Logs & Diagnóstico DNS
              </button>
            )}
          </nav>
        </div>
      )}

      {subTab === 'templates' && hasTemplates ? (
        <EmailTemplatesPanel loadTemplates={loadTemplates} saveTemplates={saveTemplates} />
      ) : subTab === 'observability' && hasObservability ? (
        <EmailObservabilityPanel
          defaultDomain={
            formData.fromEmail && formData.fromEmail.includes('@')
              ? formData.fromEmail.split('@')[1]
              : ''
          }
          checkDns={checkDns}
          loadLogs={loadLogs}
          retryLog={retryLog}
          purgeQueue={purgeQueue}
        />
      ) : (
      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {/* Modo de Envio para Tenants */}
            {!isProvider && (
              <Card>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                      <Building2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                      Origem de Envio desta Organização
                    </h2>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                      Escolha se esta organização usa o servidor de email do Backoffice ou o seu próprio servidor/domínio.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      name="usePlatformDefault"
                      checked={formData.usePlatformDefault}
                      onChange={handleChange}
                      className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500"
                    />
                    <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
                      Usar padrão do Backoffice
                    </span>
                  </label>
                </div>
              </Card>
            )}

            {/* Servidor de Envio (Outbound) */}
            {usingOwnServer && (
              <Card>
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                  <Server className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  Servidor de Envio (Outbound)
                </h2>

                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                      Provedor de Envio
                    </label>
                    <select
                      name="outboundProvider"
                      value={formData.outboundProvider}
                      onChange={handleChange}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="resend">Resend — API HTTPS (Porta 443 • Recomendado p/ VPS)</option>
                      <option value="brevo">Brevo (Sendinblue) — API HTTPS (Porta 443)</option>
                      <option value="smtp">SMTP Tradicional (Host / Porta 465 ou 587)</option>
                    </select>
                  </div>

                  {isHttpsApi ? (
                    <div className="space-y-3 p-4 rounded-lg bg-blue-50/70 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800">
                      <p className="text-xs text-blue-800 dark:text-blue-300 flex items-center gap-1.5">
                        <Globe className="w-4 h-4 shrink-0" />
                        Envio via HTTPS (porta 443): funciona mesmo quando a VPS bloqueia portas SMTP 25/465/587.
                      </p>
                      <Input
                        label={
                          meta.hasApiKey
                            ? `API Key (${meta.maskedApiKey} — deixe vazio para manter)`
                            : 'API Key'
                        }
                        name="apiKey"
                        type="password"
                        value={formData.apiKey}
                        onChange={handleChange}
                        placeholder={
                          formData.outboundProvider === 'resend' ? 're_xxxxxxxxxxxx' : 'xkeysib-xxxxxxxxxxxx'
                        }
                      />
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <Input
                        label="Host SMTP"
                        name="smtpHost"
                        value={formData.smtpHost}
                        onChange={handleChange}
                        placeholder="smtp.titan.email"
                      />
                      <div className="grid grid-cols-2 gap-4">
                        <Input
                          label="Porta SMTP"
                          name="smtpPort"
                          type="number"
                          value={formData.smtpPort}
                          onChange={handleChange}
                        />
                        <div className="flex items-end pb-2">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              name="smtpSecure"
                              checked={formData.smtpSecure}
                              onChange={handleChange}
                              className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500"
                            />
                            <span className="text-sm text-gray-700 dark:text-gray-300">
                              Usar SSL/TLS direto (porta 465)
                            </span>
                          </label>
                        </div>
                      </div>
                      <Input
                        label="Utilizador SMTP"
                        name="smtpUser"
                        value={formData.smtpUser}
                        onChange={handleChange}
                        placeholder="suporte@suaempresa.com"
                      />
                      <Input
                        label={
                          meta.hasSmtpPassword
                            ? 'Senha SMTP (✓ guardada e encriptada — deixe vazio para manter)'
                            : 'Senha SMTP'
                        }
                        name="smtpPassword"
                        type="password"
                        value={formData.smtpPassword}
                        onChange={handleChange}
                        placeholder="Digite a senha SMTP"
                      />
                    </div>
                  )}

                  <div className="pt-4 border-t border-gray-200 dark:border-gray-700 space-y-4">
                    <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                      Identidade do Remetente
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <Input
                        label="Nome do Remetente"
                        name="fromName"
                        value={formData.fromName}
                        onChange={handleChange}
                        placeholder="Suporte Empresa X"
                      />
                      <Input
                        label="Email do Remetente (From)"
                        name="fromEmail"
                        type="email"
                        value={formData.fromEmail}
                        onChange={handleChange}
                        placeholder="noreply@suaempresa.com"
                      />
                    </div>
                    <Input
                      label="Email de Resposta (Reply-To)"
                      name="replyToEmail"
                      type="email"
                      value={formData.replyToEmail}
                      onChange={handleChange}
                      placeholder="suporte@suaempresa.com"
                    />
                  </div>
                </div>
              </Card>
            )}

            {/* Receção de Emails (Inbound / Email-to-Ticket) */}
            <Card>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                  <Mail className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  Receção de Emails (Email-to-Ticket)
                </h2>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    name="inboundEnabled"
                    checked={formData.inboundEnabled}
                    onChange={handleChange}
                    className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500"
                  />
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Ativo</span>
                </label>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                      Modo de Receção
                    </label>
                    <select
                      name="inboundMode"
                      value={formData.inboundMode}
                      onChange={handleChange}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                    >
                      <option value="webhook">Webhook HTTPS (Porta 443 • Cloudflare / Resend / Brevo)</option>
                      <option value="imap">IMAP (Porta 993)</option>
                      <option value="both">Híbrido (Webhook + IMAP)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                      Política para Remetentes Não Registados
                    </label>
                    <select
                      name="unknownSenderPolicy"
                      value={formData.unknownSenderPolicy}
                      onChange={handleChange}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                    >
                      <option value="reject">Rejeitar e notificar remetente</option>
                      <option value="allow_known_client_domains">Permitir domínios de clientes B2B cadastrados</option>
                      <option value="create_guest">Aceitar e criar ticket externo</option>
                    </select>
                  </div>
                </div>

                {(formData.inboundMode === 'webhook' || formData.inboundMode === 'both') && meta.webhookUrl && (
                  <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700">
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1">
                      URL do Webhook de Entrada (HTTPS)
                    </label>
                    <div className="flex items-center gap-2">
                      <code className="flex-1 text-xs bg-white dark:bg-gray-800 px-2.5 py-2 rounded border border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-200 truncate">
                        {meta.webhookUrl}
                      </code>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        icon={<Copy className="w-4 h-4" />}
                        onClick={() => copyToClipboard(meta.webhookUrl)}
                      >
                        Copiar
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        icon={<RefreshCw className="w-4 h-4" />}
                        onClick={handleRegenerateSecret}
                        title="Regenerar segredo"
                      />
                    </div>
                  </div>
                )}

                {(formData.inboundMode === 'imap' || formData.inboundMode === 'both') && (
                  <div className="space-y-4 pt-2 border-t border-gray-200 dark:border-gray-700">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <Input
                        label="Host IMAP"
                        name="imapHost"
                        value={formData.imapHost}
                        onChange={handleChange}
                        placeholder="imap.titan.email"
                      />
                      <Input
                        label="Porta IMAP"
                        name="imapPort"
                        type="number"
                        value={formData.imapPort}
                        onChange={handleChange}
                      />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <Input
                        label="Utilizador IMAP"
                        name="imapUser"
                        value={formData.imapUser}
                        onChange={handleChange}
                        placeholder="suporte@suaempresa.com"
                      />
                      <Input
                        label={
                          meta.hasImapPassword
                            ? 'Senha IMAP (✓ guardada — vazio para manter)'
                            : 'Senha IMAP'
                        }
                        name="imapPassword"
                        type="password"
                        value={formData.imapPassword}
                        onChange={handleChange}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <label className="inline-flex items-center gap-2 cursor-pointer text-sm text-gray-700 dark:text-gray-300">
                        <input
                          type="checkbox"
                          name="imapTls"
                          checked={formData.imapTls}
                          onChange={handleChange}
                          className="w-4 h-4 text-indigo-600 rounded"
                        />
                        Usar SSL/TLS (porta 993)
                      </label>
                      {testImapConnection && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          icon={<ShieldCheck className="w-4 h-4" />}
                          loading={testingImap}
                          onClick={handleTestImap}
                        >
                          Testar Conexão IMAP
                        </Button>
                      )}
                    </div>
                    {imapTestStatus && (
                      <div
                        className={`p-2.5 rounded-lg text-xs flex items-center gap-2 ${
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
                      className="w-4 h-4 text-indigo-600 rounded"
                    />
                    Auto-resposta ao criar ticket
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer text-sm text-gray-700 dark:text-gray-300">
                    <input
                      type="checkbox"
                      name="autoReopenOnReply"
                      checked={formData.autoReopenOnReply}
                      onChange={handleChange}
                      className="w-4 h-4 text-indigo-600 rounded"
                    />
                    Reabrir ticket resolvido ao receber resposta
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer text-sm text-gray-700 dark:text-gray-300">
                    <input
                      type="checkbox"
                      name="ccAsWatchers"
                      checked={formData.ccAsWatchers}
                      onChange={handleChange}
                      className="w-4 h-4 text-indigo-600 rounded"
                    />
                    Adicionar CC como Watchers
                  </label>
                </div>
              </div>
            </Card>

            {/* Endereços da Estrutura Organizacional (para Tenants) */}
            {!isProvider && meta.organizationalAddresses.length > 0 && (
              <Card>
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">
                  Endereços de Roteamento por Estrutura Organizacional
                </h2>
                <div className="divide-y divide-gray-200 dark:divide-gray-700">
                  {meta.organizationalAddresses.map((unit) => (
                    <div key={`${unit.type}-${unit.id}`} className="py-2.5 flex items-center justify-between text-sm">
                      <div>
                        <span className="inline-block px-2 py-0.5 text-xs font-medium rounded bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 mr-2">
                          {unit.typeLabel}
                        </span>
                        <span className="font-medium text-gray-900 dark:text-gray-100">{unit.name}</span>
                      </div>
                      <code className="text-xs text-gray-600 dark:text-gray-300">{unit.email}</code>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </div>

          {/* Painel Lateral: Guardar + Teste Real + Estado */}
          <div className="space-y-6">
            <Card>
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-3 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                Estado da Configuração
              </h2>
              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-gray-600 dark:text-gray-400">Credenciais</span>
                  <span
                    className={`font-medium ${
                      !usingOwnServer
                        ? 'text-blue-600 dark:text-blue-400'
                        : meta.isConfigured
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {!usingOwnServer
                      ? 'Padrão do Backoffice'
                      : meta.isConfigured
                        ? 'Configurado'
                        : 'Incompleto'}
                  </span>
                </div>
                {meta.lastVerifiedAt && (
                  <div className="flex items-start gap-2 p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 text-emerald-800 dark:text-emerald-300 text-xs">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Último envio verificado em {new Date(meta.lastVerifiedAt).toLocaleString('pt-PT')}
                    </span>
                  </div>
                )}
                {meta.lastError && (
                  <div className="flex items-start gap-2 p-2.5 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-800 dark:text-red-300 text-xs">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>Último erro: {meta.lastError}</span>
                  </div>
                )}
              </div>

              <div className="mt-5">
                <Button
                  type="submit"
                  className="w-full"
                  icon={<Save className="w-4 h-4" />}
                  loading={saving}
                >
                  Guardar Configurações
                </Button>
              </div>
            </Card>

            <Card>
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
                Testar Envio Real
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
                Guarde primeiro as alterações acima e envie um email de teste real para confirmar a entrega.
              </p>
              <div className="space-y-3">
                <Input
                  label="Email de Destino"
                  type="email"
                  value={testEmailAddress}
                  onChange={(e) => setTestEmailAddress(e.target.value)}
                  placeholder="teste@exemplo.com"
                />
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full"
                  icon={<Send className="w-4 h-4" />}
                  onClick={handleTest}
                  loading={testing}
                >
                  Enviar Email de Teste
                </Button>
              </div>
            </Card>
          </div>
        </div>
      </form>
      )}
    </div>
  );
};

export default EmailConfigForm;
