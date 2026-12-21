const request = require('supertest');

jest.mock('mongodb', () => {
  const actual = jest.requireActual('mongodb');
  return {
    ...actual,
    MongoClient: { connect: jest.fn() }
  };
});

const { MongoClient } = require('mongodb');
const app = require('../app');

function connectWithEvents(events) {
  MongoClient.connect.mockResolvedValue({
    db: () => ({
      collection: () => ({
        find: () => ({ toArray: () => Promise.resolve(events) })
      })
    }),
    close: jest.fn().mockResolvedValue(undefined)
  });
}

describe('rendered views', () => {
  describe('layout responsiveness', () => {
    it('declares a language and a device-width viewport', async () => {
      const res = await request(app).get('/create');
      expect(res.text).toMatch(/<html lang="en"/);
      expect(res.text).toContain('<meta name="viewport" content="width=device-width, initial-scale=1"');
    });
  });

  describe('layout navigation links', () => {
    it('uses root-absolute hrefs so they work at any URL depth', async () => {
      const res = await request(app).get('/create');
      const hrefs = [...res.text.matchAll(/<a[^>]*href="([^"]*)"/g)].map((m) => m[1]);
      expect(hrefs).toEqual(expect.arrayContaining(['/', '/manage', '/registration', '/create']));
      hrefs.forEach((href) => {
        expect(href).toMatch(/^\//);
      });
    });

    it('has no empty links', async () => {
      const res = await request(app).get('/create');
      expect(res.text.match(/<a[^>]*>\s*<\/a>/g)).toBeNull();
      expect(res.text).not.toContain('href="/report-shipping"');
    });

    it('labels the /manage link as View Event', async () => {
      const res = await request(app).get('/create');
      expect(res.text).toMatch(/<a[^>]*href="\/manage"[^>]*>View Event<\/a>/);
    });

    it('wraps the nav in a labelled nav element', async () => {
      const res = await request(app).get('/create');
      expect(res.text).toMatch(/<nav[^>]*aria-label="Main"/);
    });

    it('marks only the current page with aria-current', async () => {
      const res = await request(app).get('/create');
      const current = [...res.text.matchAll(/<a[^>]*aria-current="page"[^>]*>([^<]*)<\/a>/g)];
      expect(current).toHaveLength(1);
      expect(current[0][1]).toBe('Create Event');
      expect(current[0][0]).toContain('href="/create"');
    });

    it('marks no nav item current on the landing page', async () => {
      const res = await request(app).get('/');
      expect(res.text).not.toContain('aria-current');
    });
  });

  describe('GET /', () => {
    it('renders a landing page with an explanation and three action links', async () => {
      const res = await request(app).get('/');
      expect(res.status).toBe(200);
      expect(res.text).not.toContain('Welcome to');
      const main = res.text.slice(res.text.indexOf('id="main"'));
      expect(main).toContain('href="/create"');
      expect(main).toContain('href="/registration"');
      expect(main).toContain('href="/manage"');
    });

    it('renders the page title only once as a heading', async () => {
      const res = await request(app).get('/');
      expect(res.text.match(/<h1>/g)).toHaveLength(1);
    });

    it('presents the flow as an ordered list of steps', async () => {
      const res = await request(app).get('/');
      const main = res.text.slice(res.text.indexOf('id="main"'));
      expect(main).toMatch(/<ol[^>]*class="steps"/);
      const steps = main.match(/<li[^>]*class="step[^"]*"/g);
      expect(steps).toHaveLength(4);
      ['Create', 'Share', 'Launch', 'Ship'].forEach((word) => {
        expect(main).toContain(word);
      });
    });

    it('makes Create the primary action and Join and View secondary', async () => {
      const res = await request(app).get('/');
      expect(res.text).toMatch(/<a[^>]*class="[^"]*primary[^"]*"[^>]*href="\/create"|<a[^>]*href="\/create"[^>]*class="[^"]*primary/);
      expect(res.text).toMatch(/<a[^>]*class="[^"]*secondary[^"]*"[^>]*href="\/registration"|<a[^>]*href="\/registration"[^>]*class="[^"]*secondary/);
      expect(res.text).toMatch(/<a[^>]*class="[^"]*secondary[^"]*"[^>]*href="\/manage"|<a[^>]*href="\/manage"[^>]*class="[^"]*secondary/);
    });

    it('names the product as Secret Santa in the title and header', async () => {
      const res = await request(app).get('/');
      expect(res.text).not.toContain('Fluffy');
      expect(res.text).toMatch(/<a[^>]*id="logo"[^>]*>[^<]*Secret Santa/);
      expect(res.text).toMatch(/<title>[^<]*Secret Santa/);
    });
  });

  describe('layout fonts', () => {
    it('loads the display and body fonts from Google Fonts in the head', async () => {
      const res = await request(app).get('/create');
      const head = res.text.split('</head>')[0];
      expect(head).toContain('fonts.googleapis.com');
      expect(head).toContain('Bricolage+Grotesque');
      expect(head).toContain('Atkinson+Hyperlegible');
    });
  });

  describe('GET /create', () => {
    it('renders the create form', async () => {
      const res = await request(app).get('/create');
      expect(res.status).toBe(200);
      expect(res.text).toContain('Create Secret Santa Event');
      expect(res.text).toContain('<form');
    });

    it('prefills fields and shows the failure message when failure is set', async () => {
      const res = await request(app)
        .get('/create')
        .query({ name: 'Office Party', code: 'ABC', failure: 'true', message: 'Code taken' });
      expect(res.status).toBe(200);
      expect(res.text).toContain('Office Party');
      expect(res.text).toContain('Code taken');
    });

    it('escapes user-supplied text', async () => {
      const res = await request(app)
        .get('/create')
        .query({ name: '<script>alert(1)</script>' });
      expect(res.text).not.toContain('<script>alert(1)</script>');
    });
  });

  describe('GET /registration', () => {
    it('renders the registration form', async () => {
      connectWithEvents([{ code: 'ABC', name: 'Party' }]);
      const res = await request(app).get('/registration').query({ code: 'ABC' });
      expect(res.status).toBe(200);
      expect(res.text).toContain('Secret Santa - Register');
      expect(res.text).toContain('<form');
    });

    it('shows the failure message when failure is set', async () => {
      const res = await request(app)
        .get('/registration')
        .query({ failure: 'true', message: 'Bad email' });
      expect(res.status).toBe(200);
      expect(res.text).toContain('Bad email');
    });

    it('escapes user-supplied text', async () => {
      const res = await request(app)
        .get('/registration')
        .query({ interests: '<img src=x onerror=alert(1)>' });
      expect(res.text).not.toContain('<img src=x onerror=alert(1)>');
    });
  });

  describe('stylesheet loading', () => {
    it('loads the shared stylesheet from the head on form pages', async () => {
      const res = await request(app).get('/create');
      const [head, body] = res.text.split('</head>');
      ['tokens', 'base', 'components'].forEach((name) => {
        expect(head).toContain('href="/stylesheets/' + name + '.css"');
      });
      expect(head).not.toContain('/stylesheets/style.css');
      expect(body).not.toContain('<link');
      expect(res.text).not.toContain('registration.css');
    });

    it('does not load the removed registration stylesheet on any form page', async () => {
      const paths = ['/registration', '/manage', '/message-santa', '/report-received'];
      for (const url of paths) {
        const res = await request(app).get(url);
        expect(res.text).not.toContain('registration.css');
      }
    });
  });
});
