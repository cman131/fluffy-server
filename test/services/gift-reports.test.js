const {
  validateShippingReport,
  validateReceiptReport,
  shippingFormValues,
  receiptFormValues
} = require('../../services/gift-reports');
const { NAME_MAX_LENGTH, DATE_TEXT_MAX_LENGTH } = require('../../services/validation');

describe('validateShippingReport', () => {
  const input = { email: ' ann@x.com ', recipient: ' Bob ', code: ' abc ', deliveryestimate: ' 2026-12-24 ' };

  it('returns trimmed details and the normalized event code', () => {
    expect(validateShippingReport(input)).toEqual({
      valid: true,
      details: { email: 'ann@x.com', recipient: 'Bob', code: 'ABC', estimatedDeliveryDate: '2026-12-24' }
    });
  });

  it('treats the delivery estimate as optional', () => {
    const { deliveryestimate, ...withoutEstimate } = input;
    expect(validateShippingReport(withoutEstimate).details.estimatedDeliveryDate).toBe('');
  });

  it.each(['email', 'recipient', 'code'])('rejects a missing %s', (field) => {
    expect(validateShippingReport({ ...input, [field]: '' })).toEqual({
      valid: false,
      message: 'Missing required fields.'
    });
  });

  it('rejects a repeated field instead of throwing', () => {
    expect(validateShippingReport({ ...input, recipient: ['Bob', 'Cat'] }).message).toBe('Missing required fields.');
  });

  it('rejects an invalid email address', () => {
    expect(validateShippingReport({ ...input, email: 'nope' }).message).toBe('Invalid email address.');
  });

  it('reports an invalid event code as unrecognized', () => {
    expect(validateShippingReport({ ...input, code: '<b>' }).message).toBe('Unrecognized event code.');
  });

  it('rejects a recipient over the length limit', () => {
    expect(validateShippingReport({ ...input, recipient: 'x'.repeat(NAME_MAX_LENGTH + 1) }).valid).toBe(false);
  });

  it('rejects a delivery estimate over the length limit', () => {
    expect(validateShippingReport({ ...input, deliveryestimate: 'x'.repeat(DATE_TEXT_MAX_LENGTH + 1) }).valid).toBe(false);
  });
});

describe('validateReceiptReport', () => {
  const input = { email: ' ann@x.com ', code: ' abc ' };

  it('returns the trimmed email and the normalized event code', () => {
    expect(validateReceiptReport(input)).toEqual({
      valid: true,
      details: { email: 'ann@x.com', code: 'ABC' }
    });
  });

  it.each(['email', 'code'])('rejects a missing %s', (field) => {
    expect(validateReceiptReport({ ...input, [field]: ' ' }).message).toBe('Missing required fields.');
  });

  it('rejects a repeated email field instead of throwing', () => {
    expect(validateReceiptReport({ ...input, email: ['a@x.com', 'b@x.com'] }).message).toBe('Missing required fields.');
  });

  it('rejects an invalid email address', () => {
    expect(validateReceiptReport({ ...input, email: 'nope' }).message).toBe('Invalid email address.');
  });

  it('reports an invalid event code as unrecognized', () => {
    expect(validateReceiptReport({ ...input, code: 'a' }).message).toBe('Unrecognized event code.');
  });

  it('does not throw without input', () => {
    expect(validateReceiptReport(undefined).valid).toBe(false);
  });
});

describe('report form values', () => {
  it('copies only the shipping form fields, as typed', () => {
    expect(shippingFormValues({ recipient: 'Bob', email: 'a@x.com', code: 'abc', deliveryestimate: '2026-12-24', x: 1 }))
      .toEqual({ recipient: 'Bob', email: 'a@x.com', code: 'abc', deliveryestimate: '2026-12-24' });
  });

  it('copies only the receipt form fields, as typed', () => {
    expect(receiptFormValues({ email: 'a@x.com', code: 'abc', x: 1 })).toEqual({ email: 'a@x.com', code: 'abc' });
  });

  it('turns non-string values into empty strings', () => {
    expect(receiptFormValues({ email: ['a'], code: { $ne: '' } })).toEqual({ email: '', code: '' });
  });
});
