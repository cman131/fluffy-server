const EMAIL_PATTERN = /^(([^<>()[\]\\.,;:\s@"]+(\.[^<>()[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/;
const FORM_FIELDS = ['participant_id', 'name', 'email', 'address', 'interests', 'spouse'];

function failure(message) {
  return { valid: false, message };
}

function isTextOrMissing(value) {
  return value === undefined || value === null || typeof value === 'string';
}

function trimmedText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

// Validates a participant edit. Never throws; returns
// { valid: true, details } (details are what to $set) or { valid: false, message }.
function validateParticipantUpdate(input) {
  const source = input || {};
  const allText = ['name', 'email', 'address', 'interests', 'spouse'].every((field) => isTextOrMissing(source[field]));
  const name = trimmedText(source.name);
  const email = trimmedText(source.email);
  const address = trimmedText(source.address);

  if (!allText || !name || !email || !address) {
    return failure('Missing required fields.');
  }
  if (!EMAIL_PATTERN.test(email)) {
    return failure('Invalid email address.');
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
