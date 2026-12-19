const { summarizeProgress } = require('../../services/event-progress');

describe('summarizeProgress', () => {
  it('returns zeros when there are no participants', () => {
    expect(summarizeProgress([])).toEqual({ total: 0, shipped: 0, received: 0 });
  });

  it('returns zeros when participants is undefined', () => {
    expect(summarizeProgress(undefined)).toEqual({ total: 0, shipped: 0, received: 0 });
  });

  it('counts shipped and received gifts', () => {
    const people = [
      { name: 'A', giftShipped: true },
      { name: 'B' },
      { name: 'C', giftShipped: true, giftReceived: true }
    ];
    expect(summarizeProgress(people)).toEqual({ total: 3, shipped: 2, received: 1 });
  });

  it('counts a received gift as shipped even when the shipped flag is missing', () => {
    expect(summarizeProgress([{ name: 'A', giftReceived: true }]))
      .toEqual({ total: 1, shipped: 1, received: 1 });
  });
});
