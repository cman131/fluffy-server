const { isEventStarted, EVENT_STARTED_MESSAGE } = require('../../services/event-state');

describe('isEventStarted', () => {
  it('is true when the event has santa assignments', () => {
    expect(isEventStarted({ code: 'ABC', santaAssignments: [{ name: 'A' }] })).toBe(true);
  });

  it('is true when the assignments list is empty, matching how /manage reads it', () => {
    expect(isEventStarted({ code: 'ABC', santaAssignments: [] })).toBe(true);
  });

  it('is false when the event has no santa assignments', () => {
    expect(isEventStarted({ code: 'ABC' })).toBe(false);
  });

  it('is false when there is no event', () => {
    expect(isEventStarted(null)).toBe(false);
    expect(isEventStarted(undefined)).toBe(false);
  });
});

describe('EVENT_STARTED_MESSAGE', () => {
  it('uses the wording the update-registration page already shows', () => {
    expect(EVENT_STARTED_MESSAGE).toBe('Event has already begun.');
  });
});
