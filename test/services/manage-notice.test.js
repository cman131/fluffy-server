const { noticeFromQuery } = require('../../services/manage-notice');

describe('noticeFromQuery', () => {
  it.each([
    ['iscreation', 'Event created'],
    ['isaddition', 'Participant added'],
    ['isupdated', 'Registration updated'],
    ['isshipped', 'Shipping reported'],
    ['isreceived', 'Gift receipt reported'],
    ['isedited', 'Event details updated']
  ])('returns a specific message for %s', (flag, message) => {
    expect(noticeFromQuery({ [flag]: 'true' })).toBe(message);
  });

  it('returns null when no flag is present', () => {
    expect(noticeFromQuery({ code: 'ABC' })).toBeNull();
    expect(noticeFromQuery({})).toBeNull();
    expect(noticeFromQuery(undefined)).toBeNull();
  });

  it('ignores non-string flag values such as injected objects', () => {
    expect(noticeFromQuery({ isaddition: { $ne: '' } })).toBeNull();
  });
});
