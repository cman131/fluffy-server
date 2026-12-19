const { EVENT_CODE_PATTERN, isValidEventCode } = require('../../services/event-code');

describe('isValidEventCode', () => {
  let logSpy;

  beforeEach(() => {
    logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    logSpy.mockRestore();
  });

  it('accepts codes of 3 to 7 word characters and rejects longer ones', () => {
    expect(isValidEventCode('abc')).toBe(true);
    expect(isValidEventCode('XMAS2026')).toBe(false);
    expect(isValidEventCode('XMAS26')).toBe(true);
    expect(isValidEventCode('abcdefg')).toBe(true);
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
    expect(EVENT_CODE_PATTERN.source).toBe('^\\w{3,7}$');
  });
});
