import { expect } from 'chai';
import { getSmtpConfig, getTransporter, resetTransporterCache } from '../../src/config/email.js';

describe('SMTP Email Configuration', () => {
  afterEach(() => {
    resetTransporterCache();
  });
  it('define timeouts padrão seguros para evitar 504 Gateway Timeout no Nginx', () => {
    const config = getSmtpConfig({});

    expect(config.connectionTimeout).to.equal(10000);
    expect(config.greetingTimeout).to.equal(10000);
    expect(config.socketTimeout).to.equal(15000);
    expect(config.port).to.equal(587);
    expect(config.secure).to.equal(false);
  });

  it('ativa secure automaticamente quando a porta é 465 e SMTP_SECURE não foi definido', () => {
    const config = getSmtpConfig({
      SMTP_HOST: 'smtp.titan.email',
      SMTP_PORT: '465',
      SMTP_USER: 'noreply@example.com',
      SMTP_PASS: 'secret'
    });

    expect(config.host).to.equal('smtp.titan.email');
    expect(config.port).to.equal(465);
    expect(config.secure).to.equal(true);
  });

  it('permite sobrescrever timeouts via variáveis de ambiente', () => {
    const config = getSmtpConfig({
      SMTP_CONNECTION_TIMEOUT_MS: '5000',
      SMTP_GREETING_TIMEOUT_MS: '6000',
      SMTP_SOCKET_TIMEOUT_MS: '8000'
    });

    expect(config.connectionTimeout).to.equal(5000);
    expect(config.greetingTimeout).to.equal(6000);
    expect(config.socketTimeout).to.equal(8000);
  });

  it('inicializa o transporter sob demanda quando credenciais SMTP são carregadas após o import', () => {
    expect(getTransporter({ NODE_ENV: 'test' })).to.equal(null);

    const t = getTransporter({
      NODE_ENV: 'test',
      SMTP_HOST: 'smtp.titan.email',
      SMTP_PORT: '465',
      SMTP_SECURE: 'true',
      SMTP_USER: 'noreply@example.com',
      SMTP_PASS: 'secret'
    });

    expect(t).to.be.an('object');
    expect(t.sendMail).to.be.a('function');
  });
});
