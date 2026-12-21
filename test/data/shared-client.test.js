const {
  withDatabase,
  closeSharedClient,
  ensureIndexes,
  isDuplicateKeyError,
  DB_NAME
} = require('../../data/database');

function fakeDb() {
  const createIndex = jest.fn().mockResolvedValue('ok');
  const collection = jest.fn(() => ({ createIndex }));
  return { db: { collection }, collection, createIndex };
}

function fakeClient(db) {
  return { db: jest.fn(() => db), close: jest.fn().mockResolvedValue(undefined) };
}

describe('shared client', () => {
  let logSpy;
  let mongoClient;
  let client;
  let dbParts;

  beforeEach(() => {
    logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    dbParts = fakeDb();
    client = fakeClient(dbParts.db);
    mongoClient = { connect: jest.fn().mockResolvedValue(client) };
  });

  afterEach(async () => {
    await closeSharedClient(mongoClient);
    logSpy.mockRestore();
  });

  it('connects once and reuses the client across calls', async () => {
    await withDatabase(mongoClient, 'u', async () => 'a');
    await withDatabase(mongoClient, 'u', async () => 'b');
    expect(mongoClient.connect).toHaveBeenCalledTimes(1);
    expect(client.db).toHaveBeenCalledWith(DB_NAME);
  });

  it('shares one connection between concurrent first calls', async () => {
    await Promise.all([
      withDatabase(mongoClient, 'u', async () => 1),
      withDatabase(mongoClient, 'u', async () => 2)
    ]);
    expect(mongoClient.connect).toHaveBeenCalledTimes(1);
  });

  it('does not close the client after a call, on success or failure', async () => {
    await withDatabase(mongoClient, 'u', async () => 'x');
    await expect(withDatabase(mongoClient, 'u', async () => {
      throw new Error('boom');
    })).rejects.toThrow('boom');
    expect(client.close).not.toHaveBeenCalled();
  });

  it('ensures indexes once per client, not once per call', async () => {
    await withDatabase(mongoClient, 'u', async () => 'a');
    await withDatabase(mongoClient, 'u', async () => 'b');
    expect(dbParts.createIndex).toHaveBeenCalledTimes(2);
  });

  it('serves requests and logs when index creation fails', async () => {
    dbParts.createIndex.mockRejectedValue(new Error('E11000 duplicate key'));
    const result = await withDatabase(mongoClient, 'u', async () => 'still works');
    expect(result).toBe('still works');
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('failed to create indexes'));
  });

  it('retries connecting on the next call after a failed connect', async () => {
    mongoClient.connect.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    await expect(withDatabase(mongoClient, 'u', async () => 'x')).rejects.toThrow('ECONNREFUSED');
    await expect(withDatabase(mongoClient, 'u', async () => 'ok')).resolves.toBe('ok');
    expect(mongoClient.connect).toHaveBeenCalledTimes(2);
  });

  it('closes the client and rethrows when selecting the database fails', async () => {
    client.db.mockImplementation(() => {
      throw new Error('db exploded');
    });
    await expect(withDatabase(mongoClient, 'u', async () => 'x')).rejects.toThrow('db exploded');
    expect(client.close).toHaveBeenCalledTimes(1);
  });

  it('closes the shared client on shutdown and reconnects afterwards', async () => {
    await withDatabase(mongoClient, 'u', async () => 'a');
    await closeSharedClient(mongoClient);
    expect(client.close).toHaveBeenCalledTimes(1);
    await withDatabase(mongoClient, 'u', async () => 'b');
    expect(mongoClient.connect).toHaveBeenCalledTimes(2);
  });

  it('does nothing on shutdown when no client was ever created', async () => {
    await expect(closeSharedClient({})).resolves.toBeUndefined();
  });

  it('logs and resolves when closing the shared client fails', async () => {
    await withDatabase(mongoClient, 'u', async () => 'a');
    client.close.mockRejectedValue(new Error('close failed'));
    await expect(closeSharedClient(mongoClient)).resolves.toBeUndefined();
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('close failed'));
  });
});

describe('ensureIndexes', () => {
  it('creates a unique index on event code', async () => {
    const { db, collection, createIndex } = fakeDb();
    await ensureIndexes(db);
    expect(collection).toHaveBeenCalledWith('events');
    expect(createIndex).toHaveBeenCalledWith({ code: 1 }, { unique: true, name: 'unique_event_code' });
  });

  it('creates a case-insensitive unique index on participant code + email', async () => {
    const { db, collection, createIndex } = fakeDb();
    await ensureIndexes(db);
    expect(collection).toHaveBeenCalledWith('participants');
    expect(createIndex).toHaveBeenCalledWith(
      { code: 1, email: 1 },
      { unique: true, name: 'unique_participant_email', collation: { locale: 'en', strength: 2 } }
    );
  });
});

describe('isDuplicateKeyError', () => {
  it('is true only for Mongo duplicate-key errors (11000)', () => {
    expect(isDuplicateKeyError({ code: 11000 })).toBe(true);
    expect(isDuplicateKeyError({ code: 121 })).toBe(false);
    expect(isDuplicateKeyError(new Error('x'))).toBe(false);
    expect(isDuplicateKeyError(null)).toBe(false);
  });
});
