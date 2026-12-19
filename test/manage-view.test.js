jest.mock('../config', () => ({ email: 'test@example.com', epass: 'x', url: 'mongodb://mock' }), { virtual: true });

const request = require('supertest');
const { MongoClient } = require('mongodb');
const app = require('../app');

function mockDatabase({ event, participants }) {
  const collections = {
    events: [event],
    participants: participants
  };
  const db = {
    collection: (name) => ({
      find: () => ({ toArray: () => Promise.resolve(collections[name]) })
    })
  };
  const client = { db: () => db, close: jest.fn().mockResolvedValue(undefined) };
  jest.spyOn(MongoClient, 'connect').mockResolvedValue(client);
}

describe('GET /manage view', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders the choose page when no code is given', async () => {
    const res = await request(app).get('/manage');
    expect(res.status).toBe(200);
    expect(res.text).toContain('Choose Event');
  });

  it('renders interpolated links and the register button when the event has not started', async () => {
    mockDatabase({
      event: { code: 'ABC', name: 'Office Party', description: 'Fun' },
      participants: [{ _id: 'p1', name: 'Pat Doe' }]
    });
    const res = await request(app).get('/manage').query({ code: 'abc' });
    expect(res.status).toBe(200);
    expect(res.text).toContain('Office Party');
    expect(res.text).toContain('<form action="/registration" method="get">');
    expect(res.text).toContain('<input type="hidden" name="code" value="ABC">');
    expect(res.text).not.toContain('onclick');
    expect(res.text).toContain('href="/update-registration?code=ABC&amp;participant_id=p1"');
    expect(res.text).toContain('value="Launch"');
    expect(res.text).not.toContain('#{');
  });

  it('renders action links and delivery popup ids when the event has started', async () => {
    mockDatabase({
      event: { code: 'ABC', name: 'Office Party', santaAssignments: [{}] },
      participants: [
        { _id: 'p1', name: 'Pat Doe', giftShipped: true, estimatedDeliveryDate: 'Dec 20' },
        { _id: 'p2', name: 'Sam Roe' }
      ]
    });
    const res = await request(app).get('/manage').query({ code: 'abc' });
    expect(res.status).toBe(200);
    expect(res.text).toContain('href="/message-santa?code=ABC"');
    expect(res.text).toContain('href="/message-participant?code=ABC&amp;recipient=Pat%20Doe"');
    expect(res.text).toContain('id="delivery-popup-0"');
    expect(res.text).toContain('#delivery-popup-0');
    expect(res.text).toContain('href="/report-received?code=ABC"');
    expect(res.text).toContain('href="/report-shipping?code=ABC&amp;recipient=Sam%20Roe"');
    expect(res.text).toContain('title="Shipped"');
    expect(res.text).toContain('value="Resend emails"');
    expect(res.text).not.toContain('#{');
  });
});
