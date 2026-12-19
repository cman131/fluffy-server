jest.mock('nodemailer');

const nodemailer = require('nodemailer');
const { sendMails, buildMessage, createTransporter } = require('../../services/mailer');

const config = {
  smtpHost: 'smtp.example.org',
  smtpPort: 587,
  smtpSecure: false,
  smtpUser: 'sender@example.com',
  smtpPass: 'secret',
  smtpRejectUnauthorized: true
};
const pat = { name: 'Pat Doe', email: 'pat@example.com' };
const sam = { name: 'Sam Roe', email: 'sam@example.com' };

let transporter;

function loggedOutput() {
  return console.log.mock.calls.map((args) => args.join(' ')).join('\n');
}

describe('mailer', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    transporter = { sendMail: jest.fn().mockResolvedValue({}), close: jest.fn() };
    nodemailer.createTransport.mockReset();
    nodemailer.createTransport.mockReturnValue(transporter);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('createTransporter', () => {
    it('builds the transport from the SMTP config', () => {
      createTransporter({ ...config, smtpPort: 465, smtpSecure: true });

      expect(nodemailer.createTransport).toHaveBeenCalledWith({
        host: 'smtp.example.org',
        port: 465,
        secure: true,
        auth: { user: 'sender@example.com', pass: 'secret' }
      });
    });

    it('relaxes TLS verification only when smtpRejectUnauthorized is false', () => {
      createTransporter({ ...config, smtpRejectUnauthorized: false });

      expect(nodemailer.createTransport.mock.calls[0][0].tls).toEqual({ rejectUnauthorized: false });
    });

    it('leaves TLS options alone when verification is on or unset', () => {
      createTransporter(config);
      createTransporter({ ...config, smtpRejectUnauthorized: undefined });

      expect(nodemailer.createTransport.mock.calls[0][0]).not.toHaveProperty('tls');
      expect(nodemailer.createTransport.mock.calls[1][0]).not.toHaveProperty('tls');
    });

    it('returns null without creating a transport when host or port is missing', () => {
      expect(createTransporter({ ...config, smtpHost: undefined })).toBeNull();
      expect(createTransporter({ ...config, smtpPort: undefined })).toBeNull();
      expect(nodemailer.createTransport).not.toHaveBeenCalled();
    });
  });

  describe('buildMessage', () => {
    it('wraps a bare smtpFrom address with the sender name', () => {
      const message = buildMessage(
        { ...config, smtpFrom: 'noreply@example.com' },
        { text: 'hi', subject: 'Subj', to: pat }
      );

      expect(message).toEqual({
        text: 'hi',
        from: 'Fluffy-Server <noreply@example.com>',
        to: 'Pat Doe <pat@example.com>',
        subject: 'Subj'
      });
    });

    it('falls back to smtpUser when smtpFrom is not set', () => {
      const message = buildMessage(config, { text: 'hi', subject: 'Subj', to: pat });

      expect(message.from).toBe('Fluffy-Server <sender@example.com>');
    });

    it('uses smtpFrom as is when it already contains a display name', () => {
      const message = buildMessage(
        { ...config, smtpFrom: 'Santa Bot <santa@example.com>' },
        { text: 'hi', subject: 'Subj', to: pat }
      );

      expect(message.from).toBe('Santa Bot <santa@example.com>');
    });
  });

  describe('sendMails', () => {
    it('sends every message over one transporter and closes it', async () => {
      const result = await sendMails(config, [
        { text: 'a', subject: 'S', to: pat },
        { text: 'b', subject: 'S', to: sam }
      ]);

      expect(result).toEqual({ sent: 2, failed: 0 });
      expect(nodemailer.createTransport).toHaveBeenCalledTimes(1);
      expect(transporter.sendMail).toHaveBeenCalledTimes(2);
      expect(transporter.sendMail.mock.calls[1][0].to).toBe('Sam Roe <sam@example.com>');
      expect(transporter.close).toHaveBeenCalledTimes(1);
    });

    it('keeps sending and counts failures when one message fails', async () => {
      transporter.sendMail
        .mockRejectedValueOnce(new Error('mailbox full'))
        .mockResolvedValueOnce({});

      const result = await sendMails(config, [
        { text: 'a', subject: 'S', to: pat },
        { text: 'b', subject: 'S', to: sam }
      ]);

      expect(result).toEqual({ sent: 1, failed: 1 });
      expect(transporter.close).toHaveBeenCalledTimes(1);
      expect(loggedOutput()).toContain('pat@example.com');
      expect(loggedOutput()).toContain('mailbox full');
    });

    it('logs recipient and subject instead of sending when SMTP is not configured', async () => {
      const result = await sendMails({ ...config, smtpHost: undefined }, [
        { text: 'secret body text', subject: 'Hello', to: pat },
        { text: 'other body', subject: 'Hello', to: sam }
      ]);

      expect(result).toEqual({ sent: 2, failed: 0 });
      expect(nodemailer.createTransport).not.toHaveBeenCalled();
      const logged = loggedOutput();
      expect(logged).toContain('pat@example.com');
      expect(logged).toContain('Hello');
      expect(logged).not.toContain('secret body text');
    });

    it('does not log the SMTP password', async () => {
      transporter.sendMail.mockRejectedValue(new Error('auth failed'));

      await sendMails(config, [{ text: 'a', subject: 'S', to: pat }]);

      expect(loggedOutput()).not.toContain('secret');
    });
  });
});
