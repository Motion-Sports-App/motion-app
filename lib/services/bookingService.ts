import { supabase } from '@/lib/supabase';
import { ALL_BOOKING_SLOTS } from '@/lib/constants';
import { extractExplicitCourts, type CancelItem, type CancelRequest } from '@/lib/courtBookings';
import type { Language } from '@/lib/i18n';

export type Booking = {
  id: string;
  dbId?: string;
  venue: string;
  sport: string;
  date: string;
  time: string;
  price: number;
  status: 'Confirmed' | 'Cancelled';
  pointsEarned?: number;
  venueId?: string;
  courtCount?: number;
  createdAt?: string;
};

export type CreateBookingInput = {
  venueId: string;
  venueName: string;
  sport: string;
  date: string;
  timeSlot: string;
  courtCount: number;
  totalPrice: number;
  customerName: string;
  customerEmail: string;
  totalCourts?: number;
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const sanitizeDateStr = (dateInput: string): string => {
  if (!dateInput) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
  }
  if (dateInput.includes('T')) return dateInput.split('T')[0];
  return dateInput.trim();
};

// Extracts ONLY the start times of time slots (e.g. "14:00" from "14:00 - 15:00 · Court 1")
// Never matches end times like "15:00" in "14:00 - 15:00"
const extractSlotStartTimes = (rawSlot: string): Set<string> => {
  const starts = new Set<string>();
  const rangeMatches = [...rawSlot.matchAll(/(\d{2}:\d{2})\s*[-–]\s*\d{2}:\d{2}/g)];
  if (rangeMatches.length > 0) {
    rangeMatches.forEach((m) => starts.add(m[1]));
  } else {
    const firstTime = rawSlot.match(/(\d{2}:\d{2})/);
    if (firstTime) starts.add(firstTime[1]);
  }
  return starts;
};

const countOccupiedSlots = (bookings: any[]): Record<string, number> => {
  const counts: Record<string, number> = {};
  bookings.forEach((b: any) => {
    const rawSlotStr = String(b.time_slot || b.booking_time || '');
    const explicitCourts = extractExplicitCourts(rawSlotStr);
    const bookedQty =
      explicitCourts.length > 0
        ? explicitCourts.length
        : Math.max(1, Number(b.court_count || 1));

    const bookedStartTimes = extractSlotStartTimes(rawSlotStr);

    ALL_BOOKING_SLOTS.forEach((fullSlot) => {
      const slotStartTime = fullSlot.split(' - ')[0].trim();
      if (bookedStartTimes.has(slotStartTime)) {
        counts[fullSlot] = (counts[fullSlot] || 0) + bookedQty;
      }
    });
  });
  return counts;
};

/** What is taken on a day, for one venue or all of them. Says nothing about who booked. */
async function fetchBookedSlots(date: string, venueId?: string) {
  const { data, error } = await supabase.rpc('booked_slots', {
    p_date: date,
    p_venue_id: venueId ?? null,
  });
  if (error?.code !== 'PGRST202') return { data: data as any[] | null, error };

  // The database update that adds booked_slots has not been run yet
  const query = supabase
    .from('bookings')
    .select('venue_id, booking_time, time_slot, court_count')
    .eq('booking_date', date)
    .not('status', 'ilike', 'cancelled');
  return venueId ? query.eq('venue_id', venueId) : query;
}

async function callCancelRequests(method: string, query: string, body?: unknown) {
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return null;
    return await fetch(`/api/cancel-requests${query}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${data.session.access_token}`,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    console.error('Cancellation requests:', err);
    return null;
  }
}

