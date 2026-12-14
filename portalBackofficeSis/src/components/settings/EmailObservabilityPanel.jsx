import { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  XCircle,
  CheckCircle2,
  RefreshCw,
  RotateCw,
  ArrowUpRight,
  ArrowDownLeft,
  Globe,
  Search,
  Trash2,
} from 'lucide-react';
import Card from '../common/Card';
import Button from '../common/Button';
import { showSuccess, showError } from '../../utils/alerts';

const STATUS_BADGES = {
  sent: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
  received: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
  failed: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300',
  cancelled: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300',
  ignored: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300',
  rejected: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
};

const DNS_BADGES = {
  ok: { icon: CheckCircle2, cls: 'text-emerald-600 dark:text-emerald-400', label: 'OK' },
  warning: { icon: AlertTriangle, cls: 'text-amber-600 dark:text-amber-400', label: 'Atenção' },
  missing: { icon: XCircle, cls: 'text-red-600 dark:text-red-400', label: 'Em falta' },
};

const EmailObservabilityPanel = ({ defaultDomain = '', checkDns, loadLogs, retryLog, purgeQueue }) => {
  const [domainInput, setDomainInput] = useState(defaultDomain);
  const [checkingDns, setCheckingDns] = useState(false);
  const [dnsResult, setDnsResult] = useState(null);

  const [loadingLogs, setLoadingLogs] = useState(true);
  const [retryingId, setRetryingId] = useState(null);
  const [purgingQueue, setPurgingQueue] = useState(false);
  const [logs, setLogs] = useState([]);
  const [summary, setSummary] = useState({ total: 0, sent: 0, failed: 0, received: 0, ignored: 0 });
  const [direction, setDirection] = useState('all');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (defaultDomain && !domainInput) {
      setDomainInput(defaultDomain);
    }
  }, [defaultDomain, domainInput]);

  const fetchLogs = useCallback(async () => {
    if (!loadLogs) return;
    try {
      setLoadingLogs(true);
      const data = await loadLogs({ direction, status, search, limit: 30 });
      setLogs(data.logs || []);
      setSummary(data.summary || { total: 0, sent: 0, failed: 0, received: 0, ignored: 0 });
    } catch (error) {
      showError(error?.response?.data?.error || 'Erro ao carregar histórico de emails');
    } finally {
      setLoadingLogs(false);
    }
  }, [loadLogs, direction, status, search]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleCheckDns = async () => {
    if (!checkDns) return;
    try {
      setCheckingDns(true);
      const data = await checkDns(domainInput.trim() || undefined);
      setDnsResult(data.diagnostics);
      showSuccess(`Diagnóstico DNS concluído (${data.diagnostics?.score ?? 0}%)`);
    } catch (error) {
      showError(error?.response?.data?.error || 'Erro ao verificar DNS');
    } finally {
      setCheckingDns(false);
    }
  };

  const handleRetry = async (logId) => {
    if (!retryLog) return;
    try {
      setRetryingId(logId);
      const data = await retryLog(logId);
      if (data.success) {
        showSuccess('Email reenviado com sucesso!');
      } else {
        showError(data.error || 'Falha ao reenviar email');
      }
      await fetchLogs();
    } catch (error) {
      showError(error?.response?.data?.error || 'Falha ao reenviar email');
      await fetchLogs();
    } finally {
      setRetryingId(null);
    }
  };

  const handlePurgeQueue = async () => {
    if (!purgeQueue) return;
    if (!window.confirm('Cancelar todos os emails falhados pendentes na fila de reenvio automático?')) return;
    try {
      setPurgingQueue(true);
      const data = await purgeQueue();
      showSuccess(data.message || 'Fila de reenvio limpa com sucesso!');
      await fetchLogs();
    } catch (error) {
      showError(error?.response?.data?.error || 'Falha ao limpar fila de reenvio');
    } finally {
      setPurgingQueue(false);
    }
  };

  return (
    <div className="space-y-6">
      {checkDns && (
        <Card>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
            <div>
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                <Globe className="w-5 h-5 text-indigo-600" />
                Diagnóstico DNS (SPF / DKIM / DMARC / MX)
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Verifique se o domínio de envio está autenticado no DNS para garantir máxima entregabilidade.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={domainInput}
                onChange={(e) => setDomainInput(e.target.value)}
                placeholder="ex: tatusolutions.com"
                className="px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 w-48"
              />
              <Button
                type="button"
                variant="primary"
                icon={<ShieldCheck className="w-4 h-4" />}
                loading={checkingDns}
                onClick={handleCheckDns}
              >
                Verificar DNS
              </Button>
            </div>
          </div>

          {dnsResult && (
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 rounded-lg bg-gray-50 dark:bg-gray-800/70 border border-gray-200 dark:border-gray-700 text-sm">
                <span className="font-medium text-gray-800 dark:text-gray-200">
                  Domínio: <code>{dnsResult.domain}</code>
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                    dnsResult.overallStatus === 'healthy'
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                      : dnsResult.overallStatus === 'warning'
                        ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                        : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300'
                  }`}
                >
                  Pontuação: {dnsResult.score}%
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {['spf', 'dkim', 'dmarc', 'mx'].map((key) => {
                  const item = dnsResult.checks?.[key];
                  if (!item) return null;
                  const badge = DNS_BADGES[item.status] || DNS_BADGES.missing;
                  const Icon = badge.icon;

                  const handlePurgeQueue = async () => {
    if (!purgeQueue) return;
    if (!window.confirm('Cancelar todos os emails falhados pendentes na fila de reenvio automático?')) return;
    try {
      setPurgingQueue(true);
      const data = await purgeQueue();
      showSuccess(data.message || 'Fila de reenvio limpa com sucesso!');
      await fetchLogs();
    } catch (error) {
      showError(error?.response?.data?.error || 'Falha ao limpar fila de reenvio');
    } finally {
      setPurgingQueue(false);
    }
  };

  return (
                    <div
                      key={key}
                      className="p-3.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/30 space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs uppercase text-gray-800 dark:text-gray-200">
                          {key}
                        </span>
                        <span className={`inline-flex items-center gap-1 text-xs font-semibold ${badge.cls}`}>
                          <Icon className="w-3.5 h-3.5" />
                          {badge.label}
                        </span>
                      </div>
                      <p className="text-xs text-gray-600 dark:text-gray-300">{item.message}</p>
                      {item.record && (
                        <code className="block text-[11px] bg-white dark:bg-gray-800 p-1.5 rounded border border-gray-200 dark:border-gray-700 break-all text-gray-700 dark:text-gray-300">
                          {item.record}
                        </code>
                      )}
                      {item.recommendation && (
                        <p className="text-[11px] text-amber-700 dark:text-amber-300">
                          💡 {item.recommendation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Card>
      )}

      {loadLogs && (
        <Card>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
            <div>
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                Histórico de Envios & Receções
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Enviados: <strong>{summary.sent}</strong> • Recebidos: <strong>{summary.received}</strong> • Falhados: <strong className="text-red-600 dark:text-red-400">{summary.failed}</strong> • Ignorados/Rejeitados: <strong>{summary.ignored}</strong>
              </p>
            </div>
            <div className="flex items-center gap-2">
              {purgeQueue && summary.failed > 0 && (
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  icon={<Trash2 className="w-3.5 h-3.5" />}
                  loading={purgingQueue}
                  onClick={handlePurgeQueue}
                >
                  Limpar Fila ({summary.failed})
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                icon={<RefreshCw className={`w-3.5 h-3.5 ${loadingLogs ? 'animate-spin' : ''}`} />}
                onClick={fetchLogs}
              >
                Atualizar
              </Button>
            </div>
          </div>

          <div className="flex flex-col md:flex-row gap-2.5 mb-4">
            <select
              value={direction}
              onChange={(e) => setDirection(e.target.value)}
              className="px-3 py-1.5 text-xs border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
            >
              <option value="all">Todas as direções</option>
              <option value="outbound">Enviados (Outbound)</option>
              <option value="inbound">Recebidos (Inbound)</option>
            </select>

            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="px-3 py-1.5 text-xs border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
            >
              <option value="all">Todos os estados</option>
              <option value="sent">Enviado</option>
              <option value="received">Recebido</option>
              <option value="failed">Falhado</option>
              <option value="ignored">Ignorado</option>
              <option value="rejected">Rejeitado</option>
            </select>

            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Pesquisar email, assunto ou #ticket..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
              />
            </div>
          </div>

          {logs.length === 0 ? (
            <p className="text-center text-sm text-gray-500 dark:text-gray-400 py-8">
              Nenhum registo de email encontrado.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400">
                    <th className="py-2 pr-3">Data</th>
                    <th className="py-2 pr-3">Direção</th>
                    <th className="py-2 pr-3">De / Para</th>
                    <th className="py-2 pr-3">Assunto / Ticket</th>
                    <th className="py-2 pr-3">Estado</th>
                    <th className="py-2 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/60">
                      <td className="py-2.5 pr-3 whitespace-nowrap text-gray-600 dark:text-gray-300">
                        {new Date(log.createdAt).toLocaleString('pt-PT')}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        {log.direction === 'outbound' ? (
                          <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-medium">
                            <ArrowUpRight className="w-3.5 h-3.5" />
                            {log.provider || 'outbound'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-teal-600 dark:text-teal-400 font-medium">
                            <ArrowDownLeft className="w-3.5 h-3.5" />
                            {log.provider || 'inbound'}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 max-w-[200px] truncate text-gray-800 dark:text-gray-200">
                        {log.direction === 'outbound' ? log.toEmail : log.fromEmail}
                      </td>
                      <td className="py-2.5 pr-3 max-w-[260px]">
                        <div className="truncate font-medium text-gray-900 dark:text-gray-100">
                          {log.subject || '(sem assunto)'}
                        </div>
                        {log.ticketNumber && (
                          <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-mono">
                            #{log.ticketNumber}
                          </span>
                        )}
                        {log.errorMessage && (
                          <div className="text-[11px] text-red-600 dark:text-red-400 truncate" title={log.errorMessage}>
                            {log.errorMessage}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            STATUS_BADGES[log.status] || STATUS_BADGES.ignored
                          }`}
                        >
                          {log.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        {log.canRetry && retryLog && (
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            loading={retryingId === log.id}
                            icon={<RotateCw className="w-3 h-3" />}
                            onClick={() => handleRetry(log.id)}
                          >
                            Reenviar
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
};

export default EmailObservabilityPanel;
