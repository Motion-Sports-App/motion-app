import nodemailer from 'nodemailer';
import type { buildBookingEmail } from '@/lib/bookingEmail';

export type Email = { to: string; content: ReturnType<typeof buildBookingEmail> };

function getLogin() {
  const user = process.env.GMAIL_USER?.trim();
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, '');
  if (user && pass) return { user, pass };
  console.error('Booking email not sent: GMAIL_USER or GMAIL_APP_PASSWORD is not set.');
  return null;
}

export const canSendEmail = () => getLogin() !== null;

/** Sends through the Motion Gmail account. Returns whether each email was accepted. */
export async function sendEmails(emails: Email[]): Promise<boolean[]> {
  const login = getLogin();
  if (!login) return emails.map(() => false);
  const transport = nodemailer.createTransport({
    pool: true,
    maxConnections: 3,
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: login,
    connectionTimeout: 10_000,
    socketTimeout: 15_000,
  });
  const results = await Promise.all(
    emails.map(async ({ to, content }) => {
      try {
        await transport.sendMail({ from: { name: 'Motion', address: login.user }, to, ...content });
        return true;
      } catch (err) {
        console.error('Booking email failed:', err);
        return false;
      }
    })
  );
  transport.close();
  return results;
}
