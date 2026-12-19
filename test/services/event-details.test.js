const {
  validateEventDetails,
  EVENT_NAME_MAX_LENGTH,
  EVENT_DESCRIPTION_MAX_LENGTH
} = require('../../services/event-details');

describe('validateEventDetails', () => {
  it('trims the name and description when both are valid', () => {
    const result = validateEventDetails({ name: '  Office Party  ', description: '  Fun times ' });
    expect(result).toEqual({ valid: true, details: { name: 'Office Party', description: 'Fun times' } });
  });

  it('accepts an empty description and stores it as an empty string', () => {
    const result = validateEventDetails({ name: 'Party' });
    expect(result).toEqual({ valid: true, details: { name: 'Party', description: '' } });
  });

  it('rejects a missing name', () => {
    expect(validateEventDetails({ description: 'x' }).valid).toBe(false);
  });

  it('rejects a name that is only whitespace', () => {
    const result = validateEventDetails({ name: '   ', description: 'x' });
    expect(result.valid).toBe(false);
    expect(result.message).toMatch(/name/i);
  });

  it('rejects a name longer than the maximum', () => {
    const result = validateEventDetails({ name: 'a'.repeat(EVENT_NAME_MAX_LENGTH + 1) });
    expect(result.valid).toBe(false);
    expect(result.message).toMatch(/name/i);
  });

  it('accepts a name exactly at the maximum', () => {
    expect(validateEventDetails({ name: 'a'.repeat(EVENT_NAME_MAX_LENGTH) }).valid).toBe(true);
  });

  it('rejects a description longer than the maximum', () => {
    const result = validateEventDetails({
      name: 'Party',
      description: 'a'.repeat(EVENT_DESCRIPTION_MAX_LENGTH + 1)
    });
    expect(result.valid).toBe(false);
    expect(result.message).toMatch(/description/i);
  });

  it('rejects non-string values such as injected operator objects', () => {
    expect(validateEventDetails({ name: { $ne: '' } }).valid).toBe(false);
    expect(validateEventDetails({ name: 'Party', description: { $ne: '' } }).valid).toBe(false);
  });

  it('handles a missing input object', () => {
    expect(validateEventDetails(undefined).valid).toBe(false);
  });
});
