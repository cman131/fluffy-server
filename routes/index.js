var express = require('express');
var router = express.Router();
const mailer = require('../services/mailer');
const emailNotes = require('../services/email-notes');
const siteUrl = require('../services/site-url');
const {
  isValidEventCode,
  EVENT_CODE_MIN_LENGTH,
  EVENT_CODE_MAX_LENGTH,
  EVENT_CODE_HTML_PATTERN
} = require('../services/event-code');
const { sendServerError } = require('../services/server-error');
const { noticeFromQuery } = require('../services/manage-notice');
const { summarizeProgress } = require('../services/event-progress');
const { loadConfig } = require('../services/app-config');
const { EVENTS, PARTICIPANTS, withDatabase, toObjectId } = require('../data/database');
const { findEventByCode, findEventWithPassword, updateEventDetails } = require('../data/events');
const { validateEventDetails } = require('../services/event-details');
const { isEventStarted, EVENT_STARTED_MESSAGE } = require('../services/event-state');

const config = loadConfig();
const EDIT_PASSWORD_FAILURE = 'Incorrect event password. Your changes were not saved.';

// Runs work(db) with a connected database; any failure becomes a 500 response.
async function runWithDatabase(req, res, work) {
  try {
    await withDatabase(req.db, config.url, work);
  } catch (err) {
    sendServerError(res, err);
  }
}

/* GET home page. */
router.get('/', function(req, res, next) {
  res.render('index', { title: 'Secret Santa' });
});

router.get('/create', function(req, res, next) {
  var result = {title: 'Create Secret Santa Event'};
  result.name = req.query.name || '';
  result.code = req.query.code || '';
  result.description = req.query.description || '';
  result.codeMinLength = EVENT_CODE_MIN_LENGTH;
  result.codeMaxLength = EVENT_CODE_MAX_LENGTH;
  result.codePattern = EVENT_CODE_HTML_PATTERN;
  if(req.query.failure) {
    result.failure = true;
    result.message = req.query.message || 'Issue Unknown. Contact admin.';
  }
  res.render('create', result);
});

router.post('/createevent', async function(req, res) {
  // Ensure we have required params
  if(!req.body.code || !req.body.name || !req.body.passwd) {
    console.log('Not added. Missing parameters.');
    res.redirect('/create?failure=true&message=Missing required fields.'+
     '&name='+encodeURIComponent(req.body.name || '')+
     '&code='+encodeURIComponent(req.body.code || '')+
     '&passwd='+encodeURIComponent(req.body.passwd || '')+
     '&description='+encodeURIComponent(req.body.description || ''));
    return;
  } else if(!isValidEventCode(req.body.code)) {
    console.log('Not added. Invalid Code.');
    res.redirect('/create?failure=true&message=Invalid event code.'+
     '&name='+encodeURIComponent(req.body.name || '')+
     '&code='+encodeURIComponent(req.body.code || '')+
     '&passwd='+encodeURIComponent(req.body.passwd || '')+
     '&description='+encodeURIComponent(req.body.description || ''));
    return;
  }

  var temp = {
    name: req.body.name,
    passwd: req.body.passwd,
    code: req.body.code.toUpperCase()
  };
  if(req.body.description) {
    temp.description = req.body.description;
  }

  await runWithDatabase(req, res, async (db) => {
    console.log("successfully connected to the database");
    var dbeve = db.collection(EVENTS);
    const count = await dbeve.countDocuments({code: temp.code});
    if(count > 0) {
      res.redirect('/create?failure=true&message=Event code already taken.'+
       '&name='+encodeURIComponent(req.body.name || '')+
       '&code='+encodeURIComponent(req.body.code || '')+
       '&passwd='+encodeURIComponent(req.body.passwd || '')+
       '&description='+encodeURIComponent(req.body.description || ''));
      return;
    }
    await dbeve.insertOne(temp);
    console.log('Successfully created: ' + temp.name);
    res.redirect('/manage?iscreation=true&code='+temp.code);
  });
});

router.get('/message-participant', async function(req, res, next) {
  var result = {title: 'Secret Santa - Message a participant anonymously'};
  result.recipient = req.query.recipient || '';
  result.code = req.query.code || '';
  result.messagebody = req.query.messagebody || '';
  if(req.query.failure) {
    result.failure = true;
    result.message = req.query.message || 'Issue Unknown. Contact admin.';
  }

  const docs = await getParticipants(result.code, req, res);
  if (docs) {
    result.participants = docs;
    res.render('message-participant', result);
  }
});

router.get('/message-santa', function(req, res, next) {
  var result = {title: 'Secret Santa - Message your secret santa'};
  result.email = req.query.email || '';
  result.code = req.query.code || '';
  result.messagebody = req.query.messagebody || '';
  if(req.query.failure) {
    result.failure = true;
    result.message = req.query.message || 'Issue Unknown. Contact admin.';
  }
  res.render('message-santa', result);
});

