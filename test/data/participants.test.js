const {
  listByCode,
  findById,
  findByEmail,
  insert,
  updateDetails,
  markShipped,
  markReceived
} = require('../../data/participants');

const ID = '507f1f77bcf86cd799439011';

function fakeDb({ docs = [] } = {}) {
  const calls = { collection: [], find: [], insertOne: [], updateOne: [] };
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
      return Promise.resolve({});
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

describe('listByCode', () => {
  it('queries the participants collection by code', async () => {
    const { db, calls } = fakeDb({ docs: [{ name: 'Ann' }] });
    expect(await listByCode(db, 'ABC')).toEqual([{ name: 'Ann' }]);
    expect(calls.collection).toEqual(['participants']);
    expect(calls.find).toEqual([{ code: 'ABC' }]);
  });
});

describe('findById', () => {
  it('queries by ObjectId and code and returns the participant', async () => {
    const { db, calls } = fakeDb({ docs: [{ name: 'Ann' }] });
    expect(await findById(db, 'ABC', ID)).toEqual({ name: 'Ann' });
    expect(calls.find).toHaveLength(1);
    expect(String(calls.find[0]._id)).toBe(ID);
    expect(calls.find[0].code).toBe('ABC');
  });

  it('returns null when nothing matches', async () => {
    const { db } = fakeDb({ docs: [] });
    expect(await findById(db, 'ABC', ID)).toBeNull();
  });

  it('returns null without querying for a malformed id', async () => {
    const { db, calls } = fakeDb();
    expect(await findById(db, 'ABC', 'nope')).toBeNull();
    expect(await findById(db, 'ABC', undefined)).toBeNull();
    expect(calls.find).toEqual([]);
  });

  it('never passes an operator object to the query', async () => {
    const { db, calls } = fakeDb();
    expect(await findById(db, 'ABC', { $ne: '' })).toBeNull();
    expect(calls.find).toEqual([]);
  });
});

describe('findByEmail', () => {
  const docs = [{ name: 'Ann', email: 'Ann@Example.com' }, { name: 'Bob', email: 'bob@example.com' }];

  it('matches case-insensitively within the event', async () => {
    const { db, calls } = fakeDb({ docs });
    expect(await findByEmail(db, 'ABC', 'ANN@example.COM')).toEqual(docs[0]);
    expect(calls.find).toEqual([{ code: 'ABC' }]);
  });

  it('returns null when no participant has that email', async () => {
    const { db } = fakeDb({ docs });
    expect(await findByEmail(db, 'ABC', 'cat@example.com')).toBeNull();
  });
});

describe('insert', () => {
  it('inserts the participant document and reports it created', async () => {
    const { db, calls } = fakeDb();
    const outcome = await insert(db, { name: 'Ann', code: 'ABC' });
    expect(outcome).toBe('created');
    expect(calls.insertOne).toEqual([{ name: 'Ann', code: 'ABC' }]);
  });

  it('reports a duplicate when the unique email index rejects the insert', async () => {
    const { db } = fakeDb();
    db.collection().insertOne.mockRejectedValue(Object.assign(new Error('E11000'), { code: 11000 }));
    expect(await insert(db, { name: 'Ann', code: 'ABC' })).toBe('duplicate');
  });

  it('rethrows any other insert failure', async () => {
    const { db } = fakeDb();
    db.collection().insertOne.mockRejectedValue(new Error('network down'));
    await expect(insert(db, { name: 'Ann', code: 'ABC' })).rejects.toThrow('network down');
  });
});

describe('updateDetails', () => {
  it('sets the details on the participant scoped by code', async () => {
    const { db, calls } = fakeDb();
    await updateDetails(db, 'ABC', 'pid', { name: 'Ann' });
    expect(calls.updateOne).toEqual([{ filter: { _id: 'pid', code: 'ABC' }, update: { $set: { name: 'Ann' } } }]);
  });
});

describe('markShipped', () => {
  it('flags the gift shipped with the delivery estimate', async () => {
    const { db, calls } = fakeDb();
    await markShipped(db, 'ABC', 'pid', 'Friday');
    expect(calls.updateOne).toEqual([{
      filter: { _id: 'pid', code: 'ABC' },
      update: { $set: { giftShipped: true, estimatedDeliveryDate: 'Friday' } }
    }]);
  });
});

describe('markReceived', () => {
  it('flags the gift received only when it has shipped', async () => {
    const { db, calls } = fakeDb();
    await markReceived(db, 'ABC', 'pid');
    expect(calls.updateOne).toEqual([{
      filter: { _id: 'pid', giftShipped: true, code: 'ABC' },
      update: { $set: { giftReceived: true } }
    }]);
  });
});
