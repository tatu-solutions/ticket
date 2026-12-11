import { expect } from 'chai';
import { corsOptions, socketCorsOptions } from '../../src/config/cors.js';

describe('CORS Configuration', () => {
  it('permite requisições sem cabeçalho Origin (ferramentas locais / health checks)', (done) => {
    corsOptions.origin(undefined, (err, allowed) => {
      expect(err).to.be.null;
      expect(allowed).to.be.true;
      done();
    });
  });

  it('exporta socketCorsOptions com credentials habilitado', () => {
    expect(socketCorsOptions).to.be.an('object');
    expect(socketCorsOptions.credentials).to.equal(true);
    expect(socketCorsOptions.origin).to.satisfy(
      (val) => val === '*' || Array.isArray(val)
    );
  });
});
