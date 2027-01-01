import { money, SITE_URL } from '@/lib/constants';
import { translate, translateBooking, translateList, type Language } from '@/lib/i18n';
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
};

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** One confirmation for everything booked in a single checkout: one row per hour. */
export function buildBookingEmail(rows: EmailedBooking[], language: Language) {
  const slotOf = (b: EmailedBooking) => b.time_slot || b.booking_time || '';
  const bookings = [...rows].sort((a, b) => slotOf(a).localeCompare(slotOf(b)));
  const [first] = bookings;

  const venue = first.venue_name || translate(language, 'Court Booking');
  const date = formatDate(language, first.booking_date?.slice(0, 10));
  const total = bookings.reduce((sum, b) => sum + Number(b.total_amount || b.price || 0), 0);

  const details: [string, string[]][] = [
    [translate(language, 'Venue'), [venue]],
    [translate(language, 'Sport'), [translateList(language, first.sport)]],
    [translate(language, 'Date'), [date]],
    [translate(language, 'Time'), bookings.map((b) => translateBooking(language, slotOf(b)))],
    [translate(language, 'Booking code'), bookings.map((b) => b.booking_code)],
    [translate(language, 'Total'), [money(total)]],
  ];

  const subject = translate(language, 'Booking confirmed: {venue}, {date}', { venue, date });
  const heading = translate(language, "You're in. Game on!");
  const button = translate(language, 'View my bookings');
  const reason = translate(language, 'You got this email because you booked a court on Motion.');
  const link = `${SITE_URL}/?view=bookings`;

  const text = [
    heading,
    '',
    ...details.map(([label, lines]) => `${label}: ${lines.join('\n  ')}`),
    '',
    `${button}: ${link}`,
    '',
    reason,
  ].join('\n');

  // Email apps ignore most modern CSS, hence the tables and inline styles
  const html = `<!doctype html>
<html lang="${language}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:24px 12px;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#0B0B0C">
<table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:20px">
<tr><td style="padding:32px 28px">
<p style="margin:0;font-size:14px;font-weight:bold;letter-spacing:2px;color:#FF5A36">MOTION</p>
<h1 style="margin:12px 0 20px;font-size:26px;line-height:1.2">${escapeHtml(heading)}</h1>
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
<p style="margin:20px 0 0;font-size:12px;color:#6b6b70">${escapeHtml(reason)}</p>
</td></tr>
</table>
</body>
</html>`;

  return { subject, text, html };
}
