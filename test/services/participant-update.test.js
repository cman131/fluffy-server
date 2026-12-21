const { validateParticipantUpdate, participantFormValues } = require('../../services/participant-update');

const VALID = {
  email: ' a@b.com ',
  name: ' Pat ',
  address: ' 1 Main St ',
  interests: 'knitting',
  spouse: 'abc123',
  participant_id: '507f1f77bcf86cd799439011'
};

describe('validateParticipantUpdate', () => {
  it('trims fields and returns the details to store when the input is valid', () => {
    const result = validateParticipantUpdate(VALID);
    expect(result).toEqual({
      valid: true,
      details: {
        name: 'Pat',
        email: 'a@b.com',
        address: '1 Main St',
        interests: 'knitting',
        spouse: 'abc123'
      }
    });
  });

  it('leaves interests and spouse undefined when they are blank', () => {
    const result = validateParticipantUpdate({ ...VALID, interests: '', spouse: '' });
    expect(result.valid).toBe(true);
    expect(result.details.interests).toBeUndefined();
    expect(result.details.spouse).toBeUndefined();
  });

  it.each(['name', 'email', 'address'])('rejects a missing %s', (field) => {
    const result = validateParticipantUpdate({ ...VALID, [field]: '' });
    expect(result).toEqual({ valid: false, message: 'Missing required fields.' });
  });

  it('rejects an invalid email address', () => {
    const result = validateParticipantUpdate({ ...VALID, email: 'not-an-email' });
    expect(result).toEqual({ valid: false, message: 'Invalid email address.' });
  });

  it('rejects non-string values such as injected operator objects', () => {
    expect(validateParticipantUpdate({ ...VALID, name: { $ne: '' } }).valid).toBe(false);
    expect(validateParticipantUpdate({ ...VALID, spouse: { $ne: '' } }).valid).toBe(false);
    expect(validateParticipantUpdate({ ...VALID, interests: ['x'] }).valid).toBe(false);
  });

  it('does not throw when the body is missing', () => {
    expect(validateParticipantUpdate(undefined).valid).toBe(false);
  });
});

describe('participantFormValues', () => {
  it('keeps the participant id and typed values, including the email', () => {
    expect(participantFormValues(VALID)).toEqual({
      participant_id: '507f1f77bcf86cd799439011',
      name: ' Pat ',
      email: ' a@b.com ',
      address: ' 1 Main St ',
      interests: 'knitting',
      spouse: 'abc123'
    });
  });

  it('never includes other body fields such as passwords', () => {
    const values = participantFormValues({ ...VALID, passwd: 'secret', code: 'ABC' });
    expect(Object.keys(values).sort()).toEqual(
      ['address', 'email', 'interests', 'name', 'participant_id', 'spouse']
    );
  });

  it('turns non-string values into empty strings', () => {
    expect(participantFormValues({ name: { $ne: '' } }).name).toBe('');
  });
});
