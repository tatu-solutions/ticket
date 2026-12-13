import { expect } from 'chai';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { submitAuthenticatedCsat } from '../../src/modules/settings/csatController.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Wave 5 (Authenticated Client CSAT)', () => {
  it('rejects ratings outside 1..5 with HTTP 400', async () => {
    for (const badRating of [0, 6, -1, 'abc', undefined]) {
      let status = 200;
      let body = null;
      await submitAuthenticatedCsat(
        { params: { ticketId: 't-1' }, body: { rating: badRating }, user: { id: 'u-1', organizationId: 'o-1' } },
        {
          status(code) { status = code; return this; },
          json(payload) { body = payload; return this; }
        },
        () => {}
      );
      expect(status).to.equal(400);
      expect(body.success).to.equal(false);
    }
  });

  it('registers POST /tickets/:ticketId/csat in backend routes', () => {
    const routes = fs.readFileSync(path.resolve(__dirname, '../../src/routes/index.js'), 'utf8');
    expect(routes).to.include("router.post('/tickets/:ticketId/csat'");
  });
});
