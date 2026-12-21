const {
  NAME_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  DATE_TEXT_MAX_LENGTH,
  UNRECOGNIZED_EVENT_CODE_MESSAGE,
  INVALID_EMAIL_MESSAGE,
  isValidEmail,
  validateFields,
  echoFormValues,
  normalizeEventCode
} = require('./validation');

const SHIPPING_SPECS = {
  email: { label: 'Email address', required: true, maxLength: EMAIL_MAX_LENGTH },
  recipient: { label: 'Recipient', required: true, maxLength: NAME_MAX_LENGTH },
  code: { label: 'Event code', required: true, maxLength: NAME_MAX_LENGTH },
  deliveryestimate: { label: 'Delivery estimate', maxLength: DATE_TEXT_MAX_LENGTH }
};
const RECEIPT_SPECS = {
  email: { label: 'Email address', required: true, maxLength: EMAIL_MAX_LENGTH },
  code: { label: 'Event code', required: true, maxLength: NAME_MAX_LENGTH }
};

const SHIPPING_FORM_FIELDS = ['recipient', 'email', 'code', 'deliveryestimate'];
const RECEIPT_FORM_FIELDS = ['email', 'code'];

// Checks the email and event code every gift report carries. Returns a failure
// result, or null when both are fine.
function checkEmailAndCode(details) {
  if (!isValidEmail(details.email)) {
    return { valid: false, message: INVALID_EMAIL_MESSAGE };
  }
  if (!normalizeEventCode(details.code)) {
    return { valid: false, message: UNRECOGNIZED_EVENT_CODE_MESSAGE };
  }
  return null;
}

// Validates a report that a gift was sent. Never throws; returns
// { valid: true, details: { email, recipient, code, estimatedDeliveryDate } }
// with the code upper-cased, or { valid: false, message }.
function validateShippingReport(input) {
  const result = validateFields(input, SHIPPING_SPECS);
  if (!result.valid) {
    return result;
  }
  const { email, recipient, code, deliveryestimate } = result.details;
  const problem = checkEmailAndCode(result.details);
  if (problem) {
    return problem;
  }
  return {
    valid: true,
    details: { email, recipient, code: normalizeEventCode(code), estimatedDeliveryDate: deliveryestimate }
  };
}

// Validates a report that a gift arrived. Returns { valid: true, details: { email, code } }
// with the code upper-cased, or { valid: false, message }.
function validateReceiptReport(input) {
  const result = validateFields(input, RECEIPT_SPECS);
  if (!result.valid) {
    return result;
  }
  const problem = checkEmailAndCode(result.details);
  if (problem) {
    return problem;
  }
  const { email, code } = result.details;
  return { valid: true, details: { email, code: normalizeEventCode(code) } };
}

function shippingFormValues(input) {
  return echoFormValues(input, SHIPPING_FORM_FIELDS);
}

function receiptFormValues(input) {
  return echoFormValues(input, RECEIPT_FORM_FIELDS);
}

module.exports = {
  validateShippingReport,
  validateReceiptReport,
  shippingFormValues,
  receiptFormValues
};
