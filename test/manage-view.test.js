jest.mock('../config', () => ({ smtpUser: 'test@example.com', smtpPass: 'x', url: 'mongodb://mock' }), { virtual: true });

const request = require('supertest');
const { MongoClient } = require('mongodb');
const app = require('../app');

function mockDatabase({ event, participants }) {
  const collections = {
    events: [event],
    participants: participants
  };
  const db = {
    collection: (name) => ({
      find: () => ({ toArray: () => Promise.resolve(collections[name]) })
    })
  };
  const client = { db: () => db, close: jest.fn().mockResolvedValue(undefined) };
  jest.spyOn(MongoClient, 'connect').mockResolvedValue(client);
}

describe('GET /manage view', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders the choose page when no code is given', async () => {
    const res = await request(app).get('/manage');
    expect(res.status).toBe(200);
    expect(res.text).toContain('Choose Event');
  });

  it('renders interpolated links and the register button when the event has not started', async () => {
    mockDatabase({
      event: { code: 'ABC', name: 'Office Party', description: 'Fun' },
      participants: [{ _id: 'p1', name: 'Pat Doe' }]
    });
    const res = await request(app).get('/manage').query({ code: 'abc' });
    expect(res.status).toBe(200);
    expect(res.text).toContain('Office Party');
    expect(res.text).toContain('<form action="/registration" method="get">');
    expect(res.text).toContain('<input type="hidden" name="code" value="ABC">');
    expect(res.text).not.toContain('onclick');
    expect(res.text).toContain('href="/update-registration?code=ABC&amp;participant_id=p1"');
    expect(res.text).toContain('value="Launch"');
    expect(res.text).not.toContain('#{');
  });

  describe('when the event has started', () => {
    const started = () => mockDatabase({
      event: { code: 'ABC', name: 'Office Party', santaAssignments: [{}] },
      participants: [
        { _id: 'p1', name: 'Pat Doe', giftShipped: true, estimatedDeliveryDate: 'Dec 20' },
        { _id: 'p2', name: 'Sam Roe' },
        { _id: 'p3', name: 'Lee Poe', giftShipped: true, giftReceived: true }
      ]
    });
    const load = async () => {
      started();
      return request(app).get('/manage').query({ code: 'abc' });
    };

    it('renders action links and the resend button', async () => {
      const res = await load();
      expect(res.status).toBe(200);
      expect(res.text).toContain('href="/message-santa?code=ABC"');
      expect(res.text).toContain('href="/message-participant?code=ABC&amp;recipient=Pat%20Doe"');
      expect(res.text).toContain('href="/report-shipping?code=ABC&amp;recipient=Sam%20Roe"');
      expect(res.text).toContain('value="Resend emails"');
      expect(res.text).not.toContain('#{');
    });

    it('shows status as text pills rather than color-only dots', async () => {
      const res = await load();
      expect(res.text).not.toContain('badge-icon');
      expect(res.text).toMatch(/<span class="status-pill shipped">Shipped<\/span>/);
      expect(res.text).toMatch(/<span class="status-pill waiting">Awaiting shipping<\/span>/);
      expect(res.text).toMatch(/<span class="status-pill received">Received<\/span>/);
    });

    it('shows the estimated delivery inline without hover handlers or popups', async () => {
      const res = await load();
      expect(res.text).toContain('Est. delivery: Dec 20');
      expect(res.text).not.toContain('onmouseenter');
      expect(res.text).not.toContain('onmouseleave');
      expect(res.text).not.toContain('delivery-popup');
    });

    it('labels icon links and terminates the character entities', async () => {
      const res = await load();
      expect(res.text).toContain('aria-label="Message Pat Doe"');
      expect(res.text).toContain('aria-label="Message your Santa"');
      expect(res.text).not.toMatch(/&#9993(?!;)/);
      expect(res.text).not.toMatch(/&#9998(?!;)/);
    });

    it('offers Report gift received once, in the active event actions', async () => {
      const res = await load();
      const links = res.text.match(/href="\/report-received\?code=ABC"/g) || [];
      expect(links).toHaveLength(1);
      const actions = res.text.indexOf('Active Event Actions');
      const participants = res.text.indexOf('Participants (');
      expect(res.text.indexOf('/report-received')).toBeGreaterThan(actions);
      expect(res.text.indexOf('/report-received')).toBeLessThan(participants);
    });
  });

  describe('organizer actions', () => {
    it('are collapsed in a details block with a masked password and reset warning', async () => {
      mockDatabase({
        event: { code: 'ABC', name: 'Office Party', santaAssignments: [{}] },
        participants: []
      });
      const res = await request(app).get('/manage').query({ code: 'abc' });
      expect(res.text).toMatch(/<details[^>]*>\s*<summary>Organizer actions<\/summary>/);
      expect(res.text).toMatch(/<input[^>]*name="passwd"[^>]*type="password"|<input[^>]*type="password"[^>]*name="passwd"/);
      expect(res.text).toContain('This will reassign every Santa and resend all emails');
      expect(res.text).toContain('autocomplete="current-password"');
    });
  });

  describe('registration link', () => {
    it('renders a copy control next to the event code', async () => {
      mockDatabase({
        event: { code: 'ABC', name: 'Office Party' },
        participants: []
      });
      const res = await request(app).get('/manage').query({ code: 'abc' });
      expect(res.text).toContain('data-copy-path="/registration?code=ABC"');
      expect(res.text).toContain('Copy registration link');
      expect(res.text).toContain('/javascripts/copy-link.js');
    });
  });

  describe('sections', () => {
    it('groups the page into event details, participants and organizer sections', async () => {
      mockDatabase({ event: { code: 'ABC', name: 'Office Party' }, participants: [] });
      const res = await request(app).get('/manage').query({ code: 'abc' });
      expect(res.text).toMatch(/<section class="card" aria-labelledby="event-details-heading">/);
      expect(res.text).toMatch(/<section class="card" aria-labelledby="participants-heading">/);
      expect(res.text).toMatch(/<section class="card" aria-labelledby="organizer-heading">/);
    });
  });

  describe('view rendering', () => {
    const path = require('path');
    const pug = require('pug');
    const file = path.join(__dirname, '..', 'views', 'manage.pug');

    it('does not throw when participants is undefined', () => {
      expect(() => pug.renderFile(file, { title: 'T', code: 'ABC', isStarted: false })).not.toThrow();
    });

    it('shows an empty-state message when participants is undefined', () => {
      const html = pug.renderFile(file, { title: 'T', code: 'ABC', isStarted: false });
      expect(html).toContain('No one has registered yet');
    });
  });
});
