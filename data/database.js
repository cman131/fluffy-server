const { ObjectId } = require('mongodb');

const DB_NAME = 'secretsanta';
const EVENTS = 'events';
const PARTICIPANTS = 'participants';
const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;
const DUPLICATE_KEY_CODE = 11000;
const CASE_INSENSITIVE = { locale: 'en', strength: 2 };

// One pending/connected client per driver object (the object injected as req.db),
// so tests that inject a fake driver never share a client with each other.
let sharedClients = new WeakMap();

function describeError(err) {
  return err && err.message ? err.message : String(err);
}

async function closeQuietly(client) {
  try {
    await client.close();
  } catch (err) {
    console.log('failed to close database client: ' + describeError(err));
  }
}

// True when a write was rejected by a unique index.
function isDuplicateKeyError(err) {
  return Boolean(err) && err.code === DUPLICATE_KEY_CODE;
}

// Creates the unique indexes that make registration and event creation safe to
// repeat. Safe to run on every start. A failure (for example pre-existing
// duplicates) is logged and the app keeps serving, just without that guarantee.
async function ensureIndexes(db) {
  try {
    await db.collection(EVENTS).createIndex({ code: 1 }, { unique: true, name: 'unique_event_code' });
    await db.collection(PARTICIPANTS).createIndex(
      { code: 1, email: 1 },
      { unique: true, name: 'unique_participant_email', collation: CASE_INSENSITIVE }
    );
  } catch (err) {
    console.log('failed to create indexes: ' + describeError(err));
  }
}

async function connectAndPrepare(mongoClient, url) {
  const client = await mongoClient.connect(url);
  try {
    await ensureIndexes(client.db(DB_NAME));
  } catch (err) {
    await closeQuietly(client);
    throw err;
  }
  return client;
}

// Returns the app-wide client, connecting on first use. A failed connect is not
// cached, so the next request tries again.
function sharedClient(mongoClient, url) {
  let pending = sharedClients.get(mongoClient);
  if (!pending) {
    pending = connectAndPrepare(mongoClient, url);
    sharedClients.set(mongoClient, pending);
    pending.catch(() => {
      if (sharedClients.get(mongoClient) === pending) {
        sharedClients.delete(mongoClient);
      }
    });
  }
  return pending;
}

// Runs work(db) on the shared, pooled client. The client stays open between calls.
async function withDatabase(mongoClient, url, work) {
  const client = await sharedClient(mongoClient, url);
  return work(client.db(DB_NAME));
}

// Closes the shared client, for process shutdown. Never rejects.
async function closeSharedClient(mongoClient) {
  const pending = sharedClients.get(mongoClient);
  if (!pending) {
    return;
  }
  sharedClients.delete(mongoClient);
  // A failed connect was already reported to the request that triggered it.
  const client = await pending.catch(() => null);
  if (client) {
    await closeQuietly(client);
  }
}

// Drops every cached client without closing it. For tests that swap the driver
// between cases; the app itself uses closeSharedClient at shutdown.
function forgetSharedClients() {
  sharedClients = new WeakMap();
}

// Returns an ObjectId for a 24-char hex string, or null for anything else.
function toObjectId(value) {
  if (typeof value !== 'string' || !OBJECT_ID_PATTERN.test(value)) {
    return null;
  }
  return new ObjectId(value);
}

module.exports = {
  DB_NAME,
  EVENTS,
  PARTICIPANTS,
  withDatabase,
  closeSharedClient,
  forgetSharedClients,
  ensureIndexes,
  isDuplicateKeyError,
  toObjectId
};
