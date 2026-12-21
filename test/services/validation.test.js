const {
  EMAIL_PATTERN,
  MISSING_FIELDS_MESSAGE,
  INVALID_EMAIL_MESSAGE,
  UNRECOGNIZED_EVENT_CODE_MESSAGE,
  isValidEmail,
  readText,
  validateFields,
  echoFormValues,
  normalizeEventCode,
  sameText
} = require('../../services/validation');

describe('validation', () => {
  describe('isValidEmail', () => {
    it.each(['a@b.com', 'first.last@sub.example.org', 'x@[10.0.0.1]'])('accepts %s', (email) => {
      expect(isValidEmail(email)).toBe(true);
    });

    it.each(['', 'nope', 'a@b', 'a @b.com', '<a>@b.com'])('rejects %p', (email) => {
      expect(isValidEmail(email)).toBe(false);
    });

    it.each([undefined, null, 5, ['a@b.com'], { a: 1 }])('rejects the non-string %p', (value) => {
      expect(isValidEmail(value)).toBe(false);
    });

    it('exposes the pattern it tests with', () => {
      expect(EMAIL_PATTERN.test('a@b.com')).toBe(true);
    });
  });

  describe('readText', () => {
    it('trims a string', () => {
      expect(readText('  hi  ')).toBe('hi');
    });

    it.each([undefined, null])('treats %p as empty', (value) => {
      expect(readText(value)).toBe('');
    });

    it.each([['a', 'b'], { $ne: '' }, 5, true])('returns null for the non-string %p', (value) => {
      expect(readText(value)).toBeNull();
    });
  });

  describe('validateFields', () => {
    const specs = {
      name: { label: 'Name', required: true, maxLength: 5 },
      note: { label: 'Note', maxLength: 10 }
    };

    it('returns the trimmed values of valid input', () => {
      expect(validateFields({ name: ' Ann ', note: ' hi ' }, specs)).toEqual({
        valid: true,
        details: { name: 'Ann', note: 'hi' }
      });
    });

    it('fills an absent optional field with an empty string', () => {
      expect(validateFields({ name: 'Ann' }, specs).details).toEqual({ name: 'Ann', note: '' });
    });

    it('reports a missing required field', () => {
      expect(validateFields({ name: '   ' }, specs)).toEqual({ valid: false, message: MISSING_FIELDS_MESSAGE });
    });

    it('reports a repeated form field (an array) as missing instead of throwing', () => {
      expect(validateFields({ name: ['Ann', 'Bob'] }, specs)).toEqual({ valid: false, message: MISSING_FIELDS_MESSAGE });
    });

    it('reports a non-string optional field as missing', () => {
      expect(validateFields({ name: 'Ann', note: { $ne: 1 } }, specs).valid).toBe(false);
    });

    it('names the field and its limit when a value is too long', () => {
      expect(validateFields({ name: 'Annabelle' }, specs)).toEqual({
        valid: false,
        message: 'Name must be 5 characters or fewer.'
      });
    });

    it('measures the limit after trimming', () => {
      expect(validateFields({ name: '  Ann  ' }, specs).valid).toBe(true);
    });

    it('reports a missing field ahead of a too-long one', () => {
      const result = validateFields({ note: 'x'.repeat(11) }, specs);
      expect(result.message).toBe(MISSING_FIELDS_MESSAGE);
    });

    it('ignores fields that are not in the specs', () => {
      expect(validateFields({ name: 'Ann', passwd: 'secret' }, specs).details).not.toHaveProperty('passwd');
    });

    it('treats a missing body as empty input', () => {
      expect(validateFields(undefined, specs).valid).toBe(false);
    });

    describe('with keepWhitespace', () => {
      const secretSpecs = { passwd: { label: 'Password', required: true, maxLength: 8, keepWhitespace: true } };

      it('returns the value exactly as typed', () => {
        expect(validateFields({ passwd: ' pw ' }, secretSpecs).details).toEqual({ passwd: ' pw ' });
      });

      it('still reports a whitespace-only value as missing', () => {
        expect(validateFields({ passwd: '   ' }, secretSpecs).message).toBe(MISSING_FIELDS_MESSAGE);
      });

      it('measures the limit on the trimmed value', () => {
        expect(validateFields({ passwd: '  12345678  ' }, secretSpecs).valid).toBe(true);
        expect(validateFields({ passwd: '123456789' }, secretSpecs).valid).toBe(false);
      });
    });
  });

  describe('echoFormValues', () => {
    it('copies only the named fields, as typed', () => {
      expect(echoFormValues({ name: ' Ann ', passwd: 'secret', code: 'abc' }, ['name', 'code']))
        .toEqual({ name: ' Ann ', code: 'abc' });
    });

    it('replaces absent and non-string values with empty strings', () => {
      expect(echoFormValues({ name: ['a', 'b'], code: { $ne: '' } }, ['name', 'code', 'extra']))
        .toEqual({ name: '', code: '', extra: '' });
    });

    it('treats a missing body as empty input', () => {
      expect(echoFormValues(undefined, ['name'])).toEqual({ name: '' });
    });
  });

  describe('normalizeEventCode', () => {
    it('uppercases and trims a valid code', () => {
      expect(normalizeEventCode('  abc_12 ')).toBe('ABC_12');
    });

    it.each(['', 'ab', 'abcdefghijklmn', '<script>abc', 'a b c'])('returns null for %p', (value) => {
      expect(normalizeEventCode(value)).toBeNull();
    });

    it.each([undefined, null, ['abc'], { $ne: '' }, 123])('returns null for the non-string %p', (value) => {
      expect(normalizeEventCode(value)).toBeNull();
    });
  });

  describe('sameText', () => {
    it('ignores case and surrounding whitespace', () => {
      expect(sameText(' Ann@X.com ', 'ann@x.COM')).toBe(true);
    });

    it('is false for different text', () => {
      expect(sameText('Ann', 'Bob')).toBe(false);
    });

    it('is false when either side is missing', () => {
      expect(sameText(undefined, 'Ann')).toBe(false);
      expect(sameText('Ann', null)).toBe(false);
    });
  });

  it('shares one wording for the common failures', () => {
    expect(MISSING_FIELDS_MESSAGE).toBe('Missing required fields.');
    expect(INVALID_EMAIL_MESSAGE).toBe('Invalid email address.');
    expect(UNRECOGNIZED_EVENT_CODE_MESSAGE).toBe('Unrecognized event code.');
  });
});
