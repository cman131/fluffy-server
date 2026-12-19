const EVENT_CODE_PATTERN = /^\w{3,7}$/;

function isValidEventCode(code) {
  return typeof code === 'string' && EVENT_CODE_PATTERN.test(code);
}

module.exports = {
  EVENT_CODE_PATTERN,
  isValidEventCode
};
