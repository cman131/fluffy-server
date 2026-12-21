process.env.SMTP_USER = 'sender@example.com';
process.env.SMTP_PASS = 'x';
process.env.MONGODB_URI = 'mongodb://mock';

jest.mock('../services/mailer', () => ({
  sendMails: jest.fn().mockResolvedValue({ sent: 0, failed: 0 })
}));

const request = require('supertest');
const { MongoClient } = require('mongodb');
const mailer = require('../services/mailer');
const app = require('../app');

function mockDatabase({ event, participants }) {
  const update = jest.fn().mockResolvedValue({ modifiedCount: 1 });
  const collections = { events: [event], participants: participants };
  const db = {
    collection: (name) => ({
      find: () => ({ toArray: () => Promise.resolve(collections[name]) }),
      updateOne: update
    })
  };
  const client = { db: () => db, close: jest.fn().mockResolvedValue(undefined) };
  jest.spyOn(MongoClient, 'connect').mockResolvedValue(client);
  return { client, update };
}

describe('POST /start', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    mailer.sendMails.mockClear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('rejects the request when no password is supplied', async () => {
    const res = await request(app).post('/start?code=ABC').type('form').send({});
    expect(res.body.status).toBe(401);
    expect(mailer.sendMails).not.toHaveBeenCalled();
  });

  it('assigns participants, emails each one, and saves the assignments', async () => {
    const { update } = mockDatabase({
      event: { code: 'ABC', name: 'Party', passwd: 'pw' },
      participants: [
        { _id: 'a', name: 'Ann', email: 'ann@example.com', address: '1 Main St' },
        { _id: 'b', name: 'Bob', email: 'bob@example.com', address: '2 Main St', interests: 'chess' },
        { _id: 'c', name: 'Cat', email: 'cat@example.com', address: '3 Main St' }
      ]
    });

    const res = await request(app).post('/start?code=abc').type('form').send({ passwd: 'pw' });

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/manage?code=ABC');
    expect(mailer.sendMails).toHaveBeenCalledTimes(1);
    const [config, messages] = mailer.sendMails.mock.calls[0];
    expect(config.smtpUser).toBe('sender@example.com');
    expect(messages).toHaveLength(3);
    expect(messages.map((m) => m.to.email).sort()).toEqual(['ann@example.com', 'bob@example.com', 'cat@example.com']);
    messages.forEach((m) => {
      expect(m.subject).toBe('[DoNotReply] Secret Santa');
      expect(m.text).toContain('You will be getting a gift for:');
    });
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('resends the saved assignments without reshuffling when the event already started', async () => {
    const assignments = [
      { name: 'Ann', email: 'ann@example.com', address: '1 Main St' },
      { name: 'Bob', email: 'bob@example.com', address: '2 Main St' }
    ];
    const { update } = mockDatabase({
      event: { code: 'ABC', name: 'Party', passwd: 'pw', santaAssignments: assignments },
      participants: []
    });

    await request(app).post('/start?code=ABC').type('form').send({ passwd: 'pw' });

    const messages = mailer.sendMails.mock.calls[0][1];
    expect(messages[0].to.email).toBe('ann@example.com');
    expect(messages[0].text).toContain('Bob');
    expect(messages[1].text).toContain('Ann');
    expect(update).not.toHaveBeenCalled();
  });

  it('reshuffles and includes late joiners when the reset checkbox is submitted', async () => {
    const assignments = [
      { name: 'Ann', email: 'ann@example.com', address: '1 Main St' },
      { name: 'Bob', email: 'bob@example.com', address: '2 Main St' }
    ];
    const { update } = mockDatabase({
      event: { code: 'ABC', name: 'Party', passwd: 'pw', santaAssignments: assignments },
      participants: [
        { _id: 'a', name: 'Ann', email: 'ann@example.com', address: '1 Main St' },
        { _id: 'b', name: 'Bob', email: 'bob@example.com', address: '2 Main St' },
        { _id: 'c', name: 'Cat', email: 'cat@example.com', address: '3 Main St' }
      ]
    });

    // A browser posts an unchecked-value-less checkbox as "on" in the form body.
    await request(app).post('/start?code=ABC').type('form').send({ passwd: 'pw', hardreset: 'on' });

    const messages = mailer.sendMails.mock.calls[0][1];
    expect(messages.map((m) => m.to.email).sort()).toEqual(['ann@example.com', 'bob@example.com', 'cat@example.com']);
    expect(update).toHaveBeenCalledTimes(1);
  });
});