router.post('/message-santa', async function(req, res) {
  console.log(req.body);
  // Ensure we have required params
  if(!req.body.email || !req.body.messagebody || !req.body.code) {
    console.log('Not added. Missing parameters.');
    res.redirect('/message-santa?failure=true&message=Missing required fields.'+
     '&messagebody='+encodeURIComponent(req.body.messagebody || '')+
     '&email='+encodeURIComponent(req.body.email || '')+
     '&code='+encodeURIComponent(req.body.code || ''));
    return;
  } else if(!validateEmail(req.body.email.trim())) {
    console.log('Not added. Invalid email address.');
    res.redirect('/message-santa?failure=true&message=Invalid email address.'+
     '&messagebody='+encodeURIComponent(req.body.messagebody || '')+
     '&email='+encodeURIComponent(req.body.email || '')+
     '&code='+encodeURIComponent(req.body.code || ''));
    return;
  } else if(!isValidEventCode(req.body.code)) {
    console.log('Not added. Invalid Code.');
    res.redirect('/message-santa?failure=true&message=Unrecognized event code.'+
     '&messagebody='+encodeURIComponent(req.body.messagebody || '')+
     '&email='+encodeURIComponent(req.body.email || '')+
     '&code='+encodeURIComponent(req.body.code || ''));
    return;
  }

  var temp = {
    messagebody: req.body.messagebody,
    email: req.body.email.trim(),
    code: req.body.code.toUpperCase()
  };

  await runWithDatabase(req, res, async (db) => {
    console.log("successfully connected to the database");
    const events = await db.collection(EVENTS).find({code: temp.code}).toArray();
    if(!events || events.length <= 0) {
      res.redirect('/message-santa?failure=true&message=Unrecognized event code.'+
        '&messagebody='+encodeURIComponent(req.body.messagebody || '')+
        '&email='+encodeURIComponent(req.body.email || '')+
        '&code='+encodeURIComponent(req.body.code || ''));
      return;
    }
    const event = events[0];
    if (!event.santaAssignments) {
      res.redirect('/message-santa?failure=true&message=This event has not started yet.'+
        '&messagebody='+encodeURIComponent(req.body.messagebody || '')+
        '&email='+encodeURIComponent(req.body.email || '')+
        '&code='+encodeURIComponent(req.body.code || ''));
      return;
    }
    const filteredParticipants = event.santaAssignments.filter(participant => participant.email.trim().toUpperCase() === temp.email.trim().toUpperCase());
    if (filteredParticipants.length <= 0) {
      res.redirect('/message-santa?failure=true&message=Email unrecognized.'+
        '&messagebody='+encodeURIComponent(req.body.messagebody || '')+
        '&email='+encodeURIComponent(req.body.email || '')+
        '&code='+encodeURIComponent(req.body.code || ''));
      return;
    }
    const sendingParticipant = filteredParticipants[0];
    let recipientIndex = event.santaAssignments.indexOf(sendingParticipant) - 1;
    recipientIndex = recipientIndex <= -1 ? event.santaAssignments.length - 1 : recipientIndex;
    const receivingParticipant = event.santaAssignments[recipientIndex];

    sendCustomEmail(config, temp.code, receivingParticipant, temp.messagebody, sendingParticipant.name);
    res.redirect('/manage?successfuloperation=true&code='+temp.code);
  });
});

router.post('/message-participant', async function(req, res) {
  // Ensure we have required params
  if(!req.body.recipient || !req.body.messagebody || !req.body.code) {
    console.log('Not added. Missing parameters.');
    res.redirect('/message-participant?failure=true&message=Missing required fields.'+
     '&recipient='+encodeURIComponent(req.body.recipient || '')+
     '&messagebody='+encodeURIComponent(req.body.messagebody || '')+
     '&code='+encodeURIComponent(req.body.code || ''));
    return;
  } else if(!isValidEventCode(req.body.code)) {
    console.log('Not added. Invalid Code.');
    res.redirect('/message-participant?failure=true&message=Unrecognized event code.'+
     '&recipient='+encodeURIComponent(req.body.recipient || '')+
     '&messagebody='+encodeURIComponent(req.body.messagebody || '')+
     '&code='+encodeURIComponent(req.body.code || ''));
    return;
  }

  var temp = {
    recipient: req.body.recipient.trim(),
    messagebody: req.body.messagebody,
    code: req.body.code.toUpperCase()
  };

  await runWithDatabase(req, res, async (db) => {
    console.log("successfully connected to the database");
    const participants = await db.collection(PARTICIPANTS).find({code: temp.code}).toArray();
    if(!participants || participants.length <= 0) {
      res.redirect('/message-participant?failure=true&message=Unrecognized event code.'+
      '&recipient='+encodeURIComponent(req.body.recipient || '')+
      '&messagebody='+encodeURIComponent(req.body.messagebody || '')+
      '&code='+encodeURIComponent(req.body.code || ''));
      return;
    }
    const filteredParticipants = participants.filter(participant => participant.name.trim().toUpperCase() === temp.recipient.trim().toUpperCase());
    if (filteredParticipants.length <= 0) {
      res.redirect('/message-participant?failure=true&message=Recipient unrecognized.'+
        '&recipient='+encodeURIComponent(req.body.recipient || '')+
        '&messagebody='+encodeURIComponent(req.body.messagebody || '')+
        '&code='+encodeURIComponent(req.body.code || ''));
      return;
    }
    sendCustomEmail(config, temp.code, filteredParticipants[0], temp.messagebody);
    res.redirect('/manage?successfuloperation=true&code='+temp.code);
  });
});

