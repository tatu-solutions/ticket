import { describe, it, expect } from 'vitest';
import {
  DEFAULT_API_URL,
  DEFAULT_BACKEND_ORIGIN,
  getApiBaseUrl,
  getBackendOrigin,
} from '../src/utils/urlConfig';

describe('urlConfig', () => {
  describe('getBackendOrigin', () => {
    it('usa a porta padrão 4003 quando nenhuma URL é fornecida', () => {
      expect(getBackendOrigin()).toBe(DEFAULT_BACKEND_ORIGIN);
      expect(getBackendOrigin('')).toBe('http://localhost:4003');
    });

    it('remove o sufixo /api para evitar erro de namespace no Socket.IO e /uploads', () => {
      expect(getBackendOrigin('http://localhost:4003/api')).toBe('http://localhost:4003');
      expect(getBackendOrigin('http://localhost:4003/api/')).toBe('http://localhost:4003');
      expect(getBackendOrigin('https://tdesk-backend.tatusolutions.com/api')).toBe(
        'https://tdesk-backend.tatusolutions.com'
      );
    });

    it('mantém URLs que já não têm o sufixo /api e remove barra final', () => {
      expect(getBackendOrigin('https://tdesk-backend.tatusolutions.com/')).toBe(
        'https://tdesk-backend.tatusolutions.com'
      );
    });
  });

  describe('getApiBaseUrl', () => {
    it('retorna o fallback padrão na porta 4003 quando VITE_API_URL está vazio', () => {
      expect(getApiBaseUrl()).toBe(DEFAULT_API_URL);
      expect(getApiBaseUrl('   ')).toBe('http://localhost:4003/api');
    });

    it('preserva a URL configurada quando fornecida', () => {
      expect(getApiBaseUrl('https://tdesk-backend.tatusolutions.com/api')).toBe(
        'https://tdesk-backend.tatusolutions.com/api'
      );
    });
  });
});
