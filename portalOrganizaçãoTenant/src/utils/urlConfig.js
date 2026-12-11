export const DEFAULT_BACKEND_ORIGIN = 'http://localhost:4003';
export const DEFAULT_API_URL = `${DEFAULT_BACKEND_ORIGIN}/api`;

/**
 * Normaliza a URL base do backend (sem sufixo `/api`) para conexões Socket.IO e ficheiros estáticos (`/uploads`).
 * @param {string} [apiUrl]
 * @returns {string}
 */
export const getBackendOrigin = (apiUrl) => {
  const raw = (apiUrl || DEFAULT_BACKEND_ORIGIN).trim();
  if (!raw) {
    return DEFAULT_BACKEND_ORIGIN;
  }
  return raw.replace(/\/api\/?$/i, '').replace(/\/+$/, '');
};

/**
 * Resolve a URL da API garantindo fallback consistente para a porta padrão do backend (4003).
 * @param {string} [apiUrl]
 * @returns {string}
 */
export const getApiBaseUrl = (apiUrl) => {
  const raw = (apiUrl || '').trim();
  return raw || DEFAULT_API_URL;
};