// Resolves with the event's participants, or with null after sending a 404/500 response.
async function getParticipants(code, req, res) {
  if (!isValidEventCode(code)) {
    res.status(404).send({status: 404});
    return null;
  }
  let docs = null;
  await runWithDatabase(req, res, async (db) => {
    const events = await db.collection(EVENTS).find({code: code}).toArray();
    if(events.length <= 0) {
      res.status(404).send({status: 404});
      return;
    }
    docs = await db.collection(PARTICIPANTS).find({code: code}).toArray();
  });
  return docs;
}

router.get('/report-shipping', async function(req, res, next) {
  var result = {title: 'Secret Santa - Report shipping'};
  result.recipient = req.query.recipient || '';
  result.code = req.query.code || '';
  result.email = req.query.email || '';
  result.deliveryestimate = req.query.deliveryestimate || '';
  if(req.query.failure) {
    result.failure = true;
    result.message = req.query.message || 'Issue Unknown. Contact admin.';
  }

  const docs = await getParticipants(result.code, req, res);
  if (docs) {
    result.participants = docs;
    res.render('report-shipping', result);
  }
});

router.get('/registration', async function(req, res, next) {
  var result = {title: 'Secret Santa - Register'};
  result.name = req.query.name || '';
  result.email = req.query.email || '';
  result.address = req.query.address || '';
  result.code = req.query.code || '';
  result.interests = req.query.interests || '';
  if(req.query.failure) {
    result.failure = true;
    result.message = req.query.message || 'Issue Unknown. Contact admin.';
  }
  const code = String(req.query.code || '').toUpperCase();
  if (!isValidEventCode(code)) {
    res.render('registration', result);
    return;
  }
  await runWithDatabase(req, res, async (db) => {
    const event = await findEventByCode(db, code);
    if (isEventStarted(event)) {
      result.failure = true;
      result.message = EVENT_STARTED_MESSAGE;
      res.status(400);
    }
    res.render('registration', result);
  });
});

router.get('/update-registration', async function(req, res, next) {
  var code = String(req.query.code || '').toUpperCase();
  var participantId = req.query.participant_id;
  if (!isValidEventCode(code)) {
    res.status(400).send({ status: 400, message: 'Invalid event code.' });
    return;
  }
  await runWithDatabase(req, res, async (db) => {
    const events = await db.collection(EVENTS).find({code: code}).toArray();
    if(events.length <= 0) {
      res.status(404).send({ status: 404 });
      return;
    }
    else if (isEventStarted(events[0])) {
      res.status(400).send({ status: 400, message: EVENT_STARTED_MESSAGE });
      return;
    }
    const docs = await db.collection(PARTICIPANTS).find({code: code}).toArray();
    const participants = docs.filter(par => par._id == participantId);
    if (participants.length <= 0) {
      res.status(404).send({ status: 404 });
      return;
    }
    const participant = participants[0];
    res.render('update-registration', {
      title: events[0].name + ' - Update Registration',
      code: code,
      participant_id: participant._id,
      name: req.query.name || participant.name,
      email: req.query.email || '',
      spouse: req.query.spouse || participant.spouse,
      address: req.query.address || participant.address,
      interests: req.query.interests || participant.interests,
      failure: req.query.failure,
      message: req.query.message || 'Issue Unknown. Contact admin.'
    });
  });
});

