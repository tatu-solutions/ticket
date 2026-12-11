import { expect } from 'chai';
import debugRoutes from '../../src/routes/debugRoutes.js';
import debugUserRoutes from '../../src/routes/debugUserRoutes.js';
import fixTicketsRoutes from '../../src/routes/fixTicketsRoutes.js';
import emailTestRoutes from '../../src/routes/emailTest.js';

const getRouteMiddlewareCount = (router, path, method) => {
  const layer = router.stack.find(
    (entry) => entry.route && entry.route.path === path && entry.route.methods[method]
  );
  return layer ? layer.route.stack.length : 0;
};

describe('Security - Admin & Debug Route Guards', () => {
  it('protege GET /debug/tickets com autenticação e autorização', () => {
    // authenticate + authorize + handler >= 3 layers
    expect(getRouteMiddlewareCount(debugRoutes, '/debug/tickets', 'get')).to.be.at.least(3);
  });

  it('protege GET /debug/client-user/:email com autenticação e autorização', () => {
    expect(
      getRouteMiddlewareCount(debugUserRoutes, '/debug/client-user/:email', 'get')
    ).to.be.at.least(3);
  });

  it('protege POST /fix-tickets-clientid e GET /check-legacy-fields com autenticação e autorização', () => {
    expect(
      getRouteMiddlewareCount(fixTicketsRoutes, '/fix-tickets-clientid', 'post')
    ).to.be.at.least(3);
    expect(
      getRouteMiddlewareCount(fixTicketsRoutes, '/check-legacy-fields', 'get')
    ).to.be.at.least(3);
  });

  it('protege GET /test-email com autenticação e autorização', () => {
    expect(getRouteMiddlewareCount(emailTestRoutes, '/test-email', 'get')).to.be.at.least(3);
  });
});
