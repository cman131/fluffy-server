const { ObjectId } = require('mongodb');
const { withDatabase, DB_NAME, toObjectId } = require('../../data/database');

function fakeClient() {
  const db = { name: 'db-handle' };
  return { db: jest.fn(() => db), close: jest.fn().mockResolvedValue(undefined), handle: db };
}

describe('withDatabase', () => {
  let logSpy;

  beforeEach(() => {
    logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    logSpy.mockRestore();
  });

  it('passes the named database to the work function and returns its result', async () => {
    const client = fakeClient();
    const mongoClient = { connect: jest.fn().mockResolvedValue(client) };

    const result = await withDatabase(mongoClient, 'mongodb://x', async (db) => {
      expect(db).toBe(client.handle);
      return 'done';
    });

    expect(mongoClient.connect).toHaveBeenCalledWith('mongodb://x');
    expect(client.db).toHaveBeenCalledWith(DB_NAME);
    expect(result).toBe('done');
    expect(client.close).toHaveBeenCalledTimes(1);
  });

  it('closes the client and rethrows when the work function fails', async () => {
    const client = fakeClient();
    const mongoClient = { connect: jest.fn().mockResolvedValue(client) };

    await expect(withDatabase(mongoClient, 'u', async () => {
      throw new Error('boom');
    })).rejects.toThrow('boom');
    expect(client.close).toHaveBeenCalledTimes(1);
  });

  it('closes the client when selecting the database throws', async () => {
    const client = fakeClient();
    client.db.mockImplementation(() => {
      throw new Error('db exploded');
    });
    const mongoClient = { connect: jest.fn().mockResolvedValue(client) };

    await expect(withDatabase(mongoClient, 'u', async () => 'x')).rejects.toThrow('db exploded');
    expect(client.close).toHaveBeenCalledTimes(1);
  });

  it('rejects without trying to close when connecting fails', async () => {
    const mongoClient = { connect: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')) };
    await expect(withDatabase(mongoClient, 'u', async () => 'x')).rejects.toThrow('ECONNREFUSED');
  });

  it('keeps the work result when closing the client fails', async () => {
    const client = fakeClient();
    client.close.mockRejectedValue(new Error('close failed'));
    const mongoClient = { connect: jest.fn().mockResolvedValue(client) };

    await expect(withDatabase(mongoClient, 'u', async () => 'ok')).resolves.toBe('ok');
  });
});

describe('toObjectId', () => {
  it('converts a 24-character hex string', () => {
    const id = toObjectId('507f1f77bcf86cd799439011');
    expect(id).toBeInstanceOf(ObjectId);
    expect(id.toHexString()).toBe('507f1f77bcf86cd799439011');
  });

  it('returns null for anything else', () => {
    expect(toObjectId('abc')).toBeNull();
    expect(toObjectId('12charstring')).toBeNull();
    expect(toObjectId({ $ne: null })).toBeNull();
    expect(toObjectId(undefined)).toBeNull();
  });
});
