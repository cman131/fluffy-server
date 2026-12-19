const { ObjectId } = require('mongodb');

const DB_NAME = 'secretsanta';
const EVENTS = 'events';
const PARTICIPANTS = 'participants';
const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;

async function closeQuietly(client) {
  try {
    await client.close();
  } catch (err) {
    console.log('failed to close database client: ' + (err && err.message ? err.message : err));
  }
}

// Connects, runs work(db), and always closes the client, on success and on error.
async function withDatabase(mongoClient, url, work) {
  const client = await mongoClient.connect(url);
  try {
    return await work(client.db(DB_NAME));
  } finally {
    await closeQuietly(client);
  }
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
  toObjectId
};
