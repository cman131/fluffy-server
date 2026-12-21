const { isValidEmail } = require('./email-address');
const { gifteeOf } = require('./assignments');
const {
  MISSING_FIELDS_MESSAGE,
  INVALID_EMAIL_MESSAGE,
  trimmedText,
  formValues,
  sameText
} = require('./message-request');

const NOT_SHIPPED_MESSAGE = 'Your gift has not yet shipped.';

const SHIPPING_FIELDS = ['recipient', 'email', 'deliveryestimate'];
const RECEIPT_FIELDS = ['email'];

function failure(message) {
  return { valid: false, message };
}

// Validates a shipping report. Never throws; returns
// { valid: true, details: { recipient, email, estimatedDeliveryDate? } } or { valid: false, message }.
function validateShippingReport(input) {
  const source = input || {};
  const recipient = trimmedText(source.recipient);
  const email = trimmedText(source.email);
  if (!recipient || !email) {
    return failure(MISSING_FIELDS_MESSAGE);
  }
  if (!isValidEmail(email)) {
    return failure(INVALID_EMAIL_MESSAGE);
  }
  const details = { recipient, email };
  const estimate = trimmedText(source.deliveryestimate);
  if (estimate) {
    details.estimatedDeliveryDate = estimate;
  }
  return { valid: true, details };
}

// Validates a "gift received" report. Same result shape as above.
function validateReceiptReport(input) {
  const email = trimmedText((input || {}).email);
  if (!email) {
    return failure(MISSING_FIELDS_MESSAGE);
  }
  if (!isValidEmail(email)) {
    return failure(INVALID_EMAIL_MESSAGE);
  }
  return { valid: true, details: { email } };
}

// The submitted fields as strings, for prefilling a dialog after a failed report.
// Only the form's own fields are copied; the event code is never included.
function shippingFormValues(input) {
  return formValues(input, SHIPPING_FIELDS);
}

function receiptFormValues(input) {
  return formValues(input, RECEIPT_FIELDS);
}

// Finds the participant with this email in the event's assignments and the
// person they are buying for. Returns { sender, receiver } or null when the
// email is unknown.
function findShippingParties(assignments, email) {
  const index = assignments.findIndex((participant) => sameText(participant.email, email));
  if (index < 0) {
    return null;
  }
  return { sender: assignments[index], receiver: gifteeOf(assignments, index) };
}

function notSantaMessage(recipient) {
  return 'You are not ' + recipient + '\'s santa.';
}

module.exports = {
  NOT_SHIPPED_MESSAGE,
  validateShippingReport,
  validateReceiptReport,
  shippingFormValues,
  receiptFormValues,
  findShippingParties,
  notSantaMessage
};
