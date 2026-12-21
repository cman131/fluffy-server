const { santaOf } = require('./assignments');
const {
  INVALID_EMAIL_MESSAGE,
  EMAIL_MAX_LENGTH,
  MESSAGE_MAX_LENGTH,
  NAME_MAX_LENGTH,
  isValidEmail,
  validateFields,
  echoFormValues,
  sameText
} = require('./validation');

const NOT_STARTED_MESSAGE = 'This event has not started yet.';
const UNRECOGNIZED_EMAIL_MESSAGE = 'Email unrecognized.';
const UNRECOGNIZED_RECIPIENT_MESSAGE = 'Recipient unrecognized.';

const SANTA_FIELDS = ['email', 'messagebody'];
const PARTICIPANT_FIELDS = ['recipient', 'messagebody'];

const SANTA_SPECS = {
  email: { label: 'Email address', required: true, maxLength: EMAIL_MAX_LENGTH },
  messagebody: { label: 'Message', required: true, maxLength: MESSAGE_MAX_LENGTH }
};
const PARTICIPANT_SPECS = {
  recipient: { label: 'Recipient', required: true, maxLength: NAME_MAX_LENGTH },
  messagebody: { label: 'Message', required: true, maxLength: MESSAGE_MAX_LENGTH }
};

// Validates a message to your own Santa. Never throws; returns
// { valid: true, details: { email, messagebody } } or { valid: false, message }.
function validateSantaMessage(input) {
  const result = validateFields(input, SANTA_SPECS);
  if (result.valid && !isValidEmail(result.details.email)) {
    return { valid: false, message: INVALID_EMAIL_MESSAGE };
  }
  return result;
}

// Validates a message to a named participant. Same result shape as above.
function validateParticipantMessage(input) {
  return validateFields(input, PARTICIPANT_SPECS);
}

// Prefill values for the message dialogs after a failed send. The event code is
// never included.
function santaMessageFormValues(input) {
  return echoFormValues(input, SANTA_FIELDS);
}

function participantMessageFormValues(input) {
  return echoFormValues(input, PARTICIPANT_FIELDS);
}

// Finds the participant with this email in the event's assignments and the
// participant who is buying for them (the one listed before them, wrapping
// around). Returns { sender, receiver } or null when the email is unknown.
function findSantaMessageParties(assignments, email) {
  const index = assignments.findIndex((participant) => sameText(participant.email, email));
  if (index < 0) {
    return null;
  }
  return { sender: assignments[index], receiver: santaOf(assignments, index) };
}

// Returns the participant with this name (ignoring case and surrounding
// whitespace), or null.
function findParticipantByName(participants, name) {
  return participants.find((participant) => sameText(participant.name, name)) || null;
}

module.exports = {
  NOT_STARTED_MESSAGE,
  UNRECOGNIZED_EMAIL_MESSAGE,
  UNRECOGNIZED_RECIPIENT_MESSAGE,
  validateSantaMessage,
  validateParticipantMessage,
  santaMessageFormValues,
  participantMessageFormValues,
  findSantaMessageParties,
  findParticipantByName
};
