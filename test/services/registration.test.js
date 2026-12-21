const { validateRegistration, registrationFormValues } = require('../../services/registration');
const {
  NAME_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  ADDRESS_MAX_LENGTH,
  INTERESTS_MAX_LENGTH
} = require('../../services/validation');

describe('validateRegistration', () => {
  const input = {
    name: ' Ann Lee ',
    email: ' ann@x.com ',
    address: ' 1 Main St ',
    code: ' abc ',
    spouse: 'abc123',
    interests: ' Tea '
  };

  it('returns trimmed details and the normalized event code', () => {
    expect(validateRegistration(input)).toEqual({
      valid: true,
      details: {
        name: 'Ann Lee',
        email: 'ann@x.com',
        address: '1 Main St',
        code: 'ABC',
        spouse: 'abc123',
        interests: 'Tea'
      }
    });
  });

  it('leaves out an empty spouse and empty interests', () => {
    const { spouse, interests } = validateRegistration({ ...input, spouse: '', interests: '' }).details;
    expect(spouse).toBeUndefined();
    expect(interests).toBeUndefined();
  });

  it.each(['name', 'email', 'address', 'code'])('rejects a missing %s', (field) => {
    expect(validateRegistration({ ...input, [field]: '' })).toEqual({
      valid: false,
      message: 'Missing required fields.'
    });
  });

  it('rejects a repeated email field instead of throwing', () => {
    expect(validateRegistration({ ...input, email: ['a@x.com', 'b@x.com'] })).toEqual({
      valid: false,
      message: 'Missing required fields.'
    });
  });

  it('rejects a non-string interests value', () => {
    expect(validateRegistration({ ...input, interests: { $ne: '' } }).valid).toBe(false);
  });

  it('rejects an invalid email address', () => {
    expect(validateRegistration({ ...input, email: 'nope' })).toEqual({
      valid: false,
      message: 'Invalid email address.'
    });
  });

  it.each(['<script>abc', 'ab', 'x'.repeat(13)])('reports the invalid code %p as unrecognized', (code) => {
    expect(validateRegistration({ ...input, code })).toEqual({
      valid: false,
      message: 'Unrecognized event code.'
    });
  });

  it.each([
    ['name', NAME_MAX_LENGTH],
    ['address', ADDRESS_MAX_LENGTH],
    ['interests', INTERESTS_MAX_LENGTH]
  ])('rejects a %s over %i characters', (field, limit) => {
    const result = validateRegistration({ ...input, [field]: 'x'.repeat(limit + 1) });
    expect(result.valid).toBe(false);
    expect(result.message).toContain(String(limit));
  });

  it('rejects an email over the length limit', () => {
    const email = 'a'.repeat(EMAIL_MAX_LENGTH) + '@x.com';
    expect(validateRegistration({ ...input, email }).valid).toBe(false);
  });

  it('does not throw without input', () => {
    expect(validateRegistration(undefined).valid).toBe(false);
  });
});

describe('registrationFormValues', () => {
  it('copies the visible form fields as typed', () => {
    const values = registrationFormValues({
      name: 'Ann', email: 'a@x.com', address: '1 St', code: 'abc', interests: 'Tea', passwd: 'secret', extra: 'x'
    });
    expect(values).toEqual({ name: 'Ann', email: 'a@x.com', address: '1 St', code: 'abc', interests: 'Tea' });
  });

  it('turns non-string values into empty strings', () => {
    expect(registrationFormValues({ name: ['a'] }).name).toBe('');
  });
});
