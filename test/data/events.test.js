const { findEventByCode, findEventWithPassword, updateEventDetails } = require('../../data/events');

function fakeDb({ matchedCount = 1, eventCount = 1, docs = [] } = {}) {
  const calls = { find: [], updateOne: [], countDocuments: [] };
  const collection = {
    find: jest.fn((query) => {
      calls.find.push(query);
      return { toArray: () => Promise.resolve(docs) };
    }),
    updateOne: jest.fn((filter, update) => {
      calls.updateOne.push({ filter, update });
      return Promise.resolve({ matchedCount });
    }),
    countDocuments: jest.fn((query) => {
      calls.countDocuments.push(query);
      return Promise.resolve(eventCount);
    })
  };
  return { db: { collection: jest.fn(() => collection) }, calls };
}

describe('findEventByCode', () => {
  it('queries by code alone and returns the event', async () => {
    const { db, calls } = fakeDb({ docs: [{ code: 'ABC', santaAssignments: [] }] });
    const event = await findEventByCode(db, 'ABC');
    expect(event).toEqual({ code: 'ABC', santaAssignments: [] });
    expect(calls.find).toEqual([{ code: 'ABC' }]);
  });

  it('returns null when no event has that code', async () => {
    const { db } = fakeDb({ docs: [] });
    expect(await findEventByCode(db, 'ABC')).toBeNull();
  });
});

describe('findEventWithPassword', () => {
  it('queries by code and string-coerced password and returns the event', async () => {
    const { db, calls } = fakeDb({ docs: [{ code: 'ABC' }] });
    const event = await findEventWithPassword(db, 'ABC', 'secret');
    expect(event).toEqual({ code: 'ABC' });
    expect(calls.find).toEqual([{ code: 'ABC', passwd: 'secret' }]);
  });

  it('coerces an injected operator object to a string', async () => {
    const { db, calls } = fakeDb();
    await findEventWithPassword(db, 'ABC', { $ne: '' });
    expect(typeof calls.find[0].passwd).toBe('string');
  });

  it('returns null when nothing matches', async () => {
    const { db } = fakeDb({ docs: [] });
    expect(await findEventWithPassword(db, 'ABC', 'nope')).toBeNull();
  });
});

describe('updateEventDetails', () => {
  const details = { name: 'New', description: 'Desc' };

  it('sets name and description on the event matching code and password', async () => {
    const { db, calls } = fakeDb({ matchedCount: 1 });
    const result = await updateEventDetails(db, 'ABC', 'secret', details);
    expect(result).toBe('updated');
    expect(calls.updateOne).toEqual([{
      filter: { code: 'ABC', passwd: 'secret' },
      update: { $set: { name: 'New', description: 'Desc' } }
    }]);
  });

  it('returns unauthorized when the event exists but the password is wrong', async () => {
    const { db, calls } = fakeDb({ matchedCount: 0, eventCount: 1 });
    expect(await updateEventDetails(db, 'ABC', 'bad', details)).toBe('unauthorized');
    expect(calls.countDocuments).toEqual([{ code: 'ABC' }]);
  });

  it('returns not-found when no event has the code', async () => {
    const { db } = fakeDb({ matchedCount: 0, eventCount: 0 });
    expect(await updateEventDetails(db, 'ABC', 'secret', details)).toBe('not-found');
  });

  it('only writes name and description, ignoring extra fields', async () => {
    const { db, calls } = fakeDb();
    await updateEventDetails(db, 'ABC', 'secret', { name: 'N', description: 'D', passwd: 'evil', code: 'X' });
    expect(calls.updateOne[0].update).toEqual({ $set: { name: 'N', description: 'D' } });
  });
});