router.post('/update-registration', async function(req, res) {
  // Ensure we have required params
  console.log(req.body);
  if(!req.body.email || !req.body.name || !req.body.address || !req.body.code || !req.body.participant_id) {
    console.log('Not added. Missing parameters.');
    res.redirect('/update-registration?failure=true&message=Missing required fields.'+
     '&name='+encodeURIComponent(req.body.name || '')+
     '&email='+encodeURIComponent(req.body.email || '')+
     '&address='+encodeURIComponent(req.body.address || '')+
     '&interests='+encodeURIComponent(req.body.interests || '')+
     '&spouse='+encodeURIComponent(req.body.spouse || '')+
     '&participant_id='+encodeURIComponent(req.body.participant_id || '')+
     '&code='+encodeURIComponent(req.body.code || ''));
    return;
  } else if(!validateEmail(req.body.email.trim())) {
    console.log('Not added. Invalid email address.');
    res.redirect('/update-registration?failure=true&message=Invalid email address.'+
     '&name='+encodeURIComponent(req.body.name || '')+
     '&email='+encodeURIComponent(req.body.email || '')+
     '&address='+encodeURIComponent(req.body.address || '')+
     '&interests='+encodeURIComponent(req.body.interests || '')+
     '&spouse='+encodeURIComponent(req.body.spouse || '')+
     '&participant_id='+encodeURIComponent(req.body.participant_id || '')+
     '&code='+encodeURIComponent(req.body.code || ''));
    return;
  } else if(!isValidEventCode(req.body.code)) {
    console.log('Not added. Invalid Code.');
    res.redirect('/update-registration?failure=true&message=Unrecognized event code.'+
     '&name='+encodeURIComponent(req.body.name || '')+
     '&email='+encodeURIComponent(req.body.email || '')+
     '&address='+encodeURIComponent(req.body.address || '')+
     '&interests='+encodeURIComponent(req.body.interests || '')+
     '&spouse='+encodeURIComponent(req.body.spouse || '')+
     '&participant_id='+encodeURIComponent(req.body.participant_id || '')+
     '&code='+encodeURIComponent(req.body.code || ''));
    return;
  }
  const participantObjectId = toObjectId(req.body.participant_id);
  if (!participantObjectId) {
    res.status(400).send({ status: 400, message: 'Invalid participant id.' });
    return;
  }

  var temp = {
    name: req.body.name.trim(),
    email: req.body.email.trim(),
    address: req.body.address.trim(),
    code: req.body.code.trim().toUpperCase(),
    interests: req.body.interests || undefined,
    spouse: req.body.spouse || undefined
  };

  await runWithDatabase(req, res, async (db) => {
    console.log("successfully connected to the database");
    var dbpar = db.collection(PARTICIPANTS);
    const event = await findEventByCode(db, temp.code);
    if(!event) {
      res.redirect('/update-registration?failure=true&message=Unrecognized event code.'+
       '&name='+encodeURIComponent(temp.name || '')+
       '&email='+encodeURIComponent(temp.email || '')+
       '&address='+encodeURIComponent(temp.address || '')+
       '&code='+encodeURIComponent(temp.code || '')+
       '&spouse='+encodeURIComponent(req.body.spouse || '')+
       '&participant_id='+encodeURIComponent(req.body.participant_id || '')+
       '&interests='+encodeURIComponent(temp.interests || ''));
      return;
    }
    if (isEventStarted(event)) {
      res.status(400).send({ status: 400, message: EVENT_STARTED_MESSAGE });
      return;
    }
    const results = await dbpar.find({_id: participantObjectId, code: temp.code}).toArray();
    if(results.length <= 0 || results[0].email.toUpperCase() !== temp.email.toUpperCase()) {
      console.log('Participant not recognized.');
      res.redirect('/update-registration?failure=true&message=Unrecognized participant email address.'+
      '&name='+encodeURIComponent(req.body.name || '')+
      '&email='+encodeURIComponent(req.body.email || '')+
      '&address='+encodeURIComponent(req.body.address || '')+
      '&interests='+encodeURIComponent(req.body.interests || '')+
      '&spouse='+encodeURIComponent(req.body.spouse || '')+
      '&participant_id='+encodeURIComponent(req.body.participant_id || '')+
      '&code='+encodeURIComponent(req.body.code || ''));
      return;
    }
    await dbpar.updateOne({ _id: results[0]._id, code: temp.code }, {$set: temp});
    console.log('Successfully added: ' + temp.name);
    res.redirect('/manage?isupdated=true&code='+temp.code);
  });
});

router.get('/manage', async function(req, res, next) {
  if(!req.query.code || !isValidEventCode(req.query.code)) {
    res.render('choose', {title: 'Choose Event'});
    return;
  }
  var code = req.query.code.toUpperCase();
  await runWithDatabase(req, res, async (db) => {
    if(!await renderManage(res, db, code, { notice: noticeFromQuery(req.query) })) {
      res.render('choose', {title: 'Choose Event', failure: true});
    }
  });
});

