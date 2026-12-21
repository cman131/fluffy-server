const { isValidEventCode } = require('./event-code');

const MISSING_FIELDS_MESSAGE = 'Missing required fields.';
const INVALID_EMAIL_MESSAGE = 'Invalid email address.';
const UNRECOGNIZED_EVENT_CODE_MESSAGE = 'Unrecognized event code.';

// Upper bounds for free-text form fields, shared so every form agrees.
const NAME_MAX_LENGTH = 100;
const EMAIL_MAX_LENGTH = 254;
const ADDRESS_MAX_LENGTH = 500;
const INTERESTS_MAX_LENGTH = 1000;
const MESSAGE_MAX_LENGTH = 2000;
const PASSWORD_MAX_LENGTH = 100;
const DATE_TEXT_MAX_LENGTH = 40;

const EMAIL_PATTERN =/^(([^<>()[\]\\.,;:\s@"]+(\.[^<>()[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/;

function isValidEmail(email) {
  return typeof email === 'string' && EMAIL_PATTERN.test(email);
}

// Reads one form value as trimmed text. Absent values are empty text; anything
// that is not a string (a repeated field arrives as an array, a crafted body can
// carry an object) is null so callers never call string methods on it.
function readText(value) {
  if (value === undefined || value === null) {
    return '';
  }
  return typeof value === 'string' ? value.trim() : null;
}

function failure(message) {
  return { valid: false, message };
}

function tooLongMessage(label, maxLength) {
  return label + ' must be ' + maxLength + ' characters or fewer.';
}

// Reads every field named in `specs` ({ field: { label, required, maxLength,
// keepWhitespace } }). Returns { valid: true, details } with trimmed strings
// (a keepWhitespace field, such as a password, is returned exactly as typed), or
// { valid: false, message }. Missing, empty and non-string values are all
// reported as missing before any length is checked, so the message is the same
// however the form was malformed. Required and length checks use the trimmed text.
function validateFields(input, specs) {
  const source = input || {};
  const fields = Object.keys(specs);
  const texts = {};
  for (const field of fields) {
    const text = readText(source[field]);
    if (text === null || (specs[field].required && !text)) {
      return failure(MISSING_FIELDS_MESSAGE);
    }
    texts[field] = text;
  }
  const tooLong = fields.find((field) => texts[field].length > specs[field].maxLength);
  if (tooLong) {
    return failure(tooLongMessage(specs[tooLong].label, specs[tooLong].maxLength));
  }
  const details = {};
  fields.forEach((field) => {
    details[field] = specs[field].keepWhitespace && texts[field] ? source[field] : texts[field];
  });
  return { valid: true, details };
}

// The submitted values of the named fields, as typed, for prefilling a form after
// a failed submit. Only the listed fields are copied (so a password or an event
// code is never echoed unless it is named), and anything that is not a string
// becomes an empty string so it cannot be rendered as an object.
function echoFormValues(input, fields) {
  const source = input || {};
  const values = {};
  fields.forEach((field) => {
    values[field] = typeof source[field] === 'string' ? source[field] : '';
  });
  return values;
}

// Returns the upper-cased event code, or null when the value is not a valid code.
function normalizeEventCode(value) {
  const text = readText(value);
  if (!text) {
    return null;
  }
  const code = text.toUpperCase();
  return isValidEventCode(code) ? code : null;
}

// Case-insensitive comparison that ignores surrounding whitespace.
function sameText(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') {
    return false;
  }
  return a.trim().toUpperCase() === b.trim().toUpperCase();
}

module.exports = {
  NAME_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  ADDRESS_MAX_LENGTH,
  INTERESTS_MAX_LENGTH,
  MESSAGE_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  DATE_TEXT_MAX_LENGTH,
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
};
