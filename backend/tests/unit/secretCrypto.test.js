import { expect } from 'chai';
import {
  encryptSecret,
  decryptSecret,
  maskSecret,
  generateWebhookSecret,
} from '../../src/utils/secretCrypto.js';

describe('Secret Crypto (AES-256-GCM)', () => {
  const seed = 'unit-test-encryption-seed-123';

  it('encripta e desencripta segredos de forma reversível sem armazenar texto claro', () => {
    const plain = 're_live_superSecretApiKey12345';
    const encrypted = encryptSecret(plain, seed);

    expect(encrypted).to.be.a('string');
    expect(encrypted.startsWith('enc:v1:')).to.equal(true);
    expect(encrypted).to.not.include(plain);
    expect(decryptSecret(encrypted, seed)).to.equal(plain);
  });

  it('mantém compatibilidade com valores legados não encriptados e strings vazias', () => {
    expect(encryptSecret('', seed)).to.equal('');
    expect(decryptSecret('', seed)).to.equal('');
    expect(decryptSecret('legacy-plain-password', seed)).to.equal('legacy-plain-password');
  });

  it('mascara segredos sem expor o valor completo', () => {
    const encrypted = encryptSecret('re_live_9876543210abcd', seed);
    const masked = maskSecret(encrypted, seed);

    expect(masked).to.equal('re_••••••abcd');
    expect(masked).to.not.include('9876543210');
  });

  it('gera webhook secrets hexadecimais aleatórios de 48 caracteres', () => {
    const s1 = generateWebhookSecret();
    const s2 = generateWebhookSecret();

    expect(s1).to.have.lengthOf(48);
    expect(s1).to.not.equal(s2);
  });
});
