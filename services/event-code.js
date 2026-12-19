const EVENT_CODE_MIN_LENGTH = 3;
const EVENT_CODE_MAX_LENGTH = 12;
const EVENT_CODE_BODY = '\\w{' + EVENT_CODE_MIN_LENGTH + ',' + EVENT_CODE_MAX_LENGTH + '}';

// Server-side check (anchored) and the same rule for an HTML pattern attribute,
// which the browser anchors itself.
const EVENT_CODE_PATTERN = new RegExp('^' + EVENT_CODE_BODY + '$');
const EVENT_CODE_HTML_PATTERN = EVENT_CODE_BODY;

function isValidEventCode(code) {
  return typeof code === 'string' && EVENT_CODE_PATTERN.test(code);
}

module.exports = {
  EVENT_CODE_MIN_LENGTH,
  EVENT_CODE_MAX_LENGTH,
  EVENT_CODE_PATTERN,
  EVENT_CODE_HTML_PATTERN,
  isValidEventCode
};
