const { EVENTS, isDuplicateKeyError } = require('./database');
const { listByCode } = require('./participants');

// Returns the event with this code, or null.
async function findEventByCode(db, code) {
  const events = await db.collection(EVENTS).find({ code: code }).toArray();
  return events && events.length > 0 ? events[0] : null;
}

// The single password check for organizer actions. The password is coerced to
// a string so request objects can never be used as Mongo query operators.
function passwordFilter(code, passwd) {
  return { code: code, passwd: String(passwd) };
}

// Returns the event matching code + password, or null.
async function findEventWithPassword(db, code, passwd) {
  const events = await db.collection(EVENTS).find(passwordFilter(code, passwd)).toArray();
  return events && events.length > 0 ? events[0] : null;
}

// Updates name and description when code + password match.
// Resolves to 'updated', 'unauthorized' (wrong password) or 'not-found'.
async function updateEventDetails(db, code, passwd, details) {
  const collection = db.collection(EVENTS);
  const result = await collection.updateOne(
    passwordFilter(code, passwd),
    { $set: { name: details.name, description: details.description } }
  );
  if (result.matchedCount > 0) {
    return 'updated';
  }
  const count = await collection.countDocuments({ code: code });
  return count > 0 ? 'unauthorized' : 'not-found';
}

// Returns { event, participants } for this code, or null when there is no such event.
async function findEventWithParticipants(db, code) {
  const event = await findEventByCode(db, code);
  if (!event) {
    return null;
  }
  const participants = await listByCode(db, code);
  return { event, participants };
}

// Inserts the event. Resolves to 'created', or 'duplicate' when the unique
// code index rejects it, so a double-submit gives the same outcome as a clash.
async function createEvent(db, event) {
  try {
    await db.collection(EVENTS).insertOne(event);
    return 'created';
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      return 'duplicate';
    }
    throw err;
  }
}

async function saveAssignments(db, code, assignments) {
  await db.collection(EVENTS).updateOne({ code: code }, { $set: { santaAssignments: assignments } });
}

module.exports = {
  findEventByCode,
  findEventWithParticipants,
  createEvent,
  saveAssignments,
  findEventWithPassword,
  updateEventDetails
};