// Renders the manage page for an event and returns true, or returns false
// without responding when the event does not exist. `extras` adds view locals
// (notice, failure, editForm) and `status` overrides the response code, e.g.
// when re-rendering after a failed edit.
async function renderManage(res, db, code, extras = {}, status = 200) {
  const events = await db.collection(EVENTS).find({code: code}).toArray();
  if(events.length <= 0) {
    return false;
  }
  const docs = await db.collection(PARTICIPANTS).find({code: code}).toArray();
  res.status(status).render('manage', Object.assign({
    title: events[0].name + ' - Secret Santa Event',
    participants: docs,
    progress: summarizeProgress(docs),
    code: code,
    description: events[0].description,
    name: events[0].name,
    isStarted: !!events[0].santaAssignments
  }, extras));
  return true;
}

// Re-renders the manage page with an error, or a 404 if the event vanished.
async function renderManageFailure(res, db, code, extras, status) {
  if(!await renderManage(res, db, code, extras, status)) {
    res.status(404).render('choose', {title: 'Choose Event', failure: true});
  }
}

router.post('/edit-event', async function(req, res) {
  if(!req.query.code || !isValidEventCode(req.query.code)) {
    res.status(400).render('choose', {title: 'Choose Event', failure: true});
    return;
  }
  var code = req.query.code.toUpperCase();
  const body = req.body || {};
  const validation = validateEventDetails(body);
  // Prefill values for re-rendering the form; never includes the password.
  const editForm = {
    name: typeof body.name === 'string' ? body.name : '',
    description: typeof body.description === 'string' ? body.description : ''
  };
  await runWithDatabase(req, res, async (db) => {
    if(!validation.valid) {
      await renderManageFailure(res, db, code, { failure: validation.message, editForm: editForm }, 400);
      return;
    }
    if(!body.passwd) {
      await renderManageFailure(res, db, code, { failure: EDIT_PASSWORD_FAILURE, editForm: editForm }, 401);
      return;
    }
    const outcome = await updateEventDetails(db, code, body.passwd, validation.details);
    if(outcome === 'not-found') {
      res.status(404).render('choose', {title: 'Choose Event', failure: true});
    } else if(outcome === 'unauthorized') {
      await renderManageFailure(res, db, code, { failure: EDIT_PASSWORD_FAILURE, editForm: editForm }, 401);
    } else {
      console.log('Successfully edited event: ' + code);
      res.redirect('/manage?code=' + code + '&isedited=true');
    }
  });
});

router.get('/event-participants-list/:code', async function(req, res) {
  if(!req.params.code || !isValidEventCode(req.params.code)) {
    res.status(404).send({status: 404});
    return;
  }
  var code = req.params.code.toUpperCase();
  const docs = await getParticipants(code, req, res);
  if (docs) {
    res.send({ status: 200, items: docs });
  }
});

router.post('/register', async function(req, res) {
  // Ensure we have required params
  if(!req.body.email || !req.body.name || !req.body.address || !req.body.code) {
    console.log('Not added. Missing parameters.');
    res.redirect('/registration?failure=true&message=Missing required fields.'+
     '&name='+encodeURIComponent(req.body.name || '')+
     '&email='+encodeURIComponent(req.body.email || '')+
     '&address='+encodeURIComponent(req.body.address || '')+
     '&interests='+encodeURIComponent(req.body.interests || ''));
    return;
  } else if(!validateEmail(req.body.email.trim())) {
    console.log('Not added. Invalid email address.');
    res.redirect('/registration?failure=true&message=Invalid email address.'+
     '&name='+encodeURIComponent(req.body.name || '')+
     '&email='+encodeURIComponent(req.body.email || '')+
     '&address='+encodeURIComponent(req.body.address || '')+
     '&code='+encodeURIComponent(req.body.code || '')+
     '&interests='+encodeURIComponent(req.body.interests || ''));
    return;
  } else if(!isValidEventCode(req.body.code)) {
    console.log('Not added. Invalid Code.');
    res.redirect('/registration?failure=true&message=Unrecognized event code.'+
     '&name='+encodeURIComponent(req.body.name || '')+
     '&email='+encodeURIComponent(req.body.email || '')+
     '&address='+encodeURIComponent(req.body.address || '')+
     '&code='+encodeURIComponent(req.body.code || '')+
     '&interests='+encodeURIComponent(req.body.interests || ''));
    return;
  }

  var temp = {
    name: req.body.name.trim(),
    email: req.body.email.trim(),
    address: req.body.address.trim(),
    code: req.body.code.trim().toUpperCase(),
    spouse: req.body.spouse
  };
  if(req.body.interests) {
    temp.interests = req.body.interests;
  }

  await runWithDatabase(req, res, async (db) => {
    console.log("successfully connected to the database");
    var dbpar = db.collection(PARTICIPANTS);
    const event = await findEventByCode(db, temp.code);
    if(!event) {
      res.redirect('/registration?failure=true&message=Unrecognized event code.'+
       '&name='+encodeURIComponent(temp.name || '')+
       '&email='+encodeURIComponent(temp.email || '')+
       '&address='+encodeURIComponent(temp.address || '')+
       '&code='+encodeURIComponent(temp.code || '')+
       '&interests='+encodeURIComponent(temp.interests || ''));
      return;
    }
    if (isEventStarted(event)) {
      console.log('Not added. Event already started.');
      res.redirect('/registration?failure=true&message=' + EVENT_STARTED_MESSAGE +
       '&name='+encodeURIComponent(temp.name || '')+
       '&email='+encodeURIComponent(temp.email || '')+
       '&address='+encodeURIComponent(temp.address || '')+
       '&code='+encodeURIComponent(temp.code || '')+
       '&interests='+encodeURIComponent(temp.interests || ''));
      return;
    }
    const results = await dbpar.find({code: temp.code}).toArray();
    const person = results.find(p => p.email.toUpperCase() == temp.email.toUpperCase());
    if(person) {
      console.log('Not added. Already in db.');
      res.redirect('/registration?failure=true&message=Already registered.'+
       '&name='+encodeURIComponent(temp.name || '')+
       '&email='+encodeURIComponent(temp.email || '')+
       '&address='+encodeURIComponent(temp.address || '')+
       '&code='+encodeURIComponent(temp.code || '')+
       '&interests='+encodeURIComponent(temp.interests || ''));
      return;
    }
    await dbpar.insertOne(temp);
    console.log('Successfully added: ' + temp.name);
    res.redirect('/manage?isaddition=true&code='+temp.code);
  });
});

