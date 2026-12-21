const { validateNewEvent, newEventFormValues } = require('../../services/new-event');
const { EVENT_NAME_MAX_LENGTH, EVENT_DESCRIPTION_MAX_LENGTH } = require('../../services/event-details');
const { PASSWORD_MAX_LENGTH } = require('../../services/validation');

describe('validateNewEvent', () => {
  const input = { name: ' Office Party ', code: ' abc_1 ', passwd: 'secret', description: ' Bring cookies ' };

  it('returns the trimmed name, the normalized code and the password as typed', () => {
    expect(validateNewEvent(input)).toEqual({
      valid: true,
      details: { name: 'Office Party', code: 'ABC_1', passwd: 'secret', description: 'Bring cookies' }
    });
  });

  it('leaves the password untrimmed so it matches what the organizer types later', () => {
    expect(validateNewEvent({ ...input, passwd: ' pass word ' }).details.passwd).toBe(' pass word ');
  });

  it('treats the description as optional', () => {
    const { description, ...withoutDescription } = input;
    expect(validateNewEvent(withoutDescription).details.description).toBe('');
  });

  it.each(['name', 'code', 'passwd'])('rejects a missing %s', (field) => {
    expect(validateNewEvent({ ...input, [field]: '  ' })).toEqual({
      valid: false,
      message: 'Missing required fields.'
    });
  });

  it('rejects a repeated field instead of throwing', () => {
    expect(validateNewEvent({ ...input, name: ['a', 'b'] })).toEqual({
      valid: false,
      message: 'Missing required fields.'
    });
  });

  it.each(['ab', '<script>abc', 'has space', 'x'.repeat(13)])('rejects the invalid code %p', (code) => {
    expect(validateNewEvent({ ...input, code })).toEqual({ valid: false, message: 'Invalid event code.' });
  });

  it('rejects a name that is too long', () => {
    const result = validateNewEvent({ ...input, name: 'x'.repeat(EVENT_NAME_MAX_LENGTH + 1) });
    expect(result.valid).toBe(false);
    expect(result.message).toContain(String(EVENT_NAME_MAX_LENGTH));
  });

  it('rejects a description that is too long', () => {
    const result = validateNewEvent({ ...input, description: 'x'.repeat(EVENT_DESCRIPTION_MAX_LENGTH + 1) });
    expect(result.valid).toBe(false);
    expect(result.message).toContain(String(EVENT_DESCRIPTION_MAX_LENGTH));
  });

  it('rejects a password that is too long', () => {
    expect(validateNewEvent({ ...input, passwd: 'x'.repeat(PASSWORD_MAX_LENGTH + 1) }).valid).toBe(false);
  });

  it('does not throw without input', () => {
    expect(validateNewEvent(undefined).valid).toBe(false);
  });
});

describe('newEventFormValues', () => {
  it('copies the name, code and description but never the password', () => {
    const values = newEventFormValues({ name: 'Party', code: 'abc', description: 'Fun', passwd: 'secret' });
    expect(values).toEqual({ name: 'Party', code: 'abc', description: 'Fun' });
  });

  it('turns non-string values into empty strings', () => {
    expect(newEventFormValues({ name: ['a'], code: { $ne: '' } })).toEqual({ name: '', code: '', description: '' });
  });
});
