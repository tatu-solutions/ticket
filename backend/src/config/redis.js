import { createClient } from 'redis';
import 'dotenv/config';

const rawHost = (process.env.REDIS_HOST || '127.0.0.1').trim();
// Evitar resolução IPv6 (::1) quando 'localhost' é usado em VPS com Redis apenas em IPv4
const redisHost = rawHost === 'localhost' ? '127.0.0.1' : rawHost;
const redisPort = parseInt(process.env.REDIS_PORT, 10) || 6379;

let lastErrorLogAt = 0;

const redisClient = createClient({
  socket: {
    host: redisHost,
    port: redisPort,
    reconnectStrategy: (retries) => {
      // Backoff progressivo até 30s para não sobrecarregar CPU/logs quando Redis está offline
      return Math.min(retries * 1000, 30000);
    },
  },
});

redisClient.on('error', (err) => {
  const now = Date.now();
  // Limitar logs repetitivos de erro Redis a 1 vez por minuto
  if (now - lastErrorLogAt >= 60000) {
    lastErrorLogAt = now;
    console.error(`❌ Erro no Redis (${redisHost}:${redisPort}):`, err.message || err.code || err);
  }
});

redisClient.on('connect', () => {
  lastErrorLogAt = 0;
  console.log(`✅ Redis conectado com sucesso (${redisHost}:${redisPort})`);
});

export const connectRedis = async () => {
  if (!redisClient.isOpen) {
    await redisClient.connect();
  }
};

export default redisClient;
