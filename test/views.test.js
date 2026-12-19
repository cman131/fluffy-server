const request = require('supertest');
const app = require('../app');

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
});
