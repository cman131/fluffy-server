const request = require('supertest');

process.env.MONGODB_URI = 'mongodb://test';
process.env.SMTP_USER = 'test@example.com';
process.env.SMTP_PASS = 'not-a-real-password';
process.env.SITE_BASE_URL = 'http://localhost:3000';

const mockSendMails = jest.fn(() => Promise.resolve({ sent: 0, failed: 0 }));
jest.mock('../../services/mailer', () => ({
  sendMails: (...args) => mockSendMails(...args)
}));

jest.mock('mongodb', () => {
  const actual = jest.requireActual('mongodb');
  return {
    ...actual,
    MongoClient: { connect: jest.fn() }
  };
});

const { MongoClient } = require('mongodb');
const app = require('../../app');

const PARTICIPANT_ID = '507f1f77bcf86cd799439011';
const DUPLICATE_KEY_ERROR = Object.assign(new Error('E11000 duplicate key error'), { code: 11000 });

/**
 * Builds a fake Mongo client. `data` maps collection name to an object with
 * optional `docs` (find results), `count`, and `findError`.
 */
function buildFakeClient(data = {}) {
  const calls = { find: [], insertOne: [], updateOne: [], countDocuments: [] };
  const collection = (name) => {
    const cfg = data[name] || {};
    return {
      find: (query) => {
        calls.find.push({ name, query });
        return {
          toArray: () => (cfg.findError ? Promise.reject(cfg.findError) : Promise.resolve(cfg.docs || []))
        };
      },
      countDocuments: (query) => {
        calls.countDocuments.push({ name, query });
        if (cfg.countError) {
          return Promise.reject(cfg.countError);
        }
        return Promise.resolve(cfg.count === undefined ? 0 : cfg.count);
      },
      insertOne: (doc) => {
        calls.insertOne.push({ name, doc });
        return cfg.insertError ? Promise.reject(cfg.insertError) : Promise.resolve({ insertedId: 'x' });
      },
      createIndex: () => Promise.resolve('index'),
      updateOne: (filter, update) => {
        calls.updateOne.push({ name, filter, update });
        return Promise.resolve({
          modifiedCount: 1,
          matchedCount: cfg.matchedCount === undefined ? 1 : cfg.matchedCount
        });
      }
    };
  };
  const client = {
    db: () => ({ collection }),
    close: jest.fn().mockResolvedValue(undefined)
  };
  return { client, calls };
}

function connectSucceeds(data) {
  const fake = buildFakeClient(data);
  MongoClient.connect.mockResolvedValue(fake.client);
  return fake;
}

function connectFails() {
  MongoClient.connect.mockRejectedValue(new Error('connect ECONNREFUSED'));
}