router.post('/report-shipping', async function(req, res) {
  console.log(req.body);
  // Ensure we have required params
  if(!req.body.email || !req.body.recipient || !req.body.code) {
    console.log('Not added. Missing parameters.');
    res.redirect('/report-shipping?failure=true&message=Missing required fields.'+
     '&recipient='+encodeURIComponent(req.body.recipient || '')+
     '&email='+encodeURIComponent(req.body.email || '')+
     '&code='+encodeURIComponent(req.body.code || '')+
     '&deliveryestimate='+encodeURIComponent(req.body.deliveryestimate || ''));
    return;
  } else if(!validateEmail(req.body.email.trim())) {
    console.log('Not added. Invalid email address.');
    res.redirect('/report-shipping?failure=true&message=Invalid email address.'+
     '&recipient='+encodeURIComponent(req.body.recipient || '')+
     '&email='+encodeURIComponent(req.body.email || '')+
     '&code='+encodeURIComponent(req.body.code || '')+
     '&deliveryestimate='+encodeURIComponent(req.body.deliveryestimate || ''));
    return;
  } else if(!isValidEventCode(req.body.code)) {
    console.log('Not added. Invalid Code.');
    res.redirect('/report-shipping?failure=true&message=Unrecognized event code.'+
     '&recipient='+encodeURIComponent(req.body.recipient || '')+
     '&email='+encodeURIComponent(req.body.email || '')+
     '&code='+encodeURIComponent(req.body.code || '')+
     '&deliveryestimate='+encodeURIComponent(req.body.deliveryestimate || ''));
    return;
  }

  var temp = {
    recipient: req.body.recipient,
    email: req.body.email.trim(),
    code: req.body.code.toUpperCase()
  };
  if(req.body.deliveryestimate) {
    temp.estimatedDeliveryDate = req.body.deliveryestimate;
  }

  await runWithDatabase(req, res, async (db) => {
    console.log("successfully connected to the database");
    var dbpar = db.collection(PARTICIPANTS);
    var dbeve = db.collection(EVENTS);
    const events = await dbeve.find({code: temp.code}).toArray();
    if(!events || events.length <= 0) {
      res.redirect('/report-shipping?failure=true&message=Unrecognized event code.'+
       '&recipient='+encodeURIComponent(temp.recipient || '')+
       '&email='+encodeURIComponent(temp.email || '')+
       '&deliveryestimate='+encodeURIComponent(temp.estimatedDeliveryDate || '')+
       '&code='+encodeURIComponent(temp.code || ''));
      return;
    }
    const event = events[0];
    if (!event.santaAssignments) {
      res.redirect('/report-shipping?failure=true&message=This event has not started yet.'+
       '&recipient='+encodeURIComponent(temp.recipient || '')+
       '&email='+encodeURIComponent(temp.email || '')+
       '&deliveryestimate='+encodeURIComponent(temp.estimatedDeliveryDate || '')+
       '&code='+encodeURIComponent(temp.code || ''));
      return;
    }
    const filteredParticipants = event.santaAssignments.filter(participant => participant.email.trim().toUpperCase() === temp.email.trim().toUpperCase());
    if (filteredParticipants.length <= 0) {
      res.redirect('/report-shipping?failure=true&message=Email unrecognized.'+
       '&recipient='+encodeURIComponent(temp.recipient || '')+
       '&email='+encodeURIComponent(temp.email || '')+
       '&deliveryestimate='+encodeURIComponent(temp.estimatedDeliveryDate || '')+
       '&code='+encodeURIComponent(temp.code || ''));
      return;
    }
    const sendingParticipant = filteredParticipants[0];
    let recipientIndex = event.santaAssignments.indexOf(sendingParticipant) + 1;
    recipientIndex = recipientIndex >= event.santaAssignments.length ? 0 : recipientIndex;
    const receivingParticipant = event.santaAssignments[recipientIndex];
    if (receivingParticipant.name.trim().toUpperCase() !== temp.recipient.trim().toUpperCase()) {
      res.redirect('/report-shipping?failure=true&message=You are not '+temp.recipient.trim()+'\'s santa.'+
       '&recipient='+encodeURIComponent(temp.recipient || '')+
       '&email='+encodeURIComponent(temp.email || '')+
       '&deliveryestimate='+encodeURIComponent(temp.estimatedDeliveryDate || '')+
       '&code='+encodeURIComponent(temp.code || ''));
      return;
    }

    const updateBody = {
      giftShipped: true,
      estimatedDeliveryDate: temp.estimatedDeliveryDate
    };
    console.log(updateBody)
    await dbpar.updateOne({_id: receivingParticipant._id, code: temp.code}, { $set: updateBody });
    console.log('Successfully shipped: ' + temp.recipient);

    const additionalInfo = temp.estimatedDeliveryDate ? `\nThe estimated delivery info is: ${temp.estimatedDeliveryDate}.` : '';
    const message = `Your secret santa package has been shipped! Keep an eye out for it. ${additionalInfo}`;
    try {
      const footer = emailNotes.buildReceivedNote(siteUrl.resolveSiteBaseUrl({ config }), temp.code);
      sendCustomEmail(config, temp.code, receivingParticipant, message, undefined, footer);
    } catch (noteErr) {
      console.log('email not sent: ' + noteErr.message);
    }
    res.redirect('/manage?isshipped=true&code='+temp.code);
  });
});

