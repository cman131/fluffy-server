const {
  EVENT_CODE_PATTERN,
  EVENT_CODE_MIN_LENGTH,
  EVENT_CODE_MAX_LENGTH,
  EVENT_CODE_HTML_PATTERN,
  isValidEventCode
} = require('../../services/event-code');

describe('isValidEventCode', () => {
  let logSpy;

  beforeEach(() => {
    logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    logSpy.mockRestore();
  });

  it('accepts codes of 3 to 12 word characters and rejects longer ones', () => {
    expect(isValidEventCode('abc')).toBe(true);
    expect(isValidEventCode('XMAS26')).toBe(true);
    expect(isValidEventCode('SANTA2026')).toBe(true);
    expect(isValidEventCode('abcdefghijkl')).toBe(true);
    expect(isValidEventCode('abcdefghijklm')).toBe(false);
  });

  it('rejects codes with leading junk before valid characters', () => {
    expect(isValidEventCode('<script>abc')).toBe(false);
  });

  it('rejects long strings that merely end in three word characters', () => {
    expect(isValidEventCode('x'.repeat(100))).toBe(false);
  });

  it('rejects codes that are too short', () => {
    expect(isValidEventCode('ab')).toBe(false);
  });

  it('rejects non-string values such as operator objects', () => {
    expect(isValidEventCode({ $ne: '' })).toBe(false);
    expect(isValidEventCode(undefined)).toBe(false);
    expect(isValidEventCode(null)).toBe(false);
  });

  it('does not log when validating', () => {
    isValidEventCode('abc');
    expect(logSpy).not.toHaveBeenCalled();
  });

  it('exposes the anchored pattern as the single source of truth', () => {
    expect(EVENT_CODE_PATTERN.source).toBe('^\\w{3,12}$');
  });

  it('exposes the length limits and an unanchored pattern for HTML forms', () => {
    expect(EVENT_CODE_MIN_LENGTH).toBe(3);
    expect(EVENT_CODE_MAX_LENGTH).toBe(12);
    expect(EVENT_CODE_HTML_PATTERN).toBe('\\w{3,12}');
  });
});