export const bookingService = {
  async getByUserEmail(email: string): Promise<Booking[]> {
    const { data, error } = await supabase
      .from('bookings')
      .select('*')
      .eq('customer_email', email)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching user bookings:', error);
      return [];
    }

    return (data || []).map((b: any) => ({
      id: b.booking_code || String(b.id),
      dbId: String(b.id),
      venue: b.venue_name || 'Court Booking',
      sport: b.sport || 'Sports',
      date: b.booking_date || b.date,
      time: b.booking_time || b.time_slot,
      price: Number(b.total_amount || b.price || 0),
      status:
        String(b.status || '').toLowerCase() === 'cancelled'
          ? 'Cancelled'
          : 'Confirmed',
      pointsEarned: b.points_earned || 0,
      venueId: b.venue_id == null ? undefined : String(b.venue_id),
      courtCount: Number(b.court_count || 1),
      createdAt: b.created_at,
    }));
  },

  async getOccupiedSlots(
    venueId: string,
    date: string
  ): Promise<Record<string, number>> {
    const cleanDate = sanitizeDateStr(date);

    const { data, error } = await fetchBookedSlots(cleanDate, venueId);

    if (error) {
      console.error('Error fetching slot availability:', error);
      return {};
    }

    return countOccupiedSlots(data || []);
  },

  /** Booked courts per slot for every venue on one day, keyed by venue id. */
  async getOccupiedSlotsByVenue(
    date: string
  ): Promise<Record<string, Record<string, number>>> {
    const { data, error } = await fetchBookedSlots(sanitizeDateStr(date));

    if (error) {
      console.error('Error fetching availability for all venues:', error);
      return {};
    }

    const byVenue: Record<string, any[]> = {};
    (data || []).forEach((b: any) => {
      (byVenue[String(b.venue_id)] ??= []).push(b);
    });
    return Object.fromEntries(
      Object.entries(byVenue).map(([id, rows]) => [id, countOccupiedSlots(rows)])
    );
  },

  async createViaRPC(input: CreateBookingInput) {
    const cleanDate = sanitizeDateStr(input.date);
    const maxCourts = Math.max(1, Number(input.totalCourts || 4));
    const requestedQty = Math.max(1, Number(input.courtCount || 1));

    const rawSlots = input.timeSlot.includes('· Court')
      ? [input.timeSlot]
      : input.timeSlot
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

    const { data: existingBookings } = await fetchBookedSlots(
      cleanDate,
      input.venueId
    );

    const assignCourtsForSlot = (slotStr: string): string => {
      if (/Court\s*\d+/i.test(slotStr)) return slotStr;

      const startTime = slotStr.match(/(\d{2}:\d{2})/)?.[1] || slotStr;
      const occupiedCourts = new Set<number>();
      let legacyUnnumberedCount = 0;

      (existingBookings || []).forEach((b: any) => {
        const raw = String(b.time_slot || b.booking_time || '');
        const starts = extractSlotStartTimes(raw);
        if (!starts.has(startTime)) return;

        const explicit = extractExplicitCourts(raw);
        if (explicit.length > 0) {
          explicit.forEach((c) => occupiedCourts.add(c));
        } else {
          legacyUnnumberedCount += Math.max(1, Number(b.court_count || 1));
        }
      });

      for (let i = 0; i < legacyUnnumberedCount; i++) {
        for (let c = 1; c <= maxCourts; c++) {
          if (!occupiedCourts.has(c)) {
            occupiedCourts.add(c);
            break;
          }
        }
      }

      const assignedCourts: number[] = [];
      for (
        let c = 1;
        c <= maxCourts && assignedCourts.length < requestedQty;
        c++
      ) {
        if (!occupiedCourts.has(c)) {
          assignedCourts.push(c);
          occupiedCourts.add(c);
        }
      }

      if (assignedCourts.length === 0) return slotStr;
      const courtLabel =
        assignedCourts.length === 1
          ? `Court ${assignedCourts[0]}`
          : `Courts ${assignedCourts.join(', ')}`;
      return `${slotStr} · ${courtLabel}`;
    };

    if (rawSlots.length > 1) {
      const perSlotPrice =
        Math.round((Number(input.totalPrice || 0) / rawSlots.length) * 100) /
        100;
      let firstData: any = null;
      const bookingCodes: string[] = [];

      for (const slot of rawSlots) {
        const enrichedSlot = assignCourtsForSlot(slot);
        const { data, error } = await supabase.rpc('create_court_booking', {
          p_venue_id: input.venueId,
          p_venue_name: input.venueName,
          p_sport: input.sport,
          p_booking_date: cleanDate,
          p_time_slot: enrichedSlot,
          p_court_count: requestedQty,
          p_price: perSlotPrice,
          p_customer_name: input.customerName,
          p_customer_email: input.customerEmail,
          p_total_courts: maxCourts,
        });

        if (error) {
          console.error('RPC Multi-Slot Booking Error:', error);
          return { success: false, error: error.message };
        }
        if (!firstData) firstData = data;
        if (data?.booking_code) bookingCodes.push(data.booking_code);
      }

      // Return firstData directly so VenueModal's `result.data.booking_code` works seamlessly
      return { success: true, data: firstData, bookingCodes };
    }

    const finalTimeSlot = assignCourtsForSlot(rawSlots[0] || input.timeSlot);
    const { data, error } = await supabase.rpc('create_court_booking', {
      p_venue_id: input.venueId,
      p_venue_name: input.venueName,
      p_sport: input.sport,
      p_booking_date: cleanDate,
      p_time_slot: finalTimeSlot,
      p_court_count: requestedQty,
      p_price: input.totalPrice,
      p_customer_name: input.customerName,
      p_customer_email: input.customerEmail,
      p_total_courts: maxCourts,
    });

    if (error) {
      console.error('RPC Booking Error:', error);
      return { success: false, error: error.message };
    }

    return {
      success: true,
      data,
      bookingCodes: data?.booking_code ? [data.booking_code as string] : [],
    };
  },

  /**
   * Email the people concerned after a booking, or after a venue cancels. The server decides
   * who that is. A failure never affects the booking.
   */
  async sendEmails(
    event: 'booked' | 'cancelled-by-venue',
    bookingCodes: string[],
    language: Language
  ): Promise<void> {
    try {
      const { data } = await supabase.auth.getSession();
      if (bookingCodes.length === 0) return;
      const response = await fetch('/api/booking-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(data.session && { Authorization: `Bearer ${data.session.access_token}` }),
        },
        body: JSON.stringify({ event, bookingCodes, language }),
        // Still sent if the player closes the page straight away
        keepalive: true,
      });
      // 404: nobody to email, such as a venue without an owner account
      if (!response.ok && response.status !== 404) console.error('Booking email not sent:', response.status);
    } catch (err) {
      console.error('Booking email not sent:', err);
    }
  },

  /** Ask the venue to cancel some or all courts of the signed-in player's booking. */
  async requestCancel(items: CancelItem[], language: Language): Promise<boolean> {
    const response = await callCancelRequests('POST', '', { items, language });
    return Boolean(response?.ok);
  },

  /** Open requests: one venue's, or else the signed-in player's. Null if they can't be loaded. */
  async getCancelRequests(venueId?: string): Promise<CancelRequest[] | null> {
    const query = venueId ? `?venue=${encodeURIComponent(venueId)}` : '';
    const response = await callCancelRequests('GET', query);
    return response?.ok ? (await response.json()).requests : null;
  },

  async decideCancelRequest(
    id: string,
    action: 'approve' | 'decline' | 'withdraw'
  ): Promise<boolean> {
    const response = await callCancelRequests('PATCH', '', { id, action });
    return Boolean(response?.ok);
  },

  /**
   * Current display names of a venue's customers, by booking id. Null means the saved
   * name is the right one. Empty if unavailable.
   */
  async getBookerNames(venueId: string): Promise<Record<string, string | null>> {
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return {};
      const response = await fetch('/api/booking-names', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${data.session.access_token}`,
        },
        body: JSON.stringify({ venueId }),
        // The dashboard shows the saved names if this takes too long
        signal: AbortSignal.timeout(8000),
      });
      return response.ok ? (await response.json()).names : {};
    } catch (err) {
      console.error('Could not load display names:', err);
      return {};
    }
  },

  /** Cancel a whole booking from the venue dashboard. */
  async cancel(id: string): Promise<boolean> {
    const cleanId = String(id).trim();
    if (!cleanId) return false;

    if (UUID_REGEX.test(cleanId) || /^\d+$/.test(cleanId)) {
      const { data, error } = await supabase
        .from('bookings')
        .update({ status: 'Cancelled' })
        .eq('id', cleanId)
        .select('id');

      if (!error && data && data.length > 0) return true;
    }

    const { data: codeData, error: codeError } = await supabase
      .from('bookings')
      .update({ status: 'Cancelled' })
      .eq('booking_code', cleanId)
      .select('id');

    if (codeError) {
      console.error('Failed to update booking status in Supabase:', codeError);
      return false;
    }

    return Boolean(codeData && codeData.length > 0);
  },
};