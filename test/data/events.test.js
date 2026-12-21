const {
  findEventByCode,
  findEventWithParticipants,
  findEventWithPassword,
  updateEventDetails,
  eventExists,
  createEvent,
  saveAssignments
} = require('../../data/events');

function fakeDb({ matchedCount = 1, eventCount = 1, docs = [] } = {}) {
  const calls = { find: [], updateOne: [], countDocuments: [], insertOne: [], collection: [] };
  const collection = {
    find: jest.fn((query) => {
      calls.find.push(query);
      return { toArray: () => Promise.resolve(docs) };
    }),
    insertOne: jest.fn((doc) => {
      calls.insertOne.push(doc);
      return Promise.resolve({});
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
  const db = {
    collection: jest.fn((name) => {
      calls.collection.push(name);
      return collection;
    })
  };
  return { db, calls };
}

// A db whose events and participants collections return different documents.
function fakeTwoCollectionDb({ events = [], participants = [] }) {
  const docs = { events, participants };
  return {
    collection: (name) => ({ find: () => ({ toArray: () => Promise.resolve(docs[name]) }) })
  };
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

describe('findEventWithParticipants', () => {
  it('returns the event with its participants', async () => {
    const db = fakeTwoCollectionDb({ events: [{ code: 'ABC' }], participants: [{ name: 'Ann' }] });
    expect(await findEventWithParticipants(db, 'ABC')).toEqual({
      event: { code: 'ABC' },
      participants: [{ name: 'Ann' }]
    });
  });

  it('returns null when the event does not exist', async () => {
    const db = fakeTwoCollectionDb({ events: [], participants: [{ name: 'Ann' }] });
    expect(await findEventWithParticipants(db, 'ABC')).toBeNull();
  });
});

describe('eventExists', () => {
  it('is true when an event has the code', async () => {
    const { db, calls } = fakeDb({ eventCount: 1 });
    expect(await eventExists(db, 'ABC')).toBe(true);
    expect(calls.collection).toEqual(['events']);
    expect(calls.countDocuments).toEqual([{ code: 'ABC' }]);
  });

  it('is false when no event has the code', async () => {
    const { db } = fakeDb({ eventCount: 0 });
    expect(await eventExists(db, 'ABC')).toBe(false);
  });
});

describe('createEvent', () => {
  it('inserts the event document', async () => {
    const { db, calls } = fakeDb();
    await createEvent(db, { code: 'ABC', name: 'Party' });
    expect(calls.collection).toEqual(['events']);
    expect(calls.insertOne).toEqual([{ code: 'ABC', name: 'Party' }]);
  });
});

describe('saveAssignments', () => {
  it('stores the assignments on the event with this code', async () => {
    const { db, calls } = fakeDb();
    await saveAssignments(db, 'ABC', [{ name: 'Ann' }]);
    expect(calls.updateOne).toEqual([{
      filter: { code: 'ABC' },
      update: { $set: { santaAssignments: [{ name: 'Ann' }] } }
    }]);
  });
});
