const { isValidEmail, readText, MISSING_FIELDS_MESSAGE, INVALID_EMAIL_MESSAGE } = require('./validation');
const FORM_FIELDS = ['participant_id', 'name', 'email', 'address', 'interests', 'spouse'];

function failure(message) {
  return { valid: false, message };
}

// Validates a participant edit. Never throws; returns
// { valid: true, details } (details are what to $set) or { valid: false, message }.
function validateParticipantUpdate(input) {
  const source = input || {};
  const allText = ['name', 'email', 'address', 'interests', 'spouse'].every((field) => readText(source[field]) !== null);
  const name = readText(source.name);
  const email = readText(source.email);
  const address = readText(source.address);

  if (!allText || !name || !email || !address) {
    return failure(MISSING_FIELDS_MESSAGE);
  }
  if (!isValidEmail(email)) {
    return failure(INVALID_EMAIL_MESSAGE);
  }
  return {
    valid: true,
    details: {
      name,
      email,
      address,
      interests: source.interests || undefined,
      spouse: source.spouse || undefined
    }
  };
}

// The values to prefill the edit dialog with after a failed save. Only the
// form's own fields are copied, and always as strings.
function participantFormValues(input) {
  const source = input || {};
  const values = {};
  FORM_FIELDS.forEach((field) => {
    values[field] = typeof source[field] === 'string' ? source[field] : '';
  });
  return values;
}

module.exports = {
  validateParticipantUpdate,
  participantFormValues
};
