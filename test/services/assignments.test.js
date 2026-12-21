const { gifteeOf, santaOf, hasAdjacentSpouses } = require('../../services/assignments');

const ann = { _id: 'a', name: 'Ann' };
const bob = { _id: 'b', name: 'Bob' };
const cat = { _id: 'c', name: 'Cat' };
const ring = [ann, bob, cat];

describe('gifteeOf', () => {
  it('returns the next participant in the ring', () => {
    expect(gifteeOf(ring, 0)).toBe(bob);
    expect(gifteeOf(ring, 1)).toBe(cat);
  });

  it('wraps from the last participant to the first', () => {
    expect(gifteeOf(ring, 2)).toBe(ann);
  });

  it('returns the only participant for a ring of one', () => {
    expect(gifteeOf([ann], 0)).toBe(ann);
  });
});

describe('santaOf', () => {
  it('returns the previous participant in the ring', () => {
    expect(santaOf(ring, 1)).toBe(ann);
    expect(santaOf(ring, 2)).toBe(bob);
  });

  it('wraps from the first participant to the last', () => {
    expect(santaOf(ring, 0)).toBe(cat);
  });
});

describe('hasAdjacentSpouses', () => {
  it('is false when no neighbours are spouses', () => {
    expect(hasAdjacentSpouses(ring)).toBe(false);
  });

  it('is true when a participant lists the next one as spouse', () => {
    expect(hasAdjacentSpouses([{ _id: 'a', spouse: 'b' }, bob, cat])).toBe(true);
  });

  it('is true when the next participant lists this one as spouse', () => {
    expect(hasAdjacentSpouses([ann, { _id: 'b', spouse: 'a' }, cat])).toBe(true);
  });

  it('checks the wrap-around from last to first', () => {
    expect(hasAdjacentSpouses([ann, bob, { _id: 'c', spouse: 'a' }])).toBe(true);
  });
});
