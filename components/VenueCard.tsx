'use client';

import { ArrowRight, ArrowUpRight, MapPin, Star } from 'lucide-react';
import { DEFAULT_VENUE_IMAGE, money, resolveVenueImage } from '@/lib/constants';
import type { Venue } from '@/lib/data';

export default function VenueCard({ venue, onSelect }: { venue: Venue; onSelect: () => void }) {
  const displayPrice = venue?.price ?? venue?.price_per_hour ?? 0;

  return (
    <article
      className="group cursor-pointer rounded-3xl border border-transparent dark:border-white/10 dark:bg-[#16171A] dark:p-3.5 transition-colors"
      onClick={onSelect}
    >
      <div className="relative overflow-hidden rounded-2xl bg-[#e8ebdf] dark:bg-[#0B0B0C]">
        <img
          src={resolveVenueImage(venue?.image || venue?.image_url)}
          onError={(e) => {
            if (!e.currentTarget.src.endsWith(DEFAULT_VENUE_IMAGE)) {
              e.currentTarget.src = DEFAULT_VENUE_IMAGE;
            }
          }}
          alt={`${venue?.sport || 'Sport'} at ${venue?.name || 'Venue'}`}
          className="h-56 w-full object-cover transition duration-500 group-hover:scale-[1.04]"
        />
        {venue?.tag && (
          <span className="absolute left-3 top-3 rounded-full bg-white/95 dark:bg-[#16171A]/95 dark:text-[#F7F8F4] px-3 py-2 text-[9px] font-black tracking-[.13em] text-[#101310]">
            {venue.tag}
          </span>
        )}
        <span className="absolute bottom-3 right-3 grid h-10 w-10 place-items-center rounded-full bg-[#d8ff3e] text-[#101310] transition group-hover:rotate-45">
          <ArrowUpRight size={19} />
        </span>
      </div>

      <div className="pt-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[.15em] text-[#81971d] dark:text-[#d8ff3e]">
              {venue?.sport || 'Sport'}
            </p>
            <h3 className="mt-1 text-xl font-black tracking-tight text-[#101310] dark:text-[#F7F8F4]">
              {venue?.name || 'Unnamed Venue'}
            </h3>
          </div>
          <div className="flex items-center gap-1 pt-1 text-xs font-extrabold text-[#101310] dark:text-[#F7F8F4]">
            <Star size={13} fill="#d6a927" stroke="#d6a927" />
            {venue?.rating || 'New'}
            <span className="font-medium text-black/35 dark:text-[#F7F8F4]/40">({venue?.reviews || 0})</span>
          </div>
        </div>

        <p className="mt-2 flex items-center gap-1.5 text-sm text-black/50 dark:text-[#F7F8F4]/60">
          <MapPin size={14} />
          {venue?.area || 'Bangkok'}
        </p>

        <div className="mt-4 flex items-end justify-between border-t border-black/10 dark:border-white/10 pt-3">
          <div>
            <span className="text-xl font-black text-[#101310] dark:text-[#F7F8F4]">{money(displayPrice)}</span>
            <span className="text-xs text-black/45 dark:text-[#F7F8F4]/50"> / hour</span>
          </div>
          <span className="text-xs font-bold text-[#101310] dark:text-[#d8ff3e]">
            View court <ArrowRight className="ml-1 inline" size={14} />
          </span>
        </div>
      </div>
    </article>
  );
}