router.get('/report-received', function(req, res, next) {
  var result = {title: 'Secret Santa - Report gift received'};
  result.code = req.query.code || '';
  result.email = req.query.email || '';
  if(req.query.failure) {
    result.failure = true;
    result.message = req.query.message || 'Issue Unknown. Contact admin.';
  }
  res.render('report-received', result);
});

router.post('/report-received', async function(req, res) {
  console.log(req.body);
  // Ensure we have required params
  if(!req.body.email || !req.body.code) {
    console.log('Not added. Missing parameters.');
    res.redirect('/report-received?failure=true&message=Missing required fields.'+
     '&email='+encodeURIComponent(req.body.email || '')+
     '&code='+encodeURIComponent(req.body.code || ''));
    return;
  } else if(!validateEmail(req.body.email.trim())) {
    console.log('Not added. Invalid email address.');
    res.redirect('/report-received?failure=true&message=Invalid email address.'+
     '&email='+encodeURIComponent(req.body.email || '')+
     '&code='+encodeURIComponent(req.body.code || ''));
    return;
  } else if(!isValidEventCode(req.body.code)) {
    console.log('Not added. Invalid Code.');
    res.redirect('/report-received?failure=true&message=Unrecognized event code.'+
     '&email='+encodeURIComponent(req.body.email || '')+
     '&code='+encodeURIComponent(req.body.code || ''));
    return;
  }

  var temp = {
    email: req.body.email.trim(),
    code: req.body.code.toUpperCase()
  };

  await runWithDatabase(req, res, async (db) => {
    console.log("successfully connected to the database");
    var dbpar = db.collection(PARTICIPANTS);
    var dbeve = db.collection(EVENTS);
    const count = await dbeve.countDocuments({code: temp.code});
    if(count <= 0) {
      res.redirect('/report-received?failure=true&message=Unrecognized event code.'+
       '&email='+encodeURIComponent(temp.email || '')+
       '&code='+encodeURIComponent(temp.code || ''));
      return;
    }
    const results = await dbpar.find({code: temp.code}).toArray();
    var person = results.find(p => p.email.toUpperCase() == temp.email.toUpperCase());
    if (!person) {
      console.log('Not added. Unrecognized.');
      res.redirect('/report-received?failure=true&message=Email unrecognized.&code='+temp.code+'&email='+temp.email);
      return;
    } else if (!person.giftShipped) {
      console.log('Not added. Not yet shipped.');
      res.redirect('/report-received?failure=true&message=Your gift has not yet shipped.&code='+temp.code+'&email='+temp.email);
      return;
    }
    await dbpar.updateOne({ _id: person._id, giftShipped: true, code: temp.code }, { $set: { giftReceived: true } });
    console.log('Successfully received gift: ' + temp.email);
    res.redirect('/manage?isreceived=true&code='+temp.code);
  });
});

