import crypto from 'crypto';

const PREFIX = 'enc:v1:';
const ALGORITHM = 'aes-256-gcm';

const getEncryptionKey = (secretSeed) => {
  const seed =
    secretSeed ||
    process.env.EMAIL_ENCRYPTION_KEY ||
    process.env.JWT_SECRET ||
    'tdesk-default-dev-encryption-key-change-me';
  return crypto.createHash('sha256').update(String(seed)).digest();
};

/**
 * Encripta um segredo (password SMTP/IMAP ou API Key) com AES-256-GCM.
 * Retorna string vazia se o valor estiver vazio.
 */
export const encryptSecret = (plainText, secretSeed) => {
  if (plainText === undefined || plainText === null || plainText === '') {
    return '';
  }

  const str = String(plainText);
  if (str.startsWith(PREFIX)) {
    return str;
  }

  const key = getEncryptionKey(secretSeed);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([cipher.update(str, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${PREFIX}${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
};

/**
 * Desencripta um segredo encriptado por encryptSecret.
 * Mantém compatibilidade com valores legados em texto claro.
 */
export const decryptSecret = (storedValue, secretSeed) => {
  if (storedValue === undefined || storedValue === null || storedValue === '') {
    return '';
  }

  const str = String(storedValue);
  if (!str.startsWith(PREFIX)) {
    return str;
  }

  const payload = str.slice(PREFIX.length);
  const parts = payload.split(':');
  if (parts.length !== 3) {
    return '';
  }

  const [ivHex, tagHex, dataHex] = parts;
  const key = getEncryptionKey(secretSeed);
  const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);

  return decrypted.toString('utf8');
};

/**
 * Mascara um segredo para apresentação segura na UI (nunca expõe o valor real).
 */
export const maskSecret = (plainOrEncrypted, secretSeed) => {
  if (!plainOrEncrypted) return '';
  let raw = '';
  try {
    raw = decryptSecret(plainOrEncrypted, secretSeed);
  } catch {
    return '••••••••';
  }
  if (!raw) return '';
  if (raw.length <= 6) return '••••••••';
  return `${raw.slice(0, 3)}••••••${raw.slice(-4)}`;
};

export const generateWebhookSecret = () => crypto.randomBytes(24).toString('hex');

export default {
  encryptSecret,
  decryptSecret,
  maskSecret,
  generateWebhookSecret,
};
