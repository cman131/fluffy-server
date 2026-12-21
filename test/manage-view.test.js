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

  describe('edit participant dialog', () => {
    const people = [
      { _id: 'p1', name: 'Pat Doe', spouse: 'p2', address: '1 Main St', interests: 'knitting' },
      { _id: 'p2', name: 'Sam <b>Roe</b>', address: '2 Side St' }
    ];
    const load = async () => {
      mockDatabase({ event: { code: 'ABC', name: 'Office Party' }, participants: people });
      return request(app).get('/manage').query({ code: 'abc' });
    };
    const dialogHtml = (html) => {
      const start = html.indexOf('<dialog id="edit-participant-dialog"');
      return html.slice(start, html.indexOf('</dialog>', start));
    };

    it('renders one shared dialog however many participants there are', async () => {
      const res = await load();
      expect(res.text.match(/<dialog id="edit-participant-dialog"/g)).toHaveLength(1);
      expect(res.text).toMatch(/<dialog[^>]*id="edit-participant-dialog"[^>]*aria-labelledby="edit-participant-heading"/);
      expect(res.text).toMatch(/<h2[^>]*id="edit-participant-heading"/);
    });

    it('keeps each Update link as a plain link and gives it the data to fill the dialog', async () => {
      const res = await load();
      expect(res.text).toMatch(/<a [^>]*href="\/update-registration\?code=ABC&amp;participant_id=p1"[^>]*data-dialog-open="edit-participant-dialog"/);
      const link = res.text.match(/<a [^>]*participant_id=p1"[^>]*>/)[0];
      expect(link).toContain('data-participant-id="p1"');
      expect(link).toContain('data-participant-name="Pat Doe"');
      expect(link).toContain('data-participant-spouse="p2"');
      expect(link).toContain('data-participant-address="1 Main St"');
      expect(link).toContain('data-participant-interests="knitting"');
    });

    it('escapes participant text in the data attributes', async () => {
      const res = await load();
      expect(res.text).not.toContain('<b>Roe</b>');
      expect(res.text).toContain('data-participant-name="Sam &lt;b&gt;Roe&lt;/b&gt;"');
    });

    it('posts to /update-registration with the code, participant id and a required email', async () => {
      const dialog = dialogHtml((await load()).text);
      expect(dialog).toMatch(/<form action="\/update-registration" method="post">/);
      expect(dialog).toMatch(/<input[^>]*type="hidden"[^>]*name="code"[^>]*value="ABC"/);
      expect(dialog).toMatch(/<input[^>]*type="hidden"[^>]*name="participant_id"/);
      expect(dialog).toMatch(/<input(?=[^>]*type="email")(?=[^>]*name="email")[^>]*\srequired/);
      expect(dialog).toMatch(/<textarea[^>]*name="address"[^>]*required/);
      expect(dialog).toMatch(/<textarea[^>]*name="interests"/);
      expect(dialog).toMatch(/<input[^>]*type="submit"[^>]*value="Save changes"/);
      expect(dialog).toMatch(/<button[^>]*data-dialog-close[^>]*>Cancel<\/button>/);
    });

    it('contains a spouse picker whose ids do not collide with other fields', async () => {
      const res = await load();
      expect(dialogHtml(res.text)).toContain('class="spouse-picker"');
      const ids = res.text.match(/\sid="[^"]+"/g);
      expect(new Set(ids).size).toBe(ids.length);
      expect(res.text).toMatch(/<script[^>]*src="\/javascripts\/spouse-picker\.js"/);
    });

    it('loads the fill script before the generic dialog script', async () => {
      const res = await load();
      const fill = res.text.indexOf('/javascripts/edit-participant-dialog.js');
      const generic = res.text.indexOf('/javascripts/edit-dialog.js');
      expect(fill).toBeGreaterThan(-1);
      expect(fill).toBeLessThan(generic);
      expect(res.text).toMatch(/<script[^>]*src="\/javascripts\/edit-participant-dialog\.js"[^>]*defer/);
    });

    it('does not reopen on a normal load or show a stale banner', async () => {
      const dialog = dialogHtml((await load()).text);
      expect(dialog).not.toContain('data-reopen');
      expect(dialog).not.toContain('role="alert"');
    });

    it('is not rendered, and its script not loaded, once the event has started', async () => {
      mockDatabase({ event: { code: 'ABC', name: 'Office Party', santaAssignments: [{}] }, participants: people });
      const res = await request(app).get('/manage').query({ code: 'abc' });
      expect(res.text).not.toContain('edit-participant-dialog');
    });

    describe('after a failed save', () => {
      const path = require('path');
      const pug = require('pug');
      const render = (locals) => pug.renderFile(path.join(__dirname, '..', 'views', 'manage.pug'), Object.assign({
        title: 'T', code: 'ABC', name: 'Old', isStarted: false, participants: people
      }, locals));
      const failed = () => render({
        failure: 'Invalid email address.',
        editParticipantForm: {
          participant_id: 'p1', name: 'Typed Name', email: 'typed@x.com',
          address: 'Typed street', interests: 'Typed hobby', spouse: 'p2'
        }
      });

      it('reopens the participant dialog with the banner and what was typed', () => {
        const dialog = dialogHtml(failed());
        expect(dialog).toContain('data-reopen="true"');
        expect(dialog).toContain('role="alert"');
        expect(dialog).toContain('Invalid email address.');
        expect(dialog).toContain('value="Typed Name"');
        expect(dialog).toContain('value="typed@x.com"');
        expect(dialog).toContain('Typed street');
        expect(dialog).toContain('Typed hobby');
        expect(dialog).toMatch(/name="participant_id" value="p1"/);
        expect(dialog).toMatch(/class="spouse-picker" data-participant-id="p1" data-spouse-id="p2"/);
      });

      it('leaves the event dialog closed and without the participant failure', () => {
        const html = failed();
        const eventDialog = html.slice(html.indexOf('<dialog id="edit-event-dialog"'), html.indexOf('</dialog>'));
        expect(eventDialog).not.toContain('data-reopen');
        expect(eventDialog).not.toContain('Invalid email address.');
      });

      it('does not reopen the participant dialog for an event-details failure', () => {
        const html = render({ failure: 'Incorrect event password.', editForm: { name: 'x', description: '' } });
        expect(dialogHtml(html)).not.toContain('data-reopen');
        expect(dialogHtml(html)).not.toContain('Incorrect event password.');
        expect(html).toContain('data-reopen="true"');
      });

      it('escapes typed values', () => {
        const html = render({
          failure: 'x',
          editParticipantForm: { participant_id: '1', name: '"><b>x</b>', email: '', address: '<i>a</i>', interests: '', spouse: '' }
        });
        expect(html).not.toContain('<b>x</b>');
        expect(html).not.toContain('<i>a</i>');
      });
    });
  });

  describe('message dialogs', () => {
    const path = require('path');
    const pug = require('pug');
    const people = [
      { _id: 'p1', name: 'Pat Doe' },
      { _id: 'p2', name: 'Sam <b>Roe</b>' }
    ];
    const load = async (event) => {
      mockDatabase({
        event: event || { code: 'ABC', name: 'Office Party', santaAssignments: [{}] },
        participants: people
      });
      return request(app).get('/manage').query({ code: 'abc' });
    };
    const render = (locals) => pug.renderFile(path.join(__dirname, '..', 'views', 'manage.pug'), Object.assign({
      title: 'T', code: 'ABC', name: 'Old', isStarted: true, participants: people
    }, locals));
    const dialogHtml = (html, id) => {
      const start = html.indexOf('<dialog id="' + id + '"');
      return html.slice(start, html.indexOf('</dialog>', start));
    };

    it('renders one shared dialog for each action however many participants there are', async () => {
      const res = await load();
      expect(res.text.match(/<dialog id="message-santa-dialog"/g)).toHaveLength(1);
      expect(res.text.match(/<dialog id="message-participant-dialog"/g)).toHaveLength(1);
      expect(res.text).toMatch(/<dialog[^>]*id="message-santa-dialog"[^>]*aria-labelledby="message-santa-heading"/);
      expect(res.text).toMatch(/<dialog[^>]*id="message-participant-dialog"[^>]*aria-labelledby="message-participant-heading"/);
    });

    it('keeps the Message your Santa link as a plain link that opens its dialog', async () => {
      const res = await load();
      const link = res.text.match(/<a [^>]*href="\/message-santa\?code=ABC"[^>]*>/)[0];
      expect(link).toContain('data-dialog-open="message-santa-dialog"');
      expect(link).toContain('aria-label="Message your Santa"');
    });

    it('keeps each participant Message link as a plain link that carries the recipient', async () => {
      const res = await load();
      const link = res.text.match(/<a [^>]*href="\/message-participant\?code=ABC&amp;recipient=Pat%20Doe"[^>]*>/)[0];
      expect(link).toContain('data-dialog-open="message-participant-dialog"');
      expect(link).toContain('data-recipient="Pat Doe"');
      expect(res.text).toContain('data-recipient="Sam &lt;b&gt;Roe&lt;/b&gt;"');
      expect(res.text).not.toContain('<b>Roe</b>');
    });

    it('posts the Santa form to /message-santa with a hidden code, a required email and a required message', async () => {
      const dialog = dialogHtml((await load()).text, 'message-santa-dialog');
      expect(dialog).toMatch(/<form action="\/message-santa" method="post">/);
      expect(dialog).toMatch(/<input[^>]*type="hidden"[^>]*name="code"[^>]*value="ABC"/);
      expect(dialog).toMatch(/<input(?=[^>]*type="email")(?=[^>]*name="email")[^>]*\srequired/);
      expect(dialog).toMatch(/<textarea[^>]*name="messagebody"[^>]*required/);
      expect(dialog).toMatch(/<input[^>]*type="submit"[^>]*value="Send message"/);
      expect(dialog).toMatch(/<button[^>]*data-dialog-close[^>]*>Cancel<\/button>/);
    });

    it('posts the participant form to /message-participant with a hidden code and recipient', async () => {
      const dialog = dialogHtml((await load()).text, 'message-participant-dialog');
      expect(dialog).toMatch(/<form action="\/message-participant" method="post">/);
      expect(dialog).toMatch(/<input[^>]*type="hidden"[^>]*name="code"[^>]*value="ABC"/);
      expect(dialog).toMatch(/<input[^>]*type="hidden"[^>]*name="recipient"/);
      expect(dialog).toContain('data-message-recipient');
      expect(dialog).toMatch(/<textarea[^>]*name="messagebody"[^>]*required/);
      expect(dialog).toMatch(/<button[^>]*data-dialog-close[^>]*>Cancel<\/button>/);
    });

    it('uses ids that do not collide with each other or the other forms', async () => {
      const res = await load();
      const ids = res.text.match(/\sid="[^"]+"/g);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it('loads the fill script before the generic dialog script', async () => {
      const res = await load();
      const fill = res.text.indexOf('/javascripts/message-dialog.js');
      const generic = res.text.indexOf('/javascripts/edit-dialog.js');
      expect(fill).toBeGreaterThan(-1);
      expect(fill).toBeLessThan(generic);
      expect(res.text).toMatch(/<script[^>]*src="\/javascripts\/message-dialog\.js"[^>]*defer/);
    });

    it('does not reopen on a normal load or show a stale banner', async () => {
      const res = await load();
      expect(res.text).not.toContain('data-reopen');
      expect(res.text).not.toContain('role="alert"');
    });

    it('is not rendered, and its script not loaded, before the event has started', async () => {
      const res = await load({ code: 'ABC', name: 'Office Party' });
      expect(res.text).not.toContain('message-santa-dialog');
      expect(res.text).not.toContain('message-participant-dialog');
      expect(res.text).not.toContain('message-dialog.js');
    });

    describe('after a failed send', () => {
      const santaFailed = () => render({
        failure: 'Invalid email address.',
        messageSantaForm: { email: 'typed@x.com', messagebody: 'Typed words' }
      });
      const participantFailed = () => render({
        failure: 'Recipient unrecognized.',
        messageParticipantForm: { recipient: 'Pat Doe', messagebody: 'Typed words' }
      });

      it('reopens the Santa dialog with the banner and what was typed', () => {
        const dialog = dialogHtml(santaFailed(), 'message-santa-dialog');
        expect(dialog).toContain('data-reopen="true"');
        expect(dialog).toContain('role="alert"');
        expect(dialog).toContain('Invalid email address.');
        expect(dialog).toContain('value="typed@x.com"');
        expect(dialog).toContain('Typed words');
      });

      it('reopens the participant dialog with the banner, recipient and what was typed', () => {
        const dialog = dialogHtml(participantFailed(), 'message-participant-dialog');
        expect(dialog).toContain('data-reopen="true"');
        expect(dialog).toContain('Recipient unrecognized.');
        expect(dialog).toMatch(/name="recipient" value="Pat Doe"/);
        expect(dialog).toContain('Typed words');
      });

      it('reopens only the dialog that failed', () => {
        const santa = santaFailed();
        expect(dialogHtml(santa, 'message-participant-dialog')).not.toContain('data-reopen');
        expect(dialogHtml(santa, 'message-participant-dialog')).not.toContain('Invalid email address.');
        expect(dialogHtml(santa, 'edit-event-dialog')).not.toContain('data-reopen');
        expect(dialogHtml(santa, 'edit-event-dialog')).not.toContain('Invalid email address.');
        const participant = participantFailed();
        expect(dialogHtml(participant, 'message-santa-dialog')).not.toContain('data-reopen');
        expect(dialogHtml(participant, 'edit-event-dialog')).not.toContain('data-reopen');
      });

      it('does not reopen a message dialog for an event-details failure', () => {
        const html = render({ failure: 'Incorrect event password.', editForm: { name: 'x', description: '' } });
        expect(dialogHtml(html, 'message-santa-dialog')).not.toContain('data-reopen');
        expect(dialogHtml(html, 'message-participant-dialog')).not.toContain('data-reopen');
        expect(dialogHtml(html, 'edit-event-dialog')).toContain('data-reopen="true"');
      });

      it('renders the dialog for a failure on an event that has not started', () => {
        const html = render({
          isStarted: false,
          failure: 'This event has not started yet.',
          messageSantaForm: { email: 'a@b.com', messagebody: 'x' }
        });
        expect(dialogHtml(html, 'message-santa-dialog')).toContain('This event has not started yet.');
        expect(html).toContain('/javascripts/message-dialog.js');
      });

      it('escapes typed values', () => {
        const html = render({
          failure: 'x',
          messageSantaForm: { email: '"><b>x</b>', messagebody: '<i>a</i>' },
          messageParticipantForm: { recipient: '"><u>r</u>', messagebody: '<s>m</s>' }
        });
        ['<b>x</b>', '<i>a</i>', '<u>r</u>', '<s>m</s>'].forEach((raw) => {
          expect(html).not.toContain(raw);
        });
      });
    });
  });

  describe('report dialogs', () => {
    const path = require('path');
    const pug = require('pug');
    const people = [
      { _id: 'p1', name: 'Pat Doe' },
      { _id: 'p2', name: 'Sam <b>Roe</b>' }
    ];
    const load = async (event) => {
      mockDatabase({
        event: event || { code: 'ABC', name: 'Office Party', santaAssignments: [{}] },
        participants: people
      });
      return request(app).get('/manage').query({ code: 'abc' });
    };
    const render = (locals) => pug.renderFile(path.join(__dirname, '..', 'views', 'manage.pug'), Object.assign({
      title: 'T', code: 'ABC', name: 'Old', isStarted: true, participants: people
    }, locals));
    const dialogHtml = (html, id) => {
      const start = html.indexOf('<dialog id="' + id + '"');
      return html.slice(start, html.indexOf('</dialog>', start));
    };

    it('renders one shared dialog for each report however many participants there are', async () => {
      const res = await load();
      expect(res.text.match(/<dialog id="report-shipping-dialog"/g)).toHaveLength(1);
      expect(res.text.match(/<dialog id="report-received-dialog"/g)).toHaveLength(1);
      expect(res.text).toMatch(/<dialog[^>]*id="report-shipping-dialog"[^>]*aria-labelledby="report-shipping-heading"/);
      expect(res.text).toMatch(/<dialog[^>]*id="report-received-dialog"[^>]*aria-labelledby="report-received-heading"/);
    });

    it('keeps both report links as plain links that open their dialogs', async () => {
      const res = await load();
      const shipping = res.text.match(/<a [^>]*href="\/report-shipping\?code=ABC"[^>]*>/)[0];
      const received = res.text.match(/<a [^>]*href="\/report-received\?code=ABC"[^>]*>/)[0];
      expect(shipping).toContain('data-dialog-open="report-shipping-dialog"');
      expect(received).toContain('data-dialog-open="report-received-dialog"');
    });

    it('posts the shipping form with a hidden code, recipient dropdown, a required email and an optional estimate', async () => {
      const dialog = dialogHtml((await load()).text, 'report-shipping-dialog');
      expect(dialog).toMatch(/<form action="\/report-shipping" method="post">/);
      expect(dialog).toMatch(/<input[^>]*type="hidden"[^>]*name="code"[^>]*value="ABC"/);
      expect(dialog).toMatch(/<select[^>]*name="recipient"[^>]*required/);
      expect(dialog).toMatch(/<option[^>]*value=""[^>]*disabled/);
      expect(dialog).toMatch(/<option[^>]*value="Pat Doe"/);
      expect(dialog).not.toMatch(/type="radio"/);
      expect(dialog).toContain('value="Sam &lt;b&gt;Roe&lt;/b&gt;"');
      expect(dialog).not.toContain('<b>Roe</b>');
      expect(dialog).toMatch(/<input(?=[^>]*type="email")(?=[^>]*name="email")[^>]*\srequired/);
      expect(dialog).toMatch(/<input(?=[^>]*type="date")(?=[^>]*name="deliveryestimate")/);
      expect(dialog).not.toMatch(/<input(?=[^>]*name="deliveryestimate")[^>]*\srequired/);
      expect(dialog).toMatch(/<input[^>]*type="submit"[^>]*value="Report shipping"/);
      expect(dialog).toMatch(/<button[^>]*data-dialog-close[^>]*>Cancel<\/button>/);
    });

    it('posts the received form with a hidden code and a required email', async () => {
      const dialog = dialogHtml((await load()).text, 'report-received-dialog');
      expect(dialog).toMatch(/<form action="\/report-received" method="post">/);
      expect(dialog).toMatch(/<input[^>]*type="hidden"[^>]*name="code"[^>]*value="ABC"/);
      expect(dialog).toMatch(/<input(?=[^>]*type="email")(?=[^>]*name="email")[^>]*\srequired/);
      expect(dialog).toMatch(/<button[^>]*data-dialog-close[^>]*>Cancel<\/button>/);
    });

    it('uses ids that do not collide with each other or the other forms', async () => {
      const res = await load();
      const ids = res.text.match(/\sid="[^"]+"/g);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it('loads the fill script before the generic dialog script', async () => {
      const res = await load();
      const fill = res.text.indexOf('/javascripts/report-dialog.js');
      const generic = res.text.indexOf('/javascripts/edit-dialog.js');
      expect(fill).toBeGreaterThan(-1);
      expect(fill).toBeLessThan(generic);
      expect(res.text).toMatch(/<script[^>]*src="\/javascripts\/report-dialog\.js"[^>]*defer/);
    });

    it('does not reopen on a normal load or show a stale banner', async () => {
      const res = await load();
      expect(res.text).not.toContain('data-reopen');
      expect(res.text).not.toContain('role="alert"');
    });

    it('is not rendered, and its script not loaded, before the event has started', async () => {
      const res = await load({ code: 'ABC', name: 'Office Party' });
      expect(res.text).not.toContain('report-shipping-dialog');
      expect(res.text).not.toContain('report-received-dialog');
      expect(res.text).not.toContain('report-dialog.js');
    });

    describe('after a failed report', () => {
      const shippingFailed = () => render({
        failure: 'Invalid email address.',
        reportShippingForm: { recipient: 'Pat Doe', email: 'typed@x.com', deliveryestimate: '2026-12-24' }
      });
      const receivedFailed = () => render({
        failure: 'Email unrecognized.',
        reportReceivedForm: { email: 'typed@x.com' }
      });

      it('reopens the shipping dialog with the banner and what was typed', () => {
        const dialog = dialogHtml(shippingFailed(), 'report-shipping-dialog');
        expect(dialog).toContain('data-reopen="true"');
        expect(dialog).toContain('role="alert"');
        expect(dialog).toContain('Invalid email address.');
        expect(dialog).toContain('value="typed@x.com"');
        expect(dialog).toContain('value="2026-12-24"');
        expect(dialog).toMatch(/<option[^>]*value="Pat Doe"[^>]*selected/);
        expect(dialog).not.toMatch(/<option[^>]*value="Sam[^>]*selected/);
      });

      it('reopens the received dialog with the banner and the typed email', () => {
        const dialog = dialogHtml(receivedFailed(), 'report-received-dialog');
        expect(dialog).toContain('data-reopen="true"');
        expect(dialog).toContain('Email unrecognized.');
        expect(dialog).toContain('value="typed@x.com"');
      });

      it('reopens only the dialog that failed', () => {
        const shipping = shippingFailed();
        ['report-received-dialog', 'message-santa-dialog', 'message-participant-dialog', 'edit-event-dialog'].forEach((id) => {
          expect(dialogHtml(shipping, id)).not.toContain('data-reopen');
          expect(dialogHtml(shipping, id)).not.toContain('Invalid email address.');
        });
        const received = receivedFailed();
        ['report-shipping-dialog', 'message-santa-dialog', 'message-participant-dialog', 'edit-event-dialog'].forEach((id) => {
          expect(dialogHtml(received, id)).not.toContain('data-reopen');
          expect(dialogHtml(received, id)).not.toContain('Email unrecognized.');
        });
      });

      it('does not reopen a report dialog for an event-details or message failure', () => {
        const eventFailed = render({ failure: 'Incorrect event password.', editForm: { name: 'x', description: '' } });
        expect(dialogHtml(eventFailed, 'report-shipping-dialog')).not.toContain('data-reopen');
        expect(dialogHtml(eventFailed, 'report-received-dialog')).not.toContain('data-reopen');
        const messageFailed = render({ failure: 'Nope.', messageSantaForm: { email: 'a@b.com', messagebody: 'x' } });
        expect(dialogHtml(messageFailed, 'report-shipping-dialog')).not.toContain('data-reopen');
        expect(dialogHtml(messageFailed, 'report-received-dialog')).not.toContain('data-reopen');
      });

      it('renders the dialog for a failure on an event that has not started', () => {
        const html = render({
          isStarted: false,
          failure: 'This event has not started yet.',
          reportShippingForm: { recipient: 'Pat Doe', email: 'a@b.com', deliveryestimate: '' }
        });
        expect(dialogHtml(html, 'report-shipping-dialog')).toContain('This event has not started yet.');
        expect(html).toContain('/javascripts/report-dialog.js');
      });

      it('escapes typed values', () => {
        const html = render({
          failure: 'x',
          reportShippingForm: { recipient: '"><u>r</u>', email: '"><b>x</b>', deliveryestimate: '<i>d</i>' },
          reportReceivedForm: { email: '<s>m</s>' }
        });
        ['<b>x</b>', '<i>d</i>', '<u>r</u>', '<s>m</s>'].forEach((raw) => {
          expect(html).not.toContain(raw);
        });
      });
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
