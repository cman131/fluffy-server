const EVENT_NAME_MAX_LENGTH = 100;
const EVENT_DESCRIPTION_MAX_LENGTH = 1000;

function failure(message) {
  return { valid: false, message };
}

// Returns the trimmed text, or null when the value is not a string.
function trimmedText(value, fallback) {
  if (value === undefined || value === null) {
    return fallback;
  }
  return typeof value === 'string' ? value.trim() : null;
}

// Validates organizer-supplied event details. Never throws; returns
// { valid: true, details: { name, description } } or { valid: false, message }.
function validateEventDetails(input) {
  const source = input || {};
  const name = trimmedText(source.name, '');
  const description = trimmedText(source.description, '');

  if (!name) {
    return failure('Event name is required.');
  }
  if (name.length > EVENT_NAME_MAX_LENGTH) {
    return failure('Event name must be ' + EVENT_NAME_MAX_LENGTH + ' characters or fewer.');
  }
  if (description === null) {
    return failure('Event description is not valid.');
  }
  if (description.length > EVENT_DESCRIPTION_MAX_LENGTH) {
    return failure('Event description must be ' + EVENT_DESCRIPTION_MAX_LENGTH + ' characters or fewer.');
  }
  return { valid: true, details: { name, description } };
}

module.exports = {
  EVENT_NAME_MAX_LENGTH,
  EVENT_DESCRIPTION_MAX_LENGTH,
  validateEventDetails
};
