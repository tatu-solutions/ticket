import { useCallback } from 'react';
import EmailConfigForm from '../../components/settings/EmailConfigForm';
import dashboardService from '../../services/dashboardService';

const EmailSettings = () => {
  const loadConfig = useCallback(() => dashboardService.getEmailSettings(), []);
  const saveConfig = useCallback((data) => dashboardService.updateEmailSettings(data), []);
  const sendTestEmail = useCallback((email) => dashboardService.testEmail(email), []);
  const testImapConnection = useCallback((payload) => dashboardService.testImap(payload), []);
  const checkDns = useCallback((domain) => dashboardService.checkEmailDns(domain), []);
  const loadLogs = useCallback((params) => dashboardService.getEmailLogs(params), []);
  const retryLog = useCallback((logId) => dashboardService.retryEmailLog(logId), []);

  return (
    <EmailConfigForm
      isProvider
      title="Configurações de Email (Backoffice / Provider)"
      subtitle="Configure o servidor de envio (Resend, Brevo ou SMTP), receção (IMAP ou Webhook), diagnóstico DNS e histórico da plataforma sem depender do .env"
      loadConfig={loadConfig}
      saveConfig={saveConfig}
      sendTestEmail={sendTestEmail}
      testImapConnection={testImapConnection}
      checkDns={checkDns}
      loadLogs={loadLogs}
      retryLog={retryLog}
    />
  );
};

export default EmailSettings;
