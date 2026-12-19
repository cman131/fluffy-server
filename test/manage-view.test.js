process.env.SMTP_USER = 'test@example.com';
process.env.SMTP_PASS = 'x';
process.env.MONGODB_URI = 'mongodb://mock';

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
    expect(res.text).toMatch(/<a class="btn-link" href="\/registration\?code=ABC">Register<\/a>/);
    expect(res.text).not.toContain('<form action="/registration"');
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
      expect(res.text).toContain('href="/report-shipping?code=ABC"');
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

    it('offers one Report a shipment action instead of a button per participant', async () => {
      const res = await load();
      expect(res.text).not.toContain('Report gift shipped');
      const links = res.text.match(/href="\/report-shipping\?code=ABC"/g) || [];
      expect(links).toHaveLength(1);
      const actions = res.text.indexOf('Active Event Actions');
      const participants = res.text.indexOf('Participants (');
      expect(res.text.indexOf('/report-shipping')).toBeGreaterThan(actions);
      expect(res.text.indexOf('/report-shipping')).toBeLessThan(participants);
      expect(res.text).toContain('Report a shipment');
    });

    it('shows shipping progress in the state strip', async () => {
      const res = await load();
      expect(res.text).toMatch(/<section class="state-strip"[^>]*>/);
      expect(res.text).toMatch(/<span class="state-label started">Started<\/span>/);
      expect(res.text).toContain('2 of 3 shipped');
      expect(res.text).toContain('1 received');
    });

    it('shows the estimated delivery inline without hover handlers or popups', async () => {
      const res = await load();
      expect(res.text).toContain('Est. delivery: Dec 20');
      expect(res.text).not.toContain('onmouseenter');
      expect(res.text).not.toContain('onmouseleave');
      expect(res.text).not.toContain('delivery-popup');
    });

    it('labels icon links and uses inline SVG icons instead of glyph characters', async () => {
      const res = await load();
      expect(res.text).toContain('aria-label="Message Pat Doe"');
      expect(res.text).toContain('aria-label="Message your Santa"');
      expect(res.text).not.toMatch(/&#9993|&#9998|✉|✎/);
      expect(res.text).toMatch(/<svg class="icon"[^>]*fill="currentColor"[^>]*aria-hidden="true"/);
      expect(res.text).not.toContain('email-icon');
    });

    it('pairs the participant message icon with visible text', async () => {
      const res = await load();
      expect(res.text).toMatch(/aria-label="Message Pat Doe"[^>]*><svg[\s\S]*?<\/svg><span>Message<\/span>/);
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
    it('show Launch directly with the code encoded in the action URL', async () => {
      mockDatabase({
        event: { code: 'ABC', name: 'Office Party' },
        participants: []
      });
      const res = await request(app).get('/manage').query({ code: 'abc' });
      expect(res.text).not.toContain('<summary>Organizer actions</summary>');
      expect(res.text).toContain('action="/start?code=ABC"');
      expect(res.text).toContain('value="Launch"');
    });

    it('keep a masked password and reset warning once started', async () => {
      mockDatabase({
        event: { code: 'ABC', name: 'Office Party', santaAssignments: [{}] },
        participants: []
      });
      const res = await request(app).get('/manage').query({ code: 'abc' });
      expect(res.text).not.toContain('<summary>Organizer actions</summary>');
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
      expect(res.text).toMatch(/<section class="panel" aria-labelledby="event-details-heading">/);
      expect(res.text).toMatch(/<section class="panel" aria-labelledby="participants-heading">/);
      expect(res.text).toMatch(/<section class="panel" aria-labelledby="organizer-heading">/);
    });
  });

  describe('edit event details', () => {
    const load = async () => {
      mockDatabase({
        event: { code: 'ABC', name: 'Office Party', description: 'Bring snacks' },
        participants: []
      });
      return request(app).get('/manage').query({ code: 'abc' });
    };

    it('offers an Edit event details button wired to the dialog', async () => {
      const res = await load();
      expect(res.text).toMatch(/<button[^>]*data-dialog-open="edit-event-dialog"[^>]*>Edit event details<\/button>/);
      expect(res.text).toMatch(/<button[^>]*type="button"/);
    });

    it('renders a native dialog with an accessible name', async () => {
      const res = await load();
      expect(res.text).toMatch(/<dialog[^>]*id="edit-event-dialog"[^>]*aria-labelledby="edit-event-heading"/);
      expect(res.text).toMatch(/<h2[^>]*id="edit-event-heading"[^>]*>Edit event details<\/h2>/);
    });

    it('keeps the dialog outside the launch form', async () => {
      const res = await load();
      const startFormEnd = res.text.indexOf('</form>', res.text.indexOf('action="/start?code=ABC"'));
      expect(res.text.indexOf('<dialog')).toBeGreaterThan(startFormEnd);
    });

    it('posts name, description and a masked password to /edit-event for this event', async () => {
      const res = await load();
      const dialog = res.text.slice(res.text.indexOf('<dialog'), res.text.indexOf('</dialog>'));
      expect(dialog).toContain('action="/edit-event?code=ABC"');
      expect(dialog).toContain('method="post"');
      expect(dialog).toMatch(/<input[^>]*name="name"[^>]*value="Office Party"[^>]*required/);
      expect(dialog).toMatch(/<textarea[^>]*name="description"[^>]*>Bring snacks<\/textarea>/);
      expect(dialog).toMatch(/<input[^>]*type="password"[^>]*name="passwd"|<input[^>]*name="passwd"[^>]*type="password"/);
      expect(dialog).toContain('autocomplete="current-password"');
    });

    it('uses ids that do not collide with the launch form password field', async () => {
      const res = await load();
      const ids = res.text.match(/\sid="[^"]+"/g);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it('limits the fields to the server-side maximum lengths', async () => {
      const res = await load();
      expect(res.text).toMatch(/<input[^>]*name="name"[^>]*maxlength="100"/);
      expect(res.text).toMatch(/<textarea[^>]*name="description"[^>]*maxlength="1000"/);
    });

    it('has a Cancel button and loads the deferred dialog script', async () => {
      const res = await load();
      expect(res.text).toMatch(/<button[^>]*data-dialog-close[^>]*>Cancel<\/button>/);
      expect(res.text).toMatch(/<script[^>]*src="\/javascripts\/edit-dialog\.js"[^>]*defer/);
    });

    it('does not ask to reopen the dialog on a normal load', async () => {
      const res = await load();
      expect(res.text).not.toContain('data-reopen');
    });

    it('escapes user text and prefilled values', async () => {
      mockDatabase({
        event: { code: 'ABC', name: '<b>x</b>', description: '<script>alert(1)</script>' },
        participants: []
      });
      const res = await request(app).get('/manage').query({ code: 'abc' });
      expect(res.text).not.toContain('<script>alert(1)</script>');
      expect(res.text).not.toContain('<b>x</b>');
    });

    it('shows the failure banner inside the dialog and asks to reopen it', () => {
      const path = require('path');
      const pug = require('pug');
      const html = pug.renderFile(path.join(__dirname, '..', 'views', 'manage.pug'), {
        title: 'T',
        code: 'ABC',
        name: 'Old',
        isStarted: false,
        failure: 'Incorrect event password.',
        editForm: { name: 'Typed name', description: 'Typed blurb' }
      });
      const dialog = html.slice(html.indexOf('<dialog'), html.indexOf('</dialog>'));
      expect(dialog).toContain('data-reopen="true"');
      expect(dialog).toContain('role="alert"');
      expect(dialog).toContain('Incorrect event password.');
      expect(dialog).toContain('value="Typed name"');
      expect(dialog).toContain('Typed blurb');
      expect(html).not.toContain('value="Old"');
    });

    it('tells visitors without JavaScript that editing needs it', async () => {
      const res = await load();
      expect(res.text).toMatch(/<noscript>[^<]*requires JavaScript/);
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
