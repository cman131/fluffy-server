const { buildReplyNote, buildReceivedNote } = require('../../services/email-notes');

describe('buildReplyNote', () => {
  it('links to the manage page for the event', () => {
    expect(buildReplyNote('https://santa.example.com', 'ABC')).toBe(
      'Do not reply to this email. Instead use the site to send a message back: ' +
      'https://santa.example.com/manage?code=ABC'
    );
  });

  it('produces the same link when the base url has a trailing slash', () => {
    expect(buildReplyNote('https://santa.example.com/', 'ABC'))
      .toBe(buildReplyNote('https://santa.example.com', 'ABC'));
  });

  it('url-encodes the event code', () => {
    expect(buildReplyNote('https://santa.example.com', 'A&B'))
      .toContain('/manage?code=A%26B');
  });

  it('never contains "undefined"', () => {
    expect(() => buildReplyNote(undefined, 'ABC')).toThrow(/SITE_BASE_URL/);
  });
});

describe('buildReceivedNote', () => {
  it('links to the manage page for the event', () => {
    expect(buildReceivedNote('https://santa.example.com/', 'ABC')).toBe(
      'And make sure you report it as received on the site once you have it: ' +
      'https://santa.example.com/manage?code=ABC'
    );
  });
});
