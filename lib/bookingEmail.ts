import { money, SITE_URL } from '@/lib/constants';
import { describeAmount, getCourts } from '@/lib/courtBookings';
import {
  translate,
  translateBooking,
  translateList,
  translateText,
  type Language,
  type Phrase,
} from '@/lib/i18n';
import { formatDate } from '@/lib/i18n/dates';

export type EmailedBooking = {
  booking_code: string;
  venue_name: string | null;
  sport: string | null;
  booking_date: string | null;
  booking_time: string | null;
  time_slot: string | null;
  total_amount: number | string | null;
  price: number | string | null;
  customer_name: string | null;
  court_count: number | null;
};

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const EMAILS = {
  confirmed: {
    subject: 'Booking confirmed: {venue}, {date}',
    heading: "You're in. Game on!",
    intro: null,
    button: 'View my bookings',
    path: '/?view=bookings',
    reason: 'You got this email because you booked a court on Motion.',
  },
  cancelled: {
    subject: 'Booking cancelled: {venue}, {date}',
    heading: 'Your booking is cancelled',
    intro: 'The venue approved your request. If you have already paid, please contact them about your refund.',
    button: 'Book a court',
    path: '/',
    reason: 'You got this email because you booked a court on Motion.',
  },
  'cancel-declined': {
    subject: 'Cancellation declined: {venue}, {date}',
    heading: 'Your courts are still booked',
    intro: 'The venue declined your request to cancel. Please contact them if you have any questions.',
    button: 'View my bookings',
    path: '/?view=bookings',
    reason: 'You got this email because you booked a court on Motion.',
  },
  'cancel-request': {
    subject: 'Cancellation request: {venue}, {date}',
    heading: 'Cancellation request',
    intro: 'A player wants to cancel. Their courts stay booked until you approve this in your venue dashboard.',
    button: 'Venue dashboard',
    path: '/?view=venue-admin',
    reason: 'You got this email because you manage this venue on Motion.',
  },
  'cancelled-by-venue': {
    subject: 'Booking cancelled: {venue}, {date}',
    heading: 'Your booking is cancelled',
    intro: 'The venue cancelled this booking. Please contact them if you have any questions.',
    button: 'Book a court',
    path: '/',
    reason: 'You got this email because you booked a court on Motion.',
  },
  'new-booking': {
    subject: 'New booking: {venue}, {date}',
    heading: 'New booking',
    intro: null,
    button: 'Venue dashboard',
    path: '/?view=venue-admin',
    reason: 'You got this email because you manage this venue on Motion.',
  },
} satisfies Record<string, Record<string, Phrase | string | null>>;

/**
 * One email for bookings with the same customer, venue and day: one row per hour.
 * With several languages the wording appears in each, and the details in the first.
 * `stillBooked` is what is left of the booking after cancelling part of it.
 */
export function buildBookingEmail(
  kind: keyof typeof EMAILS,
  rows: EmailedBooking[],
  languages: Language[],
  stillBooked: EmailedBooking[] = []
) {
  const email = EMAILS[kind];
  const [language] = languages;
  const inEach = (phrase: string) => languages.map((l) => translateText(l, phrase));
  const label = (phrase: Phrase) => inEach(phrase).join(' / ');

  const slotOf = (b: EmailedBooking) => b.time_slot || b.booking_time || '';
  const inOrder = (list: EmailedBooking[]) =>
    [...list].sort((a, b) => slotOf(a).localeCompare(slotOf(b)));
  const slotLines = (list: EmailedBooking[]) =>
    inOrder(list).map((b) => translateBooking(language, slotOf(b)));
  const bookings = inOrder(rows);
  const isRequest = kind === 'cancel-request' || kind === 'cancel-declined';
  const isCancellation = isRequest || kind === 'cancelled' || kind === 'cancelled-by-venue';
  const isForVenue = kind === 'new-booking' || kind === 'cancel-request';
  const [first] = bookings;

  const venue = first.venue_name || translate(language, 'Court Booking');
  const date = formatDate(language, first.booking_date?.slice(0, 10));
  const total = bookings.reduce((sum, b) => sum + Number(b.total_amount || b.price || 0), 0);

  const details: [string, string[]][] = [
    ...(isForVenue
      ? [[label('Player'), [(first.customer_name || '-').slice(0, 80)]] as [string, string[]]]
      : []),
    [label('Venue'), [venue]],
    [label('Sport'), [translateList(language, first.sport)]],
    [label('Date'), [date]],
    ...(isCancellation
      ? [
          [
            label(isRequest ? 'Asked to cancel' : 'Cancelled'),
            [
              describeAmount(
                language,
                bookings.map((b) => ({
                  slot: slotOf(b),
                  courts: getCourts(slotOf(b), b.court_count),
                }))
              ),
              ...slotLines(bookings),
            ],
          ] as [string, string[]],
        ]
      : [[label('Time'), slotLines(bookings)] as [string, string[]]]),
    ...(stillBooked.length > 0
      ? [[label('Still booked'), slotLines(stillBooked)] as [string, string[]]]
      : []),
    [label('Booking code'), bookings.map((b) => b.booking_code)],
    // A plain total on a cancellation could read as a charge
    ...(!isCancellation
      ? [[label('Total'), [money(total)]] as [string, string[]]]
      : kind === 'cancel-declined'
      ? []
      : [[label('Refund if already paid'), [money(total)]] as [string, string[]]]),
  ];

  const subject = translate(language, email.subject as Phrase, { venue, date });
  const headings = inEach(
    stillBooked.length > 0 ? 'Part of your booking is cancelled' : email.heading
  );
  const intros = email.intro ? inEach(email.intro) : [];
  const button = label(email.button as Phrase);
  const reasons = inEach(email.reason);
  const link = `${SITE_URL}${email.path}`;

  const text = [
    ...headings,
    '',
    ...(intros.length ? [...intros, ''] : []),
    ...details.map(([label, lines]) => `${label}: ${lines.join('\n  ')}`),
    '',
    `${button}: ${link}`,
    '',
    ...reasons,
  ].join('\n');

  // Email apps ignore most modern CSS, hence the tables and inline styles
  const html = `<!doctype html>
<html lang="${language}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:24px 12px;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#0B0B0C">
<table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:20px">
<tr><td style="padding:32px 28px">
<p style="margin:0;font-size:14px;font-weight:bold;letter-spacing:2px;color:#FF5A36">MOTION</p>
<h1 style="margin:12px 0 20px;font-size:26px;line-height:1.25">${headings.map(escapeHtml).join('<br>')}</h1>
${intros.map((line) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.5">${escapeHtml(line)}</p>`).join('\n')}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px;line-height:1.5">
${details
  .map(
    ([label, lines]) => `<tr>
<td valign="top" style="padding:10px 12px 10px 0;border-top:1px solid #e5e5e7;color:#6b6b70">${escapeHtml(label)}</td>
<td valign="top" align="right" style="padding:10px 0;border-top:1px solid #e5e5e7;font-weight:bold">${lines.map(escapeHtml).join('<br>')}</td>
</tr>`
  )
  .join('\n')}
</table>
<p style="margin:24px 0 0"><a href="${link}" style="display:block;padding:14px;border-radius:999px;background:#0B0B0C;color:#ffffff;font-size:15px;font-weight:bold;text-align:center;text-decoration:none">${escapeHtml(button)}</a></p>
<p style="margin:20px 0 0;font-size:12px;color:#6b6b70">${reasons.map(escapeHtml).join('<br>')}</p>
</td></tr>
</table>
</body>
</html>`;

  return { subject, text, html };
}
