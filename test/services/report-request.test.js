const {
  validateShippingReport,
  validateReceiptReport,
  shippingFormValues,
  receiptFormValues,
  findShippingParties,
  notSantaMessage
} = require('../../services/report-request');
const { NAME_MAX_LENGTH, EMAIL_MAX_LENGTH, DATE_TEXT_MAX_LENGTH } = require('../../services/validation');

describe('validateShippingReport', () => {
  const input = { recipient: ' Bob ', email: ' ann@x.com ', deliveryestimate: ' 2026-12-24 ', code: 'abc' };

  it('returns trimmed details including the delivery estimate', () => {
    expect(validateShippingReport(input)).toEqual({
      valid: true,
      details: { recipient: 'Bob', email: 'ann@x.com', estimatedDeliveryDate: '2026-12-24' }
    });
  });

  it('leaves the estimate out when none is given', () => {
    const result = validateShippingReport({ ...input, deliveryestimate: '  ' });
    expect(result.valid).toBe(true);
    expect(result.details).toEqual({ recipient: 'Bob', email: 'ann@x.com' });
  });

  it.each(['recipient', 'email'])('rejects a missing %s', (field) => {
    expect(validateShippingReport({ ...input, [field]: '  ' })).toEqual({
      valid: false,
      message: 'Missing required fields.'
    });
  });

  it('rejects an invalid email address', () => {
    expect(validateShippingReport({ ...input, email: 'nope' })).toEqual({
      valid: false,
      message: 'Invalid email address.'
    });
  });

  it('rejects non-string values such as injected operator objects', () => {
    const result = validateShippingReport({ ...input, recipient: { $ne: '' } });
    expect(result).toEqual({ valid: false, message: 'Missing required fields.' });
  });

  it('ignores a non-string delivery estimate', () => {
    const result = validateShippingReport({ ...input, deliveryestimate: { $ne: '' } });
    expect(result.details.estimatedDeliveryDate).toBeUndefined();
  });

  it('does not throw without input', () => {
    expect(validateShippingReport(undefined).valid).toBe(false);
  });

  it('rejects a repeated field instead of throwing', () => {
    expect(validateShippingReport({ ...input, recipient: ['Bob', 'Cat'] })).toEqual({
      valid: false,
      message: 'Missing required fields.'
    });
  });

  it('rejects a recipient over the length limit', () => {
    const result = validateShippingReport({ ...input, recipient: 'x'.repeat(NAME_MAX_LENGTH + 1) });
    expect(result.valid).toBe(false);
    expect(result.message).toContain(String(NAME_MAX_LENGTH));
  });

  it('rejects a delivery estimate over the length limit', () => {
    expect(validateShippingReport({ ...input, deliveryestimate: 'x'.repeat(DATE_TEXT_MAX_LENGTH + 1) }).valid).toBe(false);
  });
});

describe('validateReceiptReport', () => {
  it('returns the trimmed email', () => {
    expect(validateReceiptReport({ email: ' ann@x.com ', code: 'abc' })).toEqual({
      valid: true,
      details: { email: 'ann@x.com' }
    });
  });

  it('rejects a missing email', () => {
    expect(validateReceiptReport({ email: '' })).toEqual({ valid: false, message: 'Missing required fields.' });
  });

  it('rejects an invalid email address', () => {
    expect(validateReceiptReport({ email: 'nope' })).toEqual({ valid: false, message: 'Invalid email address.' });
  });

  it('rejects an object-valued email and does not throw without input', () => {
    expect(validateReceiptReport({ email: { $ne: '' } }).valid).toBe(false);
    expect(validateReceiptReport(null).valid).toBe(false);
  });

  it('rejects a repeated email field instead of throwing', () => {
    expect(validateReceiptReport({ email: ['a@x.com', 'b@x.com'] })).toEqual({
      valid: false,
      message: 'Missing required fields.'
    });
  });

  it('rejects an email over the length limit', () => {
    expect(validateReceiptReport({ email: 'a'.repeat(EMAIL_MAX_LENGTH) + '@x.com' }).valid).toBe(false);
  });
});

describe('form values', () => {
  it('copies only the shipping fields, as strings, never the event code', () => {
    expect(shippingFormValues({
      recipient: 'Bob', email: 'a@x.com', deliveryestimate: '2026-12-24', code: 'ABC', passwd: 'x'
    })).toEqual({ recipient: 'Bob', email: 'a@x.com', deliveryestimate: '2026-12-24' });
  });

  it('blanks non-string values', () => {
    expect(shippingFormValues({ recipient: { $ne: '' } })).toEqual({ recipient: '', email: '', deliveryestimate: '' });
    expect(receiptFormValues({ email: ['a'], code: 'ABC' })).toEqual({ email: '' });
    expect(receiptFormValues(undefined)).toEqual({ email: '' });
  });

  it('keeps the receipt email as typed', () => {
    expect(receiptFormValues({ email: ' a@x.com ', code: 'ABC' })).toEqual({ email: ' a@x.com ' });
  });
});

describe('findShippingParties', () => {
  const santas = [
    { _id: 'a', name: 'Ann', email: 'ann@x.com' },
    { _id: 'b', name: 'Bob', email: 'bob@x.com' },
    { _id: 'c', name: 'Cat', email: 'cat@x.com' }
  ];

  it('returns the sender and the person they buy for, ignoring case', () => {
    const parties = findShippingParties(santas, ' ANN@x.com ');
    expect(parties.sender.name).toBe('Ann');
    expect(parties.receiver.name).toBe('Bob');
  });

  it('wraps around to the first participant', () => {
    expect(findShippingParties(santas, 'cat@x.com').receiver.name).toBe('Ann');
  });

  it('returns null for an unknown email', () => {
    expect(findShippingParties(santas, 'zed@x.com')).toBeNull();
  });
});

describe('notSantaMessage', () => {
  it('names the recipient', () => {
    expect(notSantaMessage('Ann')).toBe('You are not Ann\'s santa.');
  });
});
