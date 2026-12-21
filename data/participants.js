const { PARTICIPANTS, toObjectId, isDuplicateKeyError } = require('./database');
const { sameText } = require('../services/validation');

// Every query is scoped by event code so one event can never touch another's participants.

// Returns every participant registered under this event code.
async function listByCode(db, code) {
  return db.collection(PARTICIPANTS).find({ code: code }).toArray();
}

// Returns the participant with this id in this event, or null (also for a malformed id).
async function findById(db, code, id) {
  const objectId = toObjectId(typeof id === 'string' ? id : '');
  if (!objectId) {
    return null;
  }
  const found = await db.collection(PARTICIPANTS).find({ _id: objectId, code: code }).toArray();
  return found.length > 0 ? found[0] : null;
}

// Returns the participant in this event with this email (case-insensitive), or null.
async function findByEmail(db, code, email) {
  const participants = await listByCode(db, code);
  return participants.find((participant) => sameText(participant.email, email)) || null;
}

// Inserts the participant. Resolves to 'created', or 'duplicate' when the unique
// (code, email) index rejects it, so a double-submit never adds a second row.
async function insert(db, participant) {
  try {
    await db.collection(PARTICIPANTS).insertOne(participant);
    return 'created';
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      return 'duplicate';
    }
    throw err;
  }
}

async function updateDetails(db, code, id, details) {
  await db.collection(PARTICIPANTS).updateOne({ _id: id, code: code }, { $set: details });
}

async function markShipped(db, code, id, estimatedDeliveryDate) {
  await db.collection(PARTICIPANTS).updateOne(
    { _id: id, code: code },
    { $set: { giftShipped: true, estimatedDeliveryDate: estimatedDeliveryDate } }
  );
}

// Only a participant whose gift has shipped can be marked received.
async function markReceived(db, code, id) {
  await db.collection(PARTICIPANTS).updateOne(
    { _id: id, giftShipped: true, code: code },
    { $set: { giftReceived: true } }
  );
}

module.exports = {
  listByCode,
  findById,
  findByEmail,
  insert,
  updateDetails,
  markShipped,
  markReceived
};