describe('routes/index', () => {
  let logSpy;

  beforeEach(() => {
    mockSendMails.mockClear();
    MongoClient.connect.mockReset();
    logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    logSpy.mockRestore();
  });

  describe('when the database connection fails', () => {
    beforeEach(() => {
      connectFails();
    });

    const postCases = [
      ['/createevent', { code: 'ABC', name: 'Party', passwd: 'secret' }],
      ['/message-santa', { email: 'a@b.com', messagebody: 'hi', code: 'ABC' }],
      ['/message-participant', { recipient: 'Sam', messagebody: 'hi', code: 'ABC' }],
      ['/update-registration', {
        email: 'a@b.com', name: 'A', address: '1 St', code: 'ABC', participant_id: PARTICIPANT_ID
      }],
      ['/register', { email: 'a@b.com', name: 'A', address: '1 St', code: 'ABC' }],
      ['/report-shipping', { email: 'a@b.com', recipient: 'Sam', code: 'ABC' }],
      ['/report-received', { email: 'a@b.com', code: 'ABC' }]
    ];

    it.each(postCases)('POST %s responds 500 instead of crashing', async (path, body) => {
      const res = await request(app).post(path).type('form').send(body);
      expect(res.status).toBe(500);
    });

    it('POST /createevent does not leak the password in a redirect', async () => {
      const res = await request(app)
        .post('/createevent')
        .type('form')
        .send({ code: 'ABC', name: 'Party', passwd: 'secret' });
      expect(res.headers.location || '').not.toContain('secret');
    });

    const getCases = [
      '/manage?code=ABC',
      '/update-registration?code=ABC&participant_id=' + PARTICIPANT_ID,
      '/event-participants-list/ABC',
      '/message-participant?code=ABC',
      '/report-shipping?code=ABC'
    ];

    it.each(getCases)('GET %s responds 500 instead of hanging', async (path) => {
      const res = await request(app).get(path);
      expect(res.status).toBe(500);
    });

    it('POST /start responds 500 instead of crashing', async () => {
      const res = await request(app)
        .post('/start?code=ABC')
        .type('form')
        .send({ passwd: 'secret' });
      expect(res.status).toBe(500);
    });
  });

  describe('when a handler throws after connecting', () => {
    it('closes the client and responds 500', async () => {
      const { client } = connectSucceeds();
      client.db = () => {
        throw new Error('db handle exploded');
      };
      const res = await request(app).get('/manage?code=ABC');
      expect(res.status).toBe(500);
      expect(client.close).toHaveBeenCalled();
    });
  });

  describe('when a query errors', () => {
    it('GET /update-registration responds 500', async () => {
      connectSucceeds({ events: { findError: new Error('boom') } });
      const res = await request(app).get('/update-registration?code=ABC&participant_id=' + PARTICIPANT_ID);
      expect(res.status).toBe(500);
    });

    it('GET /event-participants-list responds 500', async () => {
      connectSucceeds({ events: { findError: new Error('boom') } });
      const res = await request(app).get('/event-participants-list/ABC');
      expect(res.status).toBe(500);
    });

    it('GET /manage responds 500', async () => {
      connectSucceeds({ events: { findError: new Error('boom') } });
      const res = await request(app).get('/manage?code=ABC');
      expect(res.status).toBe(500);
    });
  });

  describe('GET /update-registration', () => {
    it('responds 400 when no code is supplied', async () => {
      const res = await request(app).get('/update-registration');
      expect(res.status).toBe(400);
    });

    it('responds 404 when the event does not exist', async () => {
      connectSucceeds({ events: { docs: [] } });
      const res = await request(app).get('/update-registration?code=ABC&participant_id=' + PARTICIPANT_ID);
      expect(res.status).toBe(404);
    });

    it('responds 404 when the participant does not exist', async () => {
      connectSucceeds({
        events: { docs: [{ name: 'Party', code: 'ABC' }] },
        participants: { docs: [] }
      });
      const res = await request(app).get('/update-registration?code=ABC&participant_id=' + PARTICIPANT_ID);
      expect(res.status).toBe(404);
    });

    it('responds 400 once the event has started', async () => {
      connectSucceeds({
        events: { docs: [{ name: 'Party', code: 'ABC', santaAssignments: [] }] },
        participants: { docs: [] }
      });
      const res = await request(app).get('/update-registration?code=ABC&participant_id=' + PARTICIPANT_ID);
      expect(res.status).toBe(400);
    });

    describe('rendered form', () => {
      const STORED_EMAIL = 'stored@example.com';

      async function renderForm(query = '') {
        connectSucceeds({
          events: { docs: [{ name: 'Party', code: 'ABC' }] },
          participants: {
            docs: [{
              _id: PARTICIPANT_ID,
              code: 'ABC',
              name: 'Pat',
              email: STORED_EMAIL,
              address: '1 Main St',
              spouse: 'spouse-1'
            }]
          }
        });
        return request(app).get('/update-registration?code=ABC&participant_id=' + PARTICIPANT_ID + query);
      }

      it('renders an enabled submit button labelled "Save changes"', async () => {
        const res = await renderForm();
        expect(res.status).toBe(200);
        expect(res.text).toMatch(/<input[^>]*type="submit"[^>]*value="Save changes"/);
        expect(res.text).not.toMatch(/<input[^>]*type="submit"[^>]*disabled/);
      });

      it('does not ship the custom enable/disable script', async () => {
        const res = await renderForm();
        expect(res.text).not.toContain('toggleButtonIfNeeded');
        expect(res.text).not.toContain('checkFormValidity');
      });

      it('echoes back the email the user typed after a failed submit', async () => {
        const res = await renderForm('&failure=true&message=Bad&email=typed%40example.com');
        expect(res.text).toMatch(/<input[^>]*name="email"[^>]*value="typed@example.com"/);
      });

      it('does not expose the stored email address', async () => {
        const res = await renderForm();
        expect(res.text).not.toContain(STORED_EMAIL);
      });

      it('submits the participant id as a hidden field rather than a visible input', async () => {
        const res = await renderForm();
        expect(res.text).toMatch(/<input[^>]*type="hidden"[^>]*name="participant_id"[^>]*value="507f1f77bcf86cd799439011"/);
        expect(res.text).not.toContain('>ID<');
      });

      it('passes the spouse id through a data attribute instead of a custom attribute', async () => {
        const res = await renderForm();
        expect(res.text).toContain('data-spouse-id="spouse-1"');
        expect(res.text).not.toContain('spouseId=');
      });

      it('shows the event code as static text and still submits it', async () => {
        const res = await renderForm();
        expect(res.text).toMatch(/<input[^>]*type="hidden"[^>]*name="code"[^>]*value="ABC"/);
        expect(res.text).toMatch(/<[^>]*class="static-value"[^>]*>ABC</);
      });
    });
  });

  describe('GET /event-participants-list/:code', () => {
    it('responds 404 for an invalid code', async () => {
      const res = await request(app).get('/event-participants-list/waytoolongcode');
      expect(res.status).toBe(404);
    });

    it('responds 404 when the event does not exist', async () => {
      connectSucceeds({ events: { docs: [] } });
      const res = await request(app).get('/event-participants-list/ABC');
      expect(res.status).toBe(404);
    });

    it('responds 200 with the participants when the event exists', async () => {
      connectSucceeds({
        events: { docs: [{ code: 'ABC' }] },
        participants: { docs: [{ name: 'Sam' }] }
      });
      const res = await request(app).get('/event-participants-list/ABC');
      expect(res.status).toBe(200);
      expect(res.body.items).toEqual([{ name: 'Sam' }]);
    });
  });

  describe('GET pages that list participants', () => {
    it('GET /report-shipping responds 404 when the event does not exist', async () => {
      connectSucceeds({ events: { docs: [] } });
      const res = await request(app).get('/report-shipping?code=ABC');
      expect(res.status).toBe(404);
    });
  });

  describe('POST /start', () => {
    it('responds 401 when the password is missing', async () => {
      const res = await request(app).post('/start?code=ABC');
      expect(res.status).toBe(401);
    });

    it('responds 401 when the code is invalid', async () => {
      const res = await request(app).post('/start?code=<script>abc').type('form').send({ passwd: 'x' });
      expect(res.status).toBe(401);
    });

    it('responds 401 when the event and password do not match', async () => {
      connectSucceeds({ events: { docs: [] } });
      const res = await request(app).post('/start?code=ABC').type('form').send({ passwd: 'wrong' });
      expect(res.status).toBe(401);
    });

    it('stores assignments with updateOne and redirects when the password matches', async () => {
      const { calls } = connectSucceeds({
        events: { docs: [{ code: 'ABC', name: 'Party', passwd: 'secret' }] },
        participants: {
          docs: [
            { _id: 'a', name: 'A', email: 'a@x.com', address: '1' },
            { _id: 'b', name: 'B', email: 'b@x.com', address: '2' },
            { _id: 'c', name: 'C', email: 'c@x.com', address: '3' }
          ]
        }
      });
      const res = await request(app).post('/start?code=ABC').type('form').send({ passwd: 'secret' });
      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/manage?code=ABC');
      await new Promise((resolve) => setImmediate(resolve));
      expect(calls.updateOne).toHaveLength(1);
      expect(calls.updateOne[0].filter).toEqual({ code: 'ABC' });
    });
  });

  describe('POST /edit-event', () => {
    const EVENT = { code: 'ABC', name: 'Party', description: 'Old', passwd: 'secret' };
    const validBody = { name: '  New Name ', description: ' New blurb ', passwd: 'secret' };

    function post(body, code = 'abc') {
      return request(app).post('/edit-event?code=' + code).type('form').send(body);
    }

    it('updates name and description and redirects without leaking form fields', async () => {
      const { calls } = connectSucceeds({ events: { docs: [EVENT], matchedCount: 1 } });
      const res = await post(validBody);
      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/manage?code=ABC&isedited=true');
      expect(res.headers.location).not.toContain('secret');
      expect(calls.updateOne).toEqual([{
        name: 'events',
        filter: { code: 'ABC', passwd: 'secret' },
        update: { $set: { name: 'New Name', description: 'New blurb' } }
      }]);
    });

    it('responds 400 and does not write when the name is empty', async () => {
      const { calls } = connectSucceeds({ events: { docs: [EVENT] }, participants: { docs: [] } });
      const res = await post({ ...validBody, name: '   ' });
      expect(res.status).toBe(400);
      expect(res.text).toContain('Event name is required');
      expect(calls.updateOne).toHaveLength(0);
    });

    it('responds 400 when the description is too long', async () => {
      const { calls } = connectSucceeds({ events: { docs: [EVENT] }, participants: { docs: [] } });
      const res = await post({ ...validBody, description: 'a'.repeat(1001) });
      expect(res.status).toBe(400);
      expect(calls.updateOne).toHaveLength(0);
    });

    it('responds 400 when the event code is invalid', async () => {
      const res = await post(validBody, '<script>abc');
      expect(res.status).toBe(400);
    });

    it('responds 401 when the password is missing', async () => {
      const { calls } = connectSucceeds({ events: { docs: [EVENT] }, participants: { docs: [] } });
      const res = await post({ name: 'New', description: 'x' });
      expect(res.status).toBe(401);
      expect(calls.updateOne).toHaveLength(0);
    });

    it('responds 401 with a failure banner and no password echo when the password is wrong', async () => {
      connectSucceeds({ events: { docs: [EVENT], matchedCount: 0, count: 1 }, participants: { docs: [] } });
      const res = await post({ ...validBody, passwd: 'wrong-guess' });
      expect(res.status).toBe(401);
      expect(res.text).toContain('Incorrect event password');
      expect(res.text).not.toContain('wrong-guess');
      expect(res.text).toContain('New Name');
    });

    it('responds 404 when the event does not exist', async () => {
      connectSucceeds({ events: { docs: [], matchedCount: 0, count: 0 } });
      const res = await post(validBody);
      expect(res.status).toBe(404);
    });

    it('responds 500 when the database fails', async () => {
      MongoClient.connect.mockRejectedValue(new Error('down'));
      const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
      const res = await post(validBody);
      logSpy.mockRestore();
      expect(res.status).toBe(500);
    });

    it('treats an injected operator object as a plain string password', async () => {
      const { calls } = connectSucceeds({ events: { docs: [EVENT], matchedCount: 0, count: 1 }, participants: { docs: [] } });
      await request(app).post('/edit-event?code=ABC').send({ name: 'N', passwd: { $ne: '' } });
      expect(typeof calls.updateOne[0].filter.passwd).toBe('string');
    });
  });

  describe('event code validation', () => {
    it('GET /create limits the code field to the server-side rules', async () => {
      const res = await request(app).get('/create');
      const tag = res.text.match(/<input[^>]*id="code"[^>]*>/)[0];
      expect(res.status).toBe(200);
      expect(tag).toContain('minlength="3"');
      expect(tag).toContain('maxlength="12"');
      expect(tag).toContain('pattern="\\w{3,12}"');
      expect(tag).toContain('title=');
    });

    it('POST /register rejects an unanchored code', async () => {
      const res = await request(app)
        .post('/register')
        .type('form')
        .send({ email: 'a@b.com', name: 'A', address: '1 St', code: '<script>abc' });
      expect(res.status).toBe(400);
      expect(res.text).toContain('Registration failed: Unrecognized event code.');
      expect(MongoClient.connect).not.toHaveBeenCalled();
    });
  });

  describe('POST /update-registration participant id', () => {
    const body = { email: 'a@b.com', name: 'A', address: '1 St', code: 'abc' };

    it.each(['not-an-id', '12charstring', ''])('responds 400 for the invalid id %p without connecting', async (id) => {
      const res = await request(app).post('/update-registration').type('form').send({ ...body, participant_id: id || 'x' });
      expect(res.status).toBe(400);
      expect(MongoClient.connect).not.toHaveBeenCalled();
    });

    it('queries with an ObjectId for a valid id', async () => {
      const { calls } = connectSucceeds({
        events: { docs: [{ code: 'ABC' }] },
        participants: { docs: [{ _id: PARTICIPANT_ID, email: 'a@b.com' }] }
      });
      await request(app).post('/update-registration').type('form').send({ ...body, participant_id: PARTICIPANT_ID });
      const query = calls.find.find((c) => c.name === 'participants').query;
      expect(query._id.toHexString()).toBe(PARTICIPANT_ID);
    });
  });

  describe('POST /update-registration failures', () => {
    const body = {
      email: 'typed@x.com', name: 'Typed Name', address: '1 St', interests: 'knitting',
      spouse: 'sp1', code: 'abc', participant_id: PARTICIPANT_ID
    };
    const eventDoc = { code: 'ABC', name: 'Party' };
    const stored = { _id: PARTICIPANT_ID, code: 'ABC', name: 'Old', email: 'stored@x.com' };

    function dialogOf(html) {
      const start = html.indexOf('<dialog id="edit-participant-dialog"');
      return html.slice(start, html.indexOf('</dialog>', start));
    }

    it('re-renders the manage page with the failure instead of redirecting when a field is missing', async () => {
      connectSucceeds({ events: { docs: [eventDoc], count: 1 }, participants: { docs: [stored] } });
      const res = await request(app).post('/update-registration').type('form').send({ ...body, name: '' });
      expect(res.status).toBe(400);
      expect(res.headers.location).toBeUndefined();
      const dialog = dialogOf(res.text);
      expect(dialog).toContain('data-reopen="true"');
      expect(dialog).toContain('Missing required fields.');
    });

    it('reports an invalid email address in the dialog with status 400', async () => {
      connectSucceeds({ events: { docs: [eventDoc], count: 1 }, participants: { docs: [stored] } });
      const res = await request(app).post('/update-registration').type('form').send({ ...body, email: 'nope' });
      expect(res.status).toBe(400);
      expect(dialogOf(res.text)).toContain('Invalid email address.');
    });

    it('reports an unrecognized participant email with status 401 and keeps what was typed', async () => {
      const { calls } = connectSucceeds({ events: { docs: [eventDoc], count: 1 }, participants: { docs: [stored] } });
      const res = await request(app).post('/update-registration').type('form').send(body);
      expect(res.status).toBe(401);
      const dialog = dialogOf(res.text);
      expect(dialog).toContain('Unrecognized participant email address.');
      expect(dialog).toContain('value="Typed Name"');
      expect(dialog).toContain('value="typed@x.com"');
      expect(dialog).toContain('knitting');
      expect(calls.updateOne).toHaveLength(0);
    });

    it('never puts the participant details in a redirect query string', async () => {
      connectSucceeds({ events: { docs: [eventDoc], count: 1 }, participants: { docs: [stored] } });
      const res = await request(app).post('/update-registration').type('form').send(body);
      expect(res.headers.location || '').not.toContain('Typed');
    });

    it('responds 404 when the event does not exist', async () => {
      connectSucceeds({ events: { docs: [], count: 0 } });
      const res = await request(app).post('/update-registration').type('form').send(body);
      expect(res.status).toBe(404);
    });

    it('responds 400 for an invalid event code without connecting', async () => {
      const res = await request(app).post('/update-registration').type('form').send({ ...body, code: '<x>' });
      expect(res.status).toBe(400);
      expect(MongoClient.connect).not.toHaveBeenCalled();
    });

    it('does not echo object-valued body fields back into the page', async () => {
      connectSucceeds({ events: { docs: [eventDoc], count: 1 }, participants: { docs: [stored] } });
      const res = await request(app).post('/update-registration').send({ ...body, name: { $ne: '' } });
      expect(res.status).toBe(400);
      expect(res.text).not.toContain('[object Object]');
    });
  });

  describe('POST /message-santa', () => {
    const santas = [
      { _id: 'a', name: 'Ann', email: 'ann@x.com' },
      { _id: 'b', name: 'Bob', email: 'bob@x.com' },
      { _id: 'c', name: 'Cat', email: 'cat@x.com' }
    ];
    const startedEvent = { code: 'ABC', name: 'Party', santaAssignments: santas };
    const body = { email: 'bob@x.com', messagebody: 'Typed message', code: 'abc' };
    const post = (payload) => request(app).post('/message-santa').type('form').send(payload);

    function dialogOf(html, id) {
      const start = html.indexOf('<dialog id="' + id + '"');
      return html.slice(start, html.indexOf('</dialog>', start));
    }

    it('emails the person buying for the sender and redirects to the manage page', async () => {
      connectSucceeds({ events: { docs: [startedEvent] }, participants: { docs: [] } });
      const res = await post(body);
      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/manage?successfuloperation=true&code=ABC');
      expect(mockSendMails).toHaveBeenCalledTimes(1);
      const message = mockSendMails.mock.calls[0][1][0];
      expect(message.to.name).toBe('Ann');
      expect(message.text).toContain('Typed message');
      expect(message.subject).toContain('Bob');
    });

    it('re-renders the manage page with the Santa dialog open when a field is missing', async () => {
      connectSucceeds({ events: { docs: [startedEvent] }, participants: { docs: [] } });
      const res = await post({ ...body, messagebody: '' });
      expect(res.status).toBe(400);
      expect(res.headers.location).toBeUndefined();
      const dialog = dialogOf(res.text, 'message-santa-dialog');
      expect(dialog).toContain('data-reopen="true"');
      expect(dialog).toContain('Missing required fields.');
      expect(dialog).toContain('value="bob@x.com"');
      expect(res.text).not.toMatch(/<dialog id="message-participant-dialog"[^>]*data-reopen/);
      expect(res.text).not.toMatch(/<dialog id="edit-event-dialog"[^>]*data-reopen/);
      expect(mockSendMails).not.toHaveBeenCalled();
    });

    it('keeps the typed message and reports an invalid email with status 400', async () => {
      connectSucceeds({ events: { docs: [startedEvent] }, participants: { docs: [] } });
      const res = await post({ ...body, email: 'nope' });
      expect(res.status).toBe(400);
      const dialog = dialogOf(res.text, 'message-santa-dialog');
      expect(dialog).toContain('Invalid email address.');
      expect(dialog).toContain('Typed message');
    });

    it('responds 400 for an invalid event code without connecting', async () => {
      const res = await post({ ...body, code: '<x>' });
      expect(res.status).toBe(400);
      expect(MongoClient.connect).not.toHaveBeenCalled();
    });

    it('responds 404 when the event does not exist', async () => {
      connectSucceeds({ events: { docs: [] }, participants: { docs: [] } });
      const res = await post(body);
      expect(res.status).toBe(404);
      expect(mockSendMails).not.toHaveBeenCalled();
    });

    it('reports that the event has not started in the dialog with status 400', async () => {
      connectSucceeds({ events: { docs: [{ code: 'ABC', name: 'Party' }] }, participants: { docs: [] } });
      const res = await post(body);
      expect(res.status).toBe(400);
      expect(dialogOf(res.text, 'message-santa-dialog')).toContain('This event has not started yet.');
      expect(mockSendMails).not.toHaveBeenCalled();
    });

    it('reports an unrecognized email with status 401 and sends nothing', async () => {
      connectSucceeds({ events: { docs: [startedEvent] }, participants: { docs: [] } });
      const res = await post({ ...body, email: 'zed@x.com' });
      expect(res.status).toBe(401);
      expect(dialogOf(res.text, 'message-santa-dialog')).toContain('Email unrecognized.');
      expect(mockSendMails).not.toHaveBeenCalled();
    });

    it('never puts the email or message in a redirect query string', async () => {
      connectSucceeds({ events: { docs: [startedEvent] }, participants: { docs: [] } });
      const res = await post({ ...body, email: 'zed@x.com' });
      expect(res.headers.location || '').not.toContain('zed');
      expect(res.headers.location || '').not.toContain('Typed');
    });

    it('does not log the request body', async () => {
      connectSucceeds({ events: { docs: [startedEvent] }, participants: { docs: [] } });
      await post(body);
      const logged = logSpy.mock.calls.map((args) => args.map(String).join(' ')).join('\n');
      expect(logged).not.toContain('bob@x.com');
    });

    it('does not echo object-valued body fields back into the page', async () => {
      connectSucceeds({ events: { docs: [startedEvent] }, participants: { docs: [] } });
      const res = await request(app).post('/message-santa').send({ ...body, email: { $ne: '' } });
      expect(res.status).toBe(400);
      expect(res.text).not.toContain('[object Object]');
    });
  });

  describe('POST /message-participant', () => {
    const people = [
      { _id: 'a', name: 'Ann', email: 'ann@x.com', code: 'ABC' },
      { _id: 'b', name: 'Bob', email: 'bob@x.com', code: 'ABC' }
    ];
    const startedEvent = { code: 'ABC', name: 'Party', santaAssignments: people };
    const body = { recipient: 'bob', messagebody: 'Typed message', code: 'abc' };
    const post = (payload) => request(app).post('/message-participant').type('form').send(payload);

    function dialogOf(html, id) {
      const start = html.indexOf('<dialog id="' + id + '"');
      return html.slice(start, html.indexOf('</dialog>', start));
    }

    it('emails the named participant and redirects to the manage page', async () => {
      connectSucceeds({ events: { docs: [startedEvent] }, participants: { docs: people } });
      const res = await post(body);
      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/manage?successfuloperation=true&code=ABC');
      expect(mockSendMails).toHaveBeenCalledTimes(1);
      expect(mockSendMails.mock.calls[0][1][0].to.name).toBe('Bob');
    });

    it('re-renders the manage page with the participant dialog open when the message is missing', async () => {
      connectSucceeds({ events: { docs: [startedEvent] }, participants: { docs: people } });
      const res = await post({ ...body, recipient: 'Bob', messagebody: '' });
      expect(res.status).toBe(400);
      expect(res.headers.location).toBeUndefined();
      const dialog = dialogOf(res.text, 'message-participant-dialog');
      expect(dialog).toContain('data-reopen="true"');
      expect(dialog).toContain('Missing required fields.');
      expect(dialog).toMatch(/name="recipient" value="Bob"/);
      expect(res.text).not.toMatch(/<dialog id="message-santa-dialog"[^>]*data-reopen/);
      expect(mockSendMails).not.toHaveBeenCalled();
    });

    it('responds 400 for an invalid event code without connecting', async () => {
      const res = await post({ ...body, code: '<x>' });
      expect(res.status).toBe(400);
      expect(MongoClient.connect).not.toHaveBeenCalled();
    });

    it('responds 404 when the event does not exist', async () => {
      connectSucceeds({ events: { docs: [] }, participants: { docs: [] } });
      const res = await post(body);
      expect(res.status).toBe(404);
    });

    it('reports an unknown recipient in the dialog with status 404 and keeps the message', async () => {
      connectSucceeds({ events: { docs: [startedEvent] }, participants: { docs: people } });
      const res = await post({ ...body, recipient: 'Zed' });
      expect(res.status).toBe(404);
      const dialog = dialogOf(res.text, 'message-participant-dialog');
      expect(dialog).toContain('Recipient unrecognized.');
      expect(dialog).toContain('Typed message');
      expect(mockSendMails).not.toHaveBeenCalled();
    });

    it('never puts the recipient or message in a redirect query string', async () => {
      connectSucceeds({ events: { docs: [startedEvent] }, participants: { docs: people } });
      const res = await post({ ...body, recipient: 'Zed' });
      expect(res.headers.location || '').not.toContain('Zed');
      expect(res.headers.location || '').not.toContain('Typed');
    });

    it('shows a failure for an event that has not started, where the dialog is otherwise absent', async () => {
      connectSucceeds({ events: { docs: [{ code: 'ABC', name: 'Party' }] }, participants: { docs: people } });
      const res = await post({ ...body, recipient: 'Zed' });
      expect(res.status).toBe(404);
      expect(dialogOf(res.text, 'message-participant-dialog')).toContain('Recipient unrecognized.');
    });
  });

  describe('POST /report-shipping', () => {
    const santas = [
      { _id: 'a', name: 'Ann', email: 'ann@x.com' },
      { _id: 'b', name: 'Bob', email: 'bob@x.com' }
    ];
    const startedEvent = { code: 'ABC', name: 'Party', santaAssignments: santas };
    const body = { email: 'ann@x.com', recipient: 'Bob', deliveryestimate: '2026-12-24', code: 'abc' };
    const post = (payload) => request(app).post('/report-shipping').type('form').send(payload);
    const connectStarted = () => connectSucceeds({ events: { docs: [startedEvent] }, participants: { docs: santas } });

    function dialogOf(html, id) {
      const start = html.indexOf('<dialog id="' + id + '"');
      return html.slice(start, html.indexOf('</dialog>', start));
    }

    it('marks the giftee shipped, emails them, and redirects', async () => {
      const { calls } = connectStarted();
      const res = await post(body);
      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/manage?isshipped=true&code=ABC');
      expect(calls.updateOne[0].filter).toEqual({ _id: 'b', code: 'ABC' });
      expect(calls.updateOne[0].update.$set.giftShipped).toBe(true);
      expect(calls.updateOne[0].update.$set.estimatedDeliveryDate).toBe('2026-12-24');
      expect(mockSendMails).toHaveBeenCalledTimes(1);
      expect(mockSendMails.mock.calls[0][1][0].text).toContain('2026-12-24');
    });

    it('accepts a report without a delivery estimate', async () => {
      const { calls } = connectStarted();
      const res = await post({ ...body, deliveryestimate: '' });
      expect(res.status).toBe(302);
      expect(calls.updateOne[0].update.$set.estimatedDeliveryDate).toBeUndefined();
    });

    it('re-renders the manage page with the shipping dialog open when a field is missing', async () => {
      connectStarted();
      const res = await post({ ...body, recipient: '' });
      expect(res.status).toBe(400);
      expect(res.headers.location).toBeUndefined();
      const dialog = dialogOf(res.text, 'report-shipping-dialog');
      expect(dialog).toContain('data-reopen="true"');
      expect(dialog).toContain('Missing required fields.');
      expect(dialog).toContain('value="ann@x.com"');
      expect(dialog).toContain('value="2026-12-24"');
      expect(res.text).not.toMatch(/<dialog id="report-received-dialog"[^>]*data-reopen/);
      expect(res.text).not.toMatch(/<dialog id="edit-event-dialog"[^>]*data-reopen/);
      expect(mockSendMails).not.toHaveBeenCalled();
    });

    it('reports an invalid email with status 400 and keeps the chosen recipient', async () => {
      connectStarted();
      const res = await post({ ...body, email: 'nope' });
      expect(res.status).toBe(400);
      const dialog = dialogOf(res.text, 'report-shipping-dialog');
      expect(dialog).toContain('Invalid email address.');
      expect(dialog).toMatch(/<option[^>]*value="Bob"[^>]*selected/);
    });

    it('responds 400 for an invalid event code without connecting', async () => {
      const res = await post({ ...body, code: '<x>' });
      expect(res.status).toBe(400);
      expect(MongoClient.connect).not.toHaveBeenCalled();
    });

    it('responds 404 when the event does not exist', async () => {
      connectSucceeds({ events: { docs: [] }, participants: { docs: [] } });
      const res = await post(body);
      expect(res.status).toBe(404);
      expect(mockSendMails).not.toHaveBeenCalled();
    });

    it('reports that the event has not started in the dialog with status 400', async () => {
      connectSucceeds({ events: { docs: [{ code: 'ABC', name: 'Party' }] }, participants: { docs: santas } });
      const res = await post(body);
      expect(res.status).toBe(400);
      expect(dialogOf(res.text, 'report-shipping-dialog')).toContain('This event has not started yet.');
    });

    it('reports an unrecognized email with status 401 and changes nothing', async () => {
      const { calls } = connectStarted();
      const res = await post({ ...body, email: 'zed@x.com' });
      expect(res.status).toBe(401);
      expect(dialogOf(res.text, 'report-shipping-dialog')).toContain('Email unrecognized.');
      expect(calls.updateOne).toHaveLength(0);
    });

    it('reports when the sender is not the recipient\'s santa', async () => {
      const { calls } = connectStarted();
      const res = await post({ ...body, recipient: 'Ann' });
      expect(res.status).toBe(403);
      expect(dialogOf(res.text, 'report-shipping-dialog')).toContain('You are not Ann\'s santa.');
      expect(calls.updateOne).toHaveLength(0);
      expect(mockSendMails).not.toHaveBeenCalled();
    });

    it('never puts the email or estimate in a redirect query string', async () => {
      connectStarted();
      const res = await post({ ...body, email: 'zed@x.com' });
      expect(res.headers.location || '').not.toContain('zed');
      expect(res.headers.location || '').not.toContain('2026');
    });

    it('does not log the request body', async () => {
      connectStarted();
      await post(body);
      const logged = logSpy.mock.calls.map((args) => args.map(String).join(' ')).join('\n');
      expect(logged).not.toContain('ann@x.com');
    });

    it('does not echo object-valued body fields back into the page', async () => {
      connectStarted();
      const res = await request(app).post('/report-shipping').send({ ...body, email: { $ne: '' } });
      expect(res.status).toBe(400);
      expect(res.text).not.toContain('[object Object]');
    });
  });

  describe('POST /report-received', () => {
    const people = [
      { _id: 'a', name: 'Ann', email: 'ann@x.com', code: 'ABC', giftShipped: true },
      { _id: 'b', name: 'Bob', email: 'bob@x.com', code: 'ABC' }
    ];
    const startedEvent = { code: 'ABC', name: 'Party', santaAssignments: people };
    const body = { email: 'ann@x.com', code: 'abc' };
    const post = (payload) => request(app).post('/report-received').type('form').send(payload);
    const connectStarted = () => connectSucceeds({ events: { docs: [startedEvent] }, participants: { docs: people } });

    function dialogOf(html, id) {
      const start = html.indexOf('<dialog id="' + id + '"');
      return html.slice(start, html.indexOf('</dialog>', start));
    }

    it('marks the sender received and redirects to the manage page', async () => {
      const { calls } = connectStarted();
      const res = await post({ ...body, email: ' ANN@x.com ' });
      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/manage?isreceived=true&code=ABC');
      expect(calls.updateOne[0].filter).toEqual({ _id: 'a', giftShipped: true, code: 'ABC' });
    });

    it('re-renders the manage page with the received dialog open when the email is missing', async () => {
      connectStarted();
      const res = await post({ ...body, email: '' });
      expect(res.status).toBe(400);
      expect(res.headers.location).toBeUndefined();
      const dialog = dialogOf(res.text, 'report-received-dialog');
      expect(dialog).toContain('data-reopen="true"');
      expect(dialog).toContain('Missing required fields.');
      expect(res.text).not.toMatch(/<dialog id="report-shipping-dialog"[^>]*data-reopen/);
      expect(res.text).not.toMatch(/<dialog id="edit-event-dialog"[^>]*data-reopen/);
    });

    it('reports an invalid email with status 400 and keeps what was typed', async () => {
      connectStarted();
      const res = await post({ ...body, email: 'nope' });
      expect(res.status).toBe(400);
      const dialog = dialogOf(res.text, 'report-received-dialog');
      expect(dialog).toContain('Invalid email address.');
      expect(dialog).toContain('value="nope"');
    });

    it('responds 400 for an invalid event code without connecting', async () => {
      const res = await post({ ...body, code: '<x>' });
      expect(res.status).toBe(400);
      expect(MongoClient.connect).not.toHaveBeenCalled();
    });

    it('responds 404 when the event does not exist', async () => {
      connectSucceeds({ events: { docs: [] }, participants: { docs: [] } });
      const res = await post(body);
      expect(res.status).toBe(404);
    });

    it('reports an unrecognized email with status 401 and changes nothing', async () => {
      const { calls } = connectStarted();
      const res = await post({ ...body, email: 'zed@x.com' });
      expect(res.status).toBe(401);
      expect(dialogOf(res.text, 'report-received-dialog')).toContain('Email unrecognized.');
      expect(calls.updateOne).toHaveLength(0);
    });

    it('reports a gift that has not shipped with status 400', async () => {
      const { calls } = connectStarted();
      const res = await post({ ...body, email: 'bob@x.com' });
      expect(res.status).toBe(400);
      expect(dialogOf(res.text, 'report-received-dialog')).toContain('Your gift has not yet shipped.');
      expect(calls.updateOne).toHaveLength(0);
    });

    it('never puts the email in a redirect query string', async () => {
      connectStarted();
      const res = await post({ ...body, email: 'zed@x.com' });
      expect(res.headers.location || '').not.toContain('zed');
    });

    it('does not log the request body', async () => {
      connectStarted();
      await post(body);
      const logged = logSpy.mock.calls.map((args) => args.map(String).join(' ')).join('\n');
      expect(logged).not.toContain('ann@x.com');
    });

    it('does not echo object-valued body fields back into the page', async () => {
      connectStarted();
      const res = await request(app).post('/report-received').send({ ...body, email: { $ne: '' } });
      expect(res.status).toBe(400);
      expect(res.text).not.toContain('[object Object]');
    });
  });

  describe('registration once the event has started', () => {
    const STARTED_EVENT = { name: 'Party', code: 'ABC', santaAssignments: [{ name: 'Ann', email: 'ann@x.com' }] };
    const OPEN_EVENT = { name: 'Party', code: 'ABC' };
    const STARTED_MESSAGE = 'Event has already begun.';
    const registerBody = { email: 'a@b.com', name: 'A', address: '1 St', code: 'abc' };
    const updateBody = { ...registerBody, participant_id: PARTICIPANT_ID };

    describe('GET /registration', () => {
      it('responds 400 with the started message for a started event', async () => {
        connectSucceeds({ events: { docs: [STARTED_EVENT] } });
        const res = await request(app).get('/registration?code=abc');
        expect(res.status).toBe(400);
        expect(res.text).toContain(STARTED_MESSAGE);
      });

      it('responds 400 when a failed register redirect lands on a started event', async () => {
        connectSucceeds({ events: { docs: [STARTED_EVENT] } });
        const res = await request(app).get('/registration?failure=true&message=Already%20registered.&code=ABC');
        expect(res.status).toBe(400);
        expect(res.text).toContain(STARTED_MESSAGE);
      });

      it('renders the form for an open event', async () => {
        const { calls } = connectSucceeds({ events: { docs: [OPEN_EVENT] } });
        const res = await request(app).get('/registration?code=abc');
        expect(res.status).toBe(200);
        expect(res.text).toContain('action="/register"');
        expect(calls.find[0].query).toEqual({ code: 'ABC' });
      });

      it('renders the form for an unknown event', async () => {
        connectSucceeds({ events: { docs: [] } });
        const res = await request(app).get('/registration?code=ZZZ');
        expect(res.status).toBe(200);
        expect(res.text).toContain('action="/register"');
      });

      it.each(['/registration', '/registration?code=%3Cscript%3E'])(
        'renders the form without connecting when %s has no valid code',
        async (path) => {
          const res = await request(app).get(path);
          expect(res.status).toBe(200);
          expect(MongoClient.connect).not.toHaveBeenCalled();
        }
      );

      it('responds 500 when the event lookup fails', async () => {
        connectSucceeds({ events: { findError: new Error('boom') } });
        const res = await request(app).get('/registration?code=ABC');
        expect(res.status).toBe(500);
      });
    });

    describe('POST /register', () => {
      it('rejects a started event without inserting', async () => {
        const { calls } = connectSucceeds({ events: { docs: [STARTED_EVENT] }, participants: { docs: [] } });
        const res = await request(app).post('/register').type('form').send(registerBody);
        expect(res.status).toBe(400);
        expect(res.text).toContain(STARTED_MESSAGE);
        expect(calls.insertOne).toHaveLength(0);
      });

      it('keeps the form fields but nothing secret on the page', async () => {
        connectSucceeds({ events: { docs: [{ ...STARTED_EVENT, passwd: 'hunter2' }] }, participants: { docs: [] } });
        const res = await request(app).post('/register').type('form').send(registerBody);
        expect(res.headers.location).toBeUndefined();
        expect(res.text).toContain('value="A"');
        expect(res.text).not.toContain('hunter2');
      });

      it('leaves the shared client open when it rejects a started event', async () => {
        const { client } = connectSucceeds({ events: { docs: [STARTED_EVENT] } });
        await request(app).post('/register').type('form').send(registerBody);
        expect(client.close).not.toHaveBeenCalled();
      });

      it('registers into an open event', async () => {
        const { calls } = connectSucceeds({ events: { docs: [OPEN_EVENT] }, participants: { docs: [] } });
        const res = await request(app).post('/register').type('form').send(registerBody);
        expect(res.headers.location).toBe('/manage?isaddition=true&code=ABC');
        expect(calls.insertOne).toHaveLength(1);
      });

      it('still reports an unknown event as unrecognized', async () => {
        const { calls } = connectSucceeds({ events: { docs: [] } });
        const res = await request(app).post('/register').type('form').send(registerBody);
        expect(res.status).toBe(404);
        expect(res.text).toContain('Registration failed: Unrecognized event code.');
        expect(calls.insertOne).toHaveLength(0);
      });
    });

    describe('POST /update-registration', () => {
      it('rejects a started event without updating', async () => {
        const { calls } = connectSucceeds({
          events: { docs: [STARTED_EVENT] },
          participants: { docs: [{ _id: PARTICIPANT_ID, email: 'a@b.com' }] }
        });
        const res = await request(app).post('/update-registration').type('form').send(updateBody);
        expect(res.status).toBe(400);
        expect(res.body).toEqual({ status: 400, message: STARTED_MESSAGE });
        expect(calls.updateOne).toHaveLength(0);
      });

      it('updates a participant of an open event', async () => {
        const { calls } = connectSucceeds({
          events: { docs: [OPEN_EVENT] },
          participants: { docs: [{ _id: PARTICIPANT_ID, email: 'a@b.com' }] }
        });
        const res = await request(app).post('/update-registration').type('form').send(updateBody);
        expect(res.headers.location).toBe('/manage?isupdated=true&code=ABC');
        expect(calls.updateOne).toHaveLength(1);
      });

      it('still rejects an unknown event, with a 404 page instead of a query-string redirect', async () => {
        const { calls } = connectSucceeds({ events: { docs: [] } });
        const res = await request(app).post('/update-registration').type('form').send(updateBody);
        expect(res.status).toBe(404);
        expect(res.headers.location).toBeUndefined();
        expect(calls.updateOne).toHaveLength(0);
      });
    });
  });

  describe('the shared database client', () => {
    it('stays open after a successful request', async () => {
      const { client } = connectSucceeds({ events: { docs: [{ code: 'ABC', name: 'P' }] }, participants: { docs: [] } });
      const res = await request(app).get('/manage?code=ABC');
      expect(res.status).toBe(200);
      expect(client.close).not.toHaveBeenCalled();
    });

    it('stays open when a query fails', async () => {
      const { client } = connectSucceeds({ events: { findError: new Error('boom') } });
      const res = await request(app).get('/manage?code=ABC');
      expect(res.status).toBe(500);
      expect(client.close).not.toHaveBeenCalled();
    });

    it('is connected once and reused across requests', async () => {
      connectSucceeds({ events: { docs: [{ code: 'ABC', name: 'P' }] }, participants: { docs: [] } });
      await request(app).get('/manage?code=ABC');
      await request(app).get('/manage?code=ABC');
      expect(MongoClient.connect).toHaveBeenCalledTimes(1);
    });

    it('stays open when /start only re-sends emails for a started event', async () => {
      const { client } = connectSucceeds({
        events: { docs: [{ code: 'ABC', passwd: 'secret', santaAssignments: [{ name: 'A', email: 'a@x.com', address: '1' }] }] }
      });
      const res = await request(app).post('/start?code=ABC').type('form').send({ passwd: 'secret' });
      expect(res.status).toBe(302);
      expect(client.close).not.toHaveBeenCalled();
    });

    it('responds 500 when a write fails for a reason other than a duplicate', async () => {
      const { client } = connectSucceeds({ events: { insertError: new Error('write failed') } });
      const res = await request(app).post('/createevent').type('form').send({ code: 'abc', name: 'P', passwd: 'x' });
      expect(res.status).toBe(500);
      expect(client.close).not.toHaveBeenCalled();
    });
  });

  describe('POST /createevent failures', () => {
    const body = { code: 'abc', name: 'Party', passwd: 'hunter2', description: 'Cookies' };
    const post = (fields) => request(app).post('/createevent').type('form').send(fields);

    it('re-renders the form with 400 and keeps what was typed when a field is missing', async () => {
      const res = await post({ ...body, name: '' });
      expect(res.status).toBe(400);
      expect(res.headers.location).toBeUndefined();
      expect(res.text).toContain('Event could not be created: Missing required fields.');
      expect(res.text).toContain('value="abc"');
      expect(res.text).toContain('Cookies');
      expect(MongoClient.connect).not.toHaveBeenCalled();
    });

    it.each([
      ['a missing field', { ...body, name: '' }],
      ['an invalid code', { ...body, code: '<script>' }],
      ['a name that is too long', { ...body, name: 'x'.repeat(101) }]
    ])('never puts the password on the page for %s', async (label, fields) => {
      const res = await post(fields);
      expect(res.status).toBe(400);
      expect(res.text).not.toContain('hunter2');
    });

    it('reports an invalid event code', async () => {
      const res = await post({ ...body, code: 'a b' });
      expect(res.status).toBe(400);
      expect(res.text).toContain('Event could not be created: Invalid event code.');
    });

    it('responds 400 instead of hanging when a field is repeated', async () => {
      const res = await request(app)
        .post('/createevent')
        .type('form')
        .send('name=a&name=b&code=abc&passwd=hunter2');
      expect(res.status).toBe(400);
      expect(res.text).toContain('Missing required fields.');
    });

    it('responds 409 when the unique index rejects the code as taken', async () => {
      connectSucceeds({ events: { insertError: DUPLICATE_KEY_ERROR } });
      const res = await post(body);
      expect(res.status).toBe(409);
      expect(res.text).toContain('Event code already taken.');
      expect(res.text).not.toContain('hunter2');
      expect(res.headers.location).toBeUndefined();
    });

    it('stores the password as typed and the code upper-cased', async () => {
      const { calls } = connectSucceeds({ events: { count: 0 } });
      await post({ ...body, passwd: ' pass word ' });
      expect(calls.insertOne[0].doc).toMatchObject({ code: 'ABC', name: 'Party', passwd: ' pass word ', description: 'Cookies' });
    });
  });

  describe('POST /register failures', () => {
    const body = { email: 'ann@x.com', name: 'Ann', address: '1 Main St', code: 'abc', interests: 'Tea' };
    const post = (fields) => request(app).post('/register').type('form').send(fields);

    it('re-renders the form with 400 and keeps what was typed when a field is missing', async () => {
      const res = await post({ ...body, address: '' });
      expect(res.status).toBe(400);
      expect(res.headers.location).toBeUndefined();
      expect(res.text).toContain('Registration failed: Missing required fields.');
      expect(res.text).toContain('value="Ann"');
      expect(res.text).toContain('Tea');
      expect(MongoClient.connect).not.toHaveBeenCalled();
    });

    it('reports an invalid email address without connecting', async () => {
      const res = await post({ ...body, email: 'nope' });
      expect(res.status).toBe(400);
      expect(res.text).toContain('Registration failed: Invalid email address.');
      expect(MongoClient.connect).not.toHaveBeenCalled();
    });

    it('responds 400 instead of hanging when the email is repeated', async () => {
      const res = await request(app)
        .post('/register')
        .type('form')
        .send('email=a%40x.com&email=b%40x.com&name=Ann&address=1+St&code=abc');
      expect(res.status).toBe(400);
      expect(res.text).toContain('Missing required fields.');
    });

    it('does not store or render an object-valued field', async () => {
      const res = await request(app)
        .post('/register')
        .type('form')
        .send('name[$ne]=x&email=a%40x.com&address=1+St&code=abc');
      expect(res.status).toBe(400);
      expect(res.text).not.toContain('[object Object]');
    });

    it('rejects an address that is too long without connecting', async () => {
      const res = await post({ ...body, address: 'x'.repeat(501) });
      expect(res.status).toBe(400);
      expect(res.text).toContain('Mailing address must be 500 characters or fewer.');
      expect(MongoClient.connect).not.toHaveBeenCalled();
    });

    it('responds 409 when the unique index rejects the email as already registered', async () => {
      connectSucceeds({
        events: { docs: [{ code: 'ABC' }] },
        participants: { docs: [], insertError: DUPLICATE_KEY_ERROR }
      });
      const res = await post(body);
      expect(res.status).toBe(409);
      expect(res.text).toContain('Already registered.');
      expect(res.headers.location).toBeUndefined();
    });

    it('stores the trimmed details under the upper-cased code', async () => {
      const { calls } = connectSucceeds({ events: { docs: [{ code: 'ABC' }] }, participants: { docs: [] } });
      await post({ ...body, name: ' Ann ', email: ' ann@x.com ' });
      expect(calls.insertOne[0].doc).toMatchObject({
        name: 'Ann', email: 'ann@x.com', address: '1 Main St', code: 'ABC', interests: 'Tea'
      });
    });
  });

  describe('report dialogs reject malformed and oversized input', () => {
    const santas = [
      { _id: 'a', name: 'Ann', email: 'ann@x.com' },
      { _id: 'b', name: 'Bob', email: 'bob@x.com' }
    ];
    const startedEvent = () => connectSucceeds({
      events: { docs: [{ code: 'ABC', name: 'Party', santaAssignments: santas }] },
      participants: { docs: santas }
    });
    const logged = () => logSpy.mock.calls.map((args) => args.map(String).join(' ')).join('\n');

    it('POST /report-shipping responds 400 instead of hanging when the recipient is repeated', async () => {
      startedEvent();
      const res = await request(app)
        .post('/report-shipping')
        .type('form')
        .send('email=ann%40x.com&recipient=Bob&recipient=Cat&code=abc');
      expect(res.status).toBe(400);
      expect(res.text).toContain('Missing required fields.');
    });

    it('POST /report-received responds 400 instead of hanging when the email is repeated', async () => {
      startedEvent();
      const res = await request(app)
        .post('/report-received')
        .type('form')
        .send('email=a%40x.com&email=b%40x.com&code=abc');
      expect(res.status).toBe(400);
      expect(res.text).toContain('Missing required fields.');
    });

    it('POST /report-shipping rejects a delivery estimate that is too long', async () => {
      const { calls } = startedEvent();
      const res = await request(app)
        .post('/report-shipping')
        .type('form')
        .send({ email: 'ann@x.com', recipient: 'Bob', code: 'abc', deliveryestimate: 'x'.repeat(41) });
      expect(res.status).toBe(400);
      expect(calls.updateOne).toHaveLength(0);
    });

    it('POST /report-shipping does not log the request body', async () => {
      startedEvent();
      await request(app).post('/report-shipping').type('form').send({ email: 'ann@x.com', recipient: 'Bob', code: 'abc' });
      expect(logged()).not.toContain('ann@x.com');
      expect(logged()).not.toContain('[object Object]');
    });

    it('POST /report-received does not log the request body or the email', async () => {
      connectSucceeds({
        events: { docs: [{ code: 'ABC', name: 'Party' }] },
        participants: { docs: [{ _id: PARTICIPANT_ID, name: 'Ann', email: 'ann@x.com', giftShipped: true }] }
      });
      await request(app).post('/report-received').type('form').send({ email: 'ann@x.com', code: 'abc' });
      expect(logged()).not.toContain('ann@x.com');
      expect(logged()).not.toContain('[object Object]');
    });
  });

  describe('pages that list participants accept a lower-case event code', () => {
    const docs = { events: { docs: [{ code: 'ABC' }] }, participants: { docs: [{ _id: 'a', name: 'Ann' }] } };

    it.each(['/message-participant?code=abc', '/report-shipping?code=abc'])('GET %s finds the event', async (path) => {
      const { calls } = connectSucceeds(docs);
      const res = await request(app).get(path);
      expect(res.status).toBe(200);
      expect(calls.find[0].query).toEqual({ code: 'ABC' });
    });

    it('responds 404 instead of throwing when the code is repeated', async () => {
      const res = await request(app).get('/report-shipping?code=abc&code=def');
      expect(res.status).toBe(404);
    });
  });

  describe('POST /message-santa and /message-participant limits', () => {
    it('rejects a message over the length limit and keeps it out of the URL', async () => {
      connectSucceeds({
        events: { docs: [{ code: 'ABC', santaAssignments: [{ name: 'Ann', email: 'ann@x.com' }, { name: 'Bob', email: 'bob@x.com' }] }] },
        participants: { docs: [] }
      });
      const res = await request(app)
        .post('/message-santa')
        .type('form')
        .send({ email: 'ann@x.com', messagebody: 'x'.repeat(2001), code: 'abc' });
      expect(res.status).toBe(400);
      expect(res.headers.location).toBeUndefined();
      expect(mockSendMails).not.toHaveBeenCalled();
    });
  });

  describe('writes use non-deprecated driver methods', () => {
    it('POST /createevent inserts with insertOne and does no separate existence check', async () => {
      const { calls } = connectSucceeds({ events: { count: 0 } });
      const res = await request(app)
        .post('/createevent')
        .type('form')
        .send({ code: 'abc', name: 'Party', passwd: 'secret' });
      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/manage?iscreation=true&code=ABC');
      expect(calls.countDocuments).toHaveLength(0);
      expect(calls.insertOne[0].doc).toMatchObject({ code: 'ABC', name: 'Party' });
    });

    it('POST /register inserts with insertOne', async () => {
      const { calls } = connectSucceeds({ events: { docs: [{ code: 'ABC' }] }, participants: { docs: [] } });
      const res = await request(app)
        .post('/register')
        .type('form')
        .send({ email: 'a@b.com', name: 'A', address: '1 St', code: 'abc' });
      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/manage?isaddition=true&code=ABC');
      expect(calls.insertOne[0].name).toBe('participants');
    });

    it('POST /update-registration updates with updateOne', async () => {
      const { calls } = connectSucceeds({
        events: { docs: [{ code: 'ABC' }] },
        participants: { docs: [{ _id: PARTICIPANT_ID, email: 'a@b.com' }] }
      });
      const res = await request(app)
        .post('/update-registration')
        .type('form')
        .send({ email: 'a@b.com', name: 'A', address: '1 St', code: 'abc', participant_id: PARTICIPANT_ID });
      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/manage?isupdated=true&code=ABC');
      expect(calls.updateOne).toHaveLength(1);
    });

    it('POST /report-received updates with updateOne', async () => {
      const { calls } = connectSucceeds({
        events: { docs: [{ code: 'ABC' }] },
        participants: { docs: [{ _id: PARTICIPANT_ID, email: 'a@b.com', giftShipped: true }] }
      });
      const res = await request(app)
        .post('/report-received')
        .type('form')
        .send({ email: 'a@b.com', code: 'abc' });
      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/manage?isreceived=true&code=ABC');
      expect(calls.updateOne).toHaveLength(1);
    });
  });
});
