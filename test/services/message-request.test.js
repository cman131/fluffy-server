const { MESSAGE_MAX_LENGTH, EMAIL_MAX_LENGTH, NAME_MAX_LENGTH } = require('../../services/validation');
const {
  validateSantaMessage,
  validateParticipantMessage,
  santaMessageFormValues,
  participantMessageFormValues,
  findSantaMessageParties,
  findParticipantByName
} = require('../../services/message-request');

describe('validateSantaMessage', () => {
  const input = { email: ' ann@x.com ', messagebody: 'Hello', code: 'abc' };

  it('returns trimmed details when every field is valid', () => {
    expect(validateSantaMessage(input)).toEqual({
      valid: true,
      details: { email: 'ann@x.com', messagebody: 'Hello' }
    });
  });

  it.each(['email', 'messagebody'])('rejects a missing %s', (field) => {
    expect(validateSantaMessage({ ...input, [field]: '   ' })).toEqual({
      valid: false,
      message: 'Missing required fields.'
    });
  });

  it('rejects an invalid email address', () => {
    expect(validateSantaMessage({ ...input, email: 'nope' })).toEqual({
      valid: false,
      message: 'Invalid email address.'
    });
  });

  it('rejects non-string values such as injected operator objects', () => {
    const result = validateSantaMessage({ ...input, email: { $ne: '' } });
    expect(result.valid).toBe(false);
    expect(result.message).toBe('Missing required fields.');
  });

  it('does not throw without input', () => {
    expect(validateSantaMessage(undefined).valid).toBe(false);
  });

  it('accepts a message exactly at the length limit', () => {
    expect(validateSantaMessage({ ...input, messagebody: 'x'.repeat(MESSAGE_MAX_LENGTH) }).valid).toBe(true);
  });

  it('rejects a message over the length limit', () => {
    expect(validateSantaMessage({ ...input, messagebody: 'x'.repeat(MESSAGE_MAX_LENGTH + 1) })).toEqual({
      valid: false,
      message: 'Message must be ' + MESSAGE_MAX_LENGTH + ' characters or fewer.'
    });
  });

  it('rejects an email address over the length limit', () => {
    const email = 'a'.repeat(EMAIL_MAX_LENGTH) + '@x.com';
    expect(validateSantaMessage({ ...input, email }).valid).toBe(false);
  });
});

describe('validateParticipantMessage', () => {
  const input = { recipient: ' Sam Roe ', messagebody: 'Hello', code: 'abc' };

  it('returns trimmed details when every field is present', () => {
    expect(validateParticipantMessage(input)).toEqual({
      valid: true,
      details: { recipient: 'Sam Roe', messagebody: 'Hello' }
    });
  });

  it.each(['recipient', 'messagebody'])('rejects a missing %s', (field) => {
    expect(validateParticipantMessage({ ...input, [field]: '' })).toEqual({
      valid: false,
      message: 'Missing required fields.'
    });
  });

  it('rejects non-string values', () => {
    expect(validateParticipantMessage({ ...input, recipient: ['a'] }).valid).toBe(false);
  });

  it('rejects a message over the length limit', () => {
    expect(validateParticipantMessage({ ...input, messagebody: 'x'.repeat(MESSAGE_MAX_LENGTH + 1) })).toEqual({
      valid: false,
      message: 'Message must be ' + MESSAGE_MAX_LENGTH + ' characters or fewer.'
    });
  });

  it('rejects a recipient name over the length limit', () => {
    expect(validateParticipantMessage({ ...input, recipient: 'x'.repeat(NAME_MAX_LENGTH + 1) }).valid).toBe(false);
  });
});

describe('message form values', () => {
  it('copies only the Santa form fields, as strings, without the code', () => {
    expect(santaMessageFormValues({ email: 'a@b.com', messagebody: 'hi', code: 'ABC', passwd: 'secret' }))
      .toEqual({ email: 'a@b.com', messagebody: 'hi' });
    expect(santaMessageFormValues({ email: { $ne: '' } })).toEqual({ email: '', messagebody: '' });
  });

  it('copies only the participant form fields, as strings', () => {
    expect(participantMessageFormValues({ recipient: 'Sam', messagebody: 'hi', extra: 'x' }))
      .toEqual({ recipient: 'Sam', messagebody: 'hi' });
    expect(participantMessageFormValues(undefined)).toEqual({ recipient: '', messagebody: '' });
  });
});

describe('findSantaMessageParties', () => {
  const assignments = [
    { name: 'Ann', email: 'ann@x.com' },
    { name: 'Bob', email: ' BOB@x.com ' },
    { name: 'Cat', email: 'cat@x.com' }
  ];

  it('finds the sender and the person who is buying for them', () => {
    const parties = findSantaMessageParties(assignments, 'bob@X.com');
    expect(parties.sender.name).toBe('Bob');
    expect(parties.receiver.name).toBe('Ann');
  });

  it('wraps around to the last participant for the first sender', () => {
    expect(findSantaMessageParties(assignments, 'ann@x.com').receiver.name).toBe('Cat');
  });

  it('returns null when the email is not in the assignments', () => {
    expect(findSantaMessageParties(assignments, 'zed@x.com')).toBeNull();
  });
});

describe('findParticipantByName', () => {
  const participants = [{ name: 'Pat Doe' }, { name: ' Sam Roe ' }];

  it('matches ignoring case and surrounding whitespace', () => {
    expect(findParticipantByName(participants, 'sam roe')).toBe(participants[1]);
  });

  it('returns null when nobody matches', () => {
    expect(findParticipantByName(participants, 'Lee')).toBeNull();
  });
});
