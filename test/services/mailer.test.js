const { sendMails, buildMessage } = require('../../services/mailer');

const config = { email: 'sender@example.com', epass: 'secret' };
const pat = { name: 'Pat Doe', email: 'pat@example.com' };
const sam = { name: 'Sam Roe', email: 'sam@example.com' };

function fakeEmailjs(sendAsync) {
  const close = jest.fn();
  const constructed = [];
  class SMTPClient {
    constructor(options) {
      constructed.push(options);
      this.sendAsync = sendAsync;
      this.close = close;
    }
  }
  return { loadEmailjs: async () => ({ SMTPClient }), close, constructed };
}

describe('mailer', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('buildMessage', () => {
    it('formats from and to headers', () => {
      const message = buildMessage(config, { text: 'hi', subject: 'Subj', to: pat });
      expect(message).toEqual({
        text: 'hi',
        from: 'Fluffy-Server <sender@example.com>',
        to: 'Pat Doe <pat@example.com>',
        subject: 'Subj'
      });
    });
  });

  describe('sendMails', () => {
    it('sends every message over one SSL client and closes it', async () => {
      const sendAsync = jest.fn().mockResolvedValue({});
      const fake = fakeEmailjs(sendAsync);

      const result = await sendMails(config, [
        { text: 'a', subject: 'S', to: pat },
        { text: 'b', subject: 'S', to: sam }
      ], { loadEmailjs: fake.loadEmailjs });

      expect(result).toEqual({ sent: 2, failed: 0 });
      expect(fake.constructed).toEqual([{
        user: 'sender@example.com',
        password: 'secret',
        host: 'smtp.gmail.com',
        ssl: true
      }]);
      expect(sendAsync).toHaveBeenCalledTimes(2);
      expect(sendAsync.mock.calls[1][0].to).toBe('Sam Roe <sam@example.com>');
      expect(fake.close).toHaveBeenCalledTimes(1);
    });

    it('uses the configured SMTP host when one is set', async () => {
      const fake = fakeEmailjs(jest.fn().mockResolvedValue({}));

      await sendMails({ ...config, smtpHost: 'smtp.example.org' }, [
        { text: 'a', subject: 'S', to: pat }
      ], { loadEmailjs: fake.loadEmailjs });

      expect(fake.constructed[0].host).toBe('smtp.example.org');
    });

    it('keeps sending and counts failures when one message fails', async () => {
      const sendAsync = jest.fn()
        .mockRejectedValueOnce(new Error('mailbox full'))
        .mockResolvedValueOnce({});
      const fake = fakeEmailjs(sendAsync);

      const result = await sendMails(config, [
        { text: 'a', subject: 'S', to: pat },
        { text: 'b', subject: 'S', to: sam }
      ], { loadEmailjs: fake.loadEmailjs });

      expect(result).toEqual({ sent: 1, failed: 1 });
      expect(fake.close).toHaveBeenCalledTimes(1);
    });

    it('does not log the SMTP password', async () => {
      const fake = fakeEmailjs(jest.fn().mockRejectedValue(new Error('auth failed')));
      await sendMails(config, [{ text: 'a', subject: 'S', to: pat }], { loadEmailjs: fake.loadEmailjs });
      const logged = console.log.mock.calls.map((args) => args.join(' ')).join('\n');
      expect(logged).not.toContain('secret');
    });
  });
});
