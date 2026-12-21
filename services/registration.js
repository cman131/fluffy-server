const {
  NAME_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  ADDRESS_MAX_LENGTH,
  INTERESTS_MAX_LENGTH,
  UNRECOGNIZED_EVENT_CODE_MESSAGE,
  INVALID_EMAIL_MESSAGE,
  isValidEmail,
  validateFields,
  echoFormValues,
  normalizeEventCode
} = require('./validation');

const REGISTRATION_SPECS = {
  name: { label: 'Name', required: true, maxLength: NAME_MAX_LENGTH },
  email: { label: 'Email address', required: true, maxLength: EMAIL_MAX_LENGTH },
  address: { label: 'Mailing address', required: true, maxLength: ADDRESS_MAX_LENGTH },
  code: { label: 'Event code', required: true, maxLength: NAME_MAX_LENGTH },
  spouse: { label: 'Spouse', maxLength: NAME_MAX_LENGTH },
  interests: { label: 'Interests', maxLength: INTERESTS_MAX_LENGTH }
};

// The fields a failed registration is prefilled with (the spouse is re-picked).
const REGISTRATION_FORM_FIELDS = ['name', 'email', 'address', 'code', 'interests'];

// Validates a new registration. Never throws; returns
// { valid: true, details } with the code upper-cased and an empty spouse or
// interests left out, or { valid: false, message }.
function validateRegistration(input) {
  const result = validateFields(input, REGISTRATION_SPECS);
  if (!result.valid) {
    return result;
  }
  const details = result.details;
  if (!isValidEmail(details.email)) {
    return { valid: false, message: INVALID_EMAIL_MESSAGE };
  }
  const code = normalizeEventCode(details.code);
  if (!code) {
    return { valid: false, message: UNRECOGNIZED_EVENT_CODE_MESSAGE };
  }
  const registration = Object.assign({}, details, { code });
  ['spouse', 'interests'].forEach((field) => {
    if (!registration[field]) {
      delete registration[field];
    }
  });
  return { valid: true, details: registration };
}

function registrationFormValues(input) {
  return echoFormValues(input, REGISTRATION_FORM_FIELDS);
}

module.exports = {
  validateRegistration,
  registrationFormValues
};