router.post('/start', async function(req, res) {
  if(!req.query.code || !isValidEventCode(req.query.code) || !req.body.passwd) {
    res.status(401).send({ status: 401, body: {} });
    return;
  }
  var code = req.query.code.toUpperCase();
  var passwd = String(req.body.passwd);
  await runWithDatabase(req, res, async (db) => {
    const event = await findEventWithPassword(db, code, passwd);
    if(!event) {
      res.status(401).send({ status: 401, body: {} });
      return;
    }
    // The checkbox in manage.pug posts `hardreset=on` in the body; `?hardreset=true` is kept for direct links.
    const hardReset = req.body.hardreset === 'on' || req.body.hardreset === 'true' || req.query.hardreset === 'true';
    await initiateEvent(db, event, config, code, hardReset);
    res.redirect('/manage?code=' + code);
  });
});

async function initiateEvent(db, event, config, code, hardReset = false) {
  if (!!event.santaAssignments && !hardReset) {
    sendEmails(config, event.santaAssignments);
    return;
  }
  const docs = await db.collection(PARTICIPANTS).find({code: code}).toArray();
  var participants = customize(shuffle(docs));
  let attempts = 0;
  const attemptLimit = 400;
  while (!hasValidPairings(participants) && attempts < attemptLimit) {
    participants = customize(shuffle(participants));
    attempts += 1;
  }
  if (attempts >= attemptLimit) {
    console.log(`Failed to achieve a valid match set after ${attemptLimit} attempts.`);
    return;
  }
  console.log('Found a valid result after ' + attempts + ' retries.');
  console.log(participants.map(part => part.name));

  sendEmails(config, participants);

  await db.collection(EVENTS).updateOne({ code: event.code }, {
    $set: {
      santaAssignments: participants
    }
  });
  console.log('Successfully updated: ' + event.name);
}

// In case we need weird special handling again. Used to be for spouses
function customize(participants) {
  return participants;
}

function hasValidPairings(participants) {
  for (let i = 0; i < participants.length; i++) {
    const participant = participants[i];

    let nextIndex = i + 1;
    nextIndex = nextIndex >= participants.length ? 0 : nextIndex;

    const nextParticipant = participants[nextIndex];
    if (nextParticipant.spouse == participant._id || nextParticipant._id == participant.spouse) {
      return false;
    }
  }
  return true;
}

function sendCustomEmail(config, eventCode, recipient, message, recipientName = undefined, additionalNote = undefined) {
  let note = additionalNote;
  if (!note) {
    try {
      note = emailNotes.buildReplyNote(siteUrl.resolveSiteBaseUrl({ config }), eventCode);
    } catch (noteErr) {
      console.log('email not sent: ' + noteErr.message);
      return;
    }
  }
  const messageFooter = `\n\n\nNOTE: ${note}`;
  console.log(message + messageFooter);
  mailer.sendMails(config, [{
    text: message + messageFooter,
    to: recipient,
    subject: '[DoNotReply] Secret Santa - Anonymous message' + (!!recipientName ? ` from your assigned recipient, ${recipientName}` : '')
  }]).catch((err) => console.log('email failed: ' + (err && err.message ? err.message : err)));
}

function sendEmails(config, participants) {
  const messages = participants.map((santa, i) => {
    const recipient = i + 1 >= participants.length ? participants[0] : participants[i + 1];
    return {
      text: 'You will be getting a gift for: ' + recipient.name + '. Merry Christmas!' +
        '\n\nTheir mailing address information is: \n' + recipient.address +
        (recipient.interests ? "\n\n Their interests include: \n"+recipient.interests : '')+
        "\n\n Thank you,\n - Fluffy-Server",
      to: santa,
      subject: '[DoNotReply] Secret Santa'
    };
  });
  mailer.sendMails(config, messages)
    .catch((err) => console.log('email failed: ' + (err && err.message ? err.message : err)));
}

function shuffle(o){
  for(var j, x, i = o.length; i; j = Math.floor(Math.random() * i), x = o[--i], o[i] = o[j], o[j] = x);
  return o;
}

function validateEmail(email) {
  var re = /^(([^<>()[\]\\.,;:\s@"]+(\.[^<>()[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/;
  return re.test(email);
}

module.exports = router;
