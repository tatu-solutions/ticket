import { useCallback } from 'react';
import EmailConfigForm from '../../components/settings/EmailConfigForm';
import dashboardService from '../../services/dashboardService';

const EmailSettings = () => {
  const loadConfig = useCallback(() => dashboardService.getEmailSettings(), []);
  const saveConfig = useCallback((data) => dashboardService.updateEmailSettings(data), []);
  const sendTestEmail = useCallback((email) => dashboardService.testEmail(email), []);

  return (
    <EmailConfigForm
      isProvider
      title="Configurações de Email (Backoffice / Provider)"
      subtitle="Configure o servidor de envio (Resend, Brevo ou SMTP) e receção da plataforma sem depender do .env"
      loadConfig={loadConfig}
      saveConfig={saveConfig}
      sendTestEmail={sendTestEmail}
    />
  );
};

export default EmailSettings;
