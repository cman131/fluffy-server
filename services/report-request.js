const { gifteeOf } = require('./assignments');
const {
  NAME_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  DATE_TEXT_MAX_LENGTH,
  INVALID_EMAIL_MESSAGE,
  isValidEmail,
  validateFields,
  echoFormValues,
  sameText
} = require('./validation');

const NOT_SHIPPED_MESSAGE = 'Your gift has not yet shipped.';

const SHIPPING_SPECS = {
  recipient: { label: 'Recipient', required: true, maxLength: NAME_MAX_LENGTH },
  email: { label: 'Email address', required: true, maxLength: EMAIL_MAX_LENGTH },
  deliveryestimate: { label: 'Delivery estimate', maxLength: DATE_TEXT_MAX_LENGTH }
};
const RECEIPT_SPECS = {
  email: { label: 'Email address', required: true, maxLength: EMAIL_MAX_LENGTH }
};

const SHIPPING_FIELDS = ['recipient', 'email', 'deliveryestimate'];
const RECEIPT_FIELDS = ['email'];

function invalidEmail() {
  return { valid: false, message: INVALID_EMAIL_MESSAGE };
}

// Validates a shipping report. Never throws; returns
// { valid: true, details: { recipient, email, estimatedDeliveryDate? } } or { valid: false, message }.
function validateShippingReport(input) {
  // The estimate is optional, so a malformed one is ignored rather than rejected.
  const source = Object.assign({}, input);
  if (typeof source.deliveryestimate !== 'string') {
    delete source.deliveryestimate;
  }
  const result = validateFields(source, SHIPPING_SPECS);
  if (!result.valid) {
    return result;
  }
  const { recipient, email, deliveryestimate } = result.details;
  if (!isValidEmail(email)) {
    return invalidEmail();
  }
  const details = { recipient, email };
  if (deliveryestimate) {
    details.estimatedDeliveryDate = deliveryestimate;
  }
  return { valid: true, details };
}

// Validates a "gift received" report. Same result shape as above.
function validateReceiptReport(input) {
  const result = validateFields(input, RECEIPT_SPECS);
  if (!result.valid) {
    return result;
  }
  if (!isValidEmail(result.details.email)) {
    return invalidEmail();
  }
  return { valid: true, details: { email: result.details.email } };
}

// The submitted fields as strings, for prefilling a dialog after a failed report.
// Only the form's own fields are copied; the event code is never included.
function shippingFormValues(input) {
  return echoFormValues(input, SHIPPING_FIELDS);
}

function receiptFormValues(input) {
  return echoFormValues(input, RECEIPT_FIELDS);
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
