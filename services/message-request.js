const { isValidEmail } = require('./email-address');
const { santaOf } = require('./assignments');

const MISSING_FIELDS_MESSAGE = 'Missing required fields.';
const INVALID_EMAIL_MESSAGE = 'Invalid email address.';
const NOT_STARTED_MESSAGE = 'This event has not started yet.';
const UNRECOGNIZED_EMAIL_MESSAGE = 'Email unrecognized.';
const UNRECOGNIZED_RECIPIENT_MESSAGE = 'Recipient unrecognized.';

const SANTA_FIELDS = ['email', 'messagebody'];
const PARTICIPANT_FIELDS = ['recipient', 'messagebody'];

function failure(message) {
  return { valid: false, message };
}

function trimmedText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function trimmedFields(input, fields) {
  const source = input || {};
  const values = {};
  fields.forEach((field) => {
    values[field] = trimmedText(source[field]);
  });
  return values;
}

function hasEmptyField(values) {
  return Object.keys(values).some((field) => !values[field]);
}

// The submitted fields as strings, for prefilling a dialog after a failed send.
// Only the form's own fields are copied; the event code is never included.
function formValues(input, fields) {
  const source = input || {};
  const values = {};
  fields.forEach((field) => {
    values[field] = typeof source[field] === 'string' ? source[field] : '';
  });
  return values;
}

// Validates a message to your own Santa. Never throws; returns
// { valid: true, details: { email, messagebody } } or { valid: false, message }.
function validateSantaMessage(input) {
  const details = trimmedFields(input, SANTA_FIELDS);
  if (hasEmptyField(details)) {
    return failure(MISSING_FIELDS_MESSAGE);
  }
  if (!isValidEmail(details.email)) {
    return failure(INVALID_EMAIL_MESSAGE);
  }
  return { valid: true, details };
}

// Validates a message to a named participant. Same result shape as above.
function validateParticipantMessage(input) {
  const details = trimmedFields(input, PARTICIPANT_FIELDS);
  if (hasEmptyField(details)) {
    return failure(MISSING_FIELDS_MESSAGE);
  }
  return { valid: true, details };
}

function santaMessageFormValues(input) {
  return formValues(input, SANTA_FIELDS);
}

function participantMessageFormValues(input) {
  return formValues(input, PARTICIPANT_FIELDS);
}

function sameText(a, b) {
  return String(a).trim().toUpperCase() === String(b).trim().toUpperCase();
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
  trimmedText,
  formValues,
  sameText,
  MISSING_FIELDS_MESSAGE,
  INVALID_EMAIL_MESSAGE,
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
