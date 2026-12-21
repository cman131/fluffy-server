const { EVENT_NAME_MAX_LENGTH, EVENT_DESCRIPTION_MAX_LENGTH } = require('./event-details');
const {
  NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  validateFields,
  echoFormValues,
  normalizeEventCode
} = require('./validation');

const INVALID_EVENT_CODE_MESSAGE = 'Invalid event code.';

const NEW_EVENT_SPECS = {
  name: { label: 'Event name', required: true, maxLength: EVENT_NAME_MAX_LENGTH },
  code: { label: 'Event code', required: true, maxLength: NAME_MAX_LENGTH },
  // Kept exactly as typed so the organizer can enter the same password later.
  passwd: { label: 'Event password', required: true, maxLength: PASSWORD_MAX_LENGTH, keepWhitespace: true },
  description: { label: 'Event description', maxLength: EVENT_DESCRIPTION_MAX_LENGTH }
};

// The fields a failed create form is prefilled with. Never includes the password.
const NEW_EVENT_FORM_FIELDS = ['name', 'code', 'description'];

// Validates a new event. Never throws; returns
// { valid: true, details: { name, code, passwd, description } } with the code
// upper-cased, or { valid: false, message }.
function validateNewEvent(input) {
  const result = validateFields(input, NEW_EVENT_SPECS);
  if (!result.valid) {
    return result;
  }
  const code = normalizeEventCode(result.details.code);
  if (!code) {
    return { valid: false, message: INVALID_EVENT_CODE_MESSAGE };
  }
  return { valid: true, details: Object.assign({}, result.details, { code }) };
}

function newEventFormValues(input) {
  return echoFormValues(input, NEW_EVENT_FORM_FIELDS);
}

module.exports = {
  validateNewEvent,
  newEventFormValues
};
