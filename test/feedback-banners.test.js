jest.mock('../config', () => ({ smtpUser: 'test@example.com', smtpPass: 'x', url: 'mongodb://mock' }), { virtual: true });

const fs = require('fs');
const path = require('path');
const request = require('supertest');
const { MongoClient } = require('mongodb');
const app = require('../app');

function readProjectFile(...parts) {
  return fs.readFileSync(path.join(__dirname, '..', ...parts), 'utf8');
}

function mockDatabase({ events, participants }) {
  const collections = { events, participants };
  const db = {
    collection: (name) => ({
      find: () => ({ toArray: () => Promise.resolve(collections[name]) })
    })
  };
  const client = { db: () => db, close: jest.fn().mockResolvedValue(undefined) };
  jest.spyOn(MongoClient, 'connect').mockResolvedValue(client);
}

describe('GET /manage success notices', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    ['iscreation', 'Event created'],
    ['isaddition', 'Participant added'],
    ['isupdated', 'Registration updated'],
    ['isshipped', 'Shipping reported'],
    ['isreceived', 'Gift receipt reported']
  ])('shows a status banner with specific wording for %s', async (flag, message) => {
    mockDatabase({ events: [{ code: 'ABC', name: 'Office Party' }], participants: [] });
    const res = await request(app).get('/manage').query({ code: 'abc', [flag]: 'true' });
    expect(res.text).toMatch(/<div class="banner success" role="status">/);
    expect(res.text).toContain(message);
    expect(res.text).not.toContain('Successfully');
  });

  it('shows no banner when there is no flag', async () => {
    mockDatabase({ events: [{ code: 'ABC', name: 'Office Party' }], participants: [] });
    const res = await request(app).get('/manage').query({ code: 'abc' });
    expect(res.text).not.toContain('class="banner');
  });

  it('announces the event-not-found failure banner with role=alert', async () => {
    mockDatabase({ events: [], participants: [] });
    const res = await request(app).get('/manage').query({ code: 'abc' });
    expect(res.text).toMatch(/<div class="banner failure" role="alert">/);
    expect(res.text).toContain('Event Not Found.');
  });
});

describe('banner mixin', () => {
  it('is defined once in the layout and no view hand-rolls a banner div', () => {
    expect(readProjectFile('views', 'layout.pug')).toMatch(/mixin banner\(/);
    [
      'create', 'registration', 'update-registration', 'message-participant',
      'message-santa', 'report-received', 'report-shipping', 'choose', 'manage'
    ].forEach((name) => {
      expect(readProjectFile('views', name + '.pug')).not.toMatch(/div\.banner/);
    });
  });
});

describe('error page', () => {
  it('shows a friendly 404 with a link home and no empty heading or pre', async () => {
    const res = await request(app).get('/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.text).toContain('Page not found');
    expect(res.text).toMatch(/<a[^>]*href="\/"[^>]*>Back to home<\/a>/);
    expect(res.text).not.toMatch(/<h2><\/h2>/);
    expect(res.text).not.toMatch(/<pre><\/pre>/);
  });
});

describe('banner styles', () => {
  const style = readProjectFile('public', 'stylesheets', 'style.css');

  it('does not use the invalid inset shorthand or low-contrast light-green text', () => {
    expect(style).not.toMatch(/border:\s*inset/);
    expect(style).not.toMatch(/rgb\(94,\s*216,\s*94\)/);
  });

  it('gives banners vertical padding, a max-width, and a left border', () => {
    expect(style).toMatch(/\.banner\s*\{[^}]*max-width:/);
    expect(style).toMatch(/\.banner\s*\{[^}]*padding:\s*10px/);
    expect(style).toMatch(/\.banner\s*\{[^}]*border-left:\s*4px solid/);
  });
});
