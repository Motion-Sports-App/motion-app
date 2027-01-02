'use client';

import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  Building2,
  Calendar,
  Clock,
  DollarSign,
  UserCheck,
  XCircle,
  CheckCircle2,
  Sliders,
  Edit2,
  Check,
  Loader2,
  BarChart3,
  ChevronDown,
  ChevronUp,
  TrendingUp,
  PlusCircle,
  X,
  ArrowRightLeft,
  GripVertical,
  Search,
  LayoutGrid,
  List,
  Trophy,
  Plus,
  Copy,
  Sparkles,
  Camera,
  Trash2,
  MapPin,
  RefreshCw,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  partnerService,
  type SportConfig,
  type CoachVenueAffiliation,
  type CoachSearchResult,
} from '@/lib/services/partnerService';
import CancelRequestsPanel from '@/components/CancelRequestsPanel';
import { bookingService, type Booking } from '@/lib/services/bookingService';
import DefaultAvatar from '@/components/DefaultAvatar';
import type { Venue, OperatingHours } from '@/lib/data';
import { money, DEFAULT_VENUE_IMAGE, resolveVenueImage } from '@/lib/constants';
import { useLanguage } from '@/components/LanguageProvider';

type DashboardBooking = Booking & {
  customerName?: string;
  /** The customer's current display name, when they have an account. */
  displayName?: string;
  /** True until it is known which name to show, so the wrong one never appears. */
  isNameLoading?: boolean;
  customerPhone?: string;
  customerEmail?: string;
  courtCount?: number;
  userId?: string | null;
};

type SelectedBookedCell = {
  key: string;
  court: number;
  time: string;
  booking: DashboardBooking;
};

type ClusterCellVisual = {
  topEdge: boolean;
  bottomEdge: boolean;
  leftEdge: boolean;
  rightEdge: boolean;
};

type CoachModalProfile = {
  fullName: string;
  nickname: string;
  userId: string;
  avatarUrl?: string | null;
  coverPhotos: string[];
  bio?: string | null;
  experience?: string | null;
  hourlyRate?: number | null;
};

type DropdownOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

function DashboardSelect({
  value,
  onChange,
  options,
  placeholder,
  disabled = false,
  className = '',
  buttonClassName = '',
  menuClassName = '',
  align = 'left',
}: {
  value: string;
  onChange: (value: string) => void;
  options: DropdownOption[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  buttonClassName?: string;
  menuClassName?: string;
  align?: 'left' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  useEffect(() => {
    if (disabled && open) {
      setOpen(false);
    }
  }, [disabled, open]);

  const selectedOption = options.find((opt) => opt.value === value);
  const displayLabel = selectedOption?.label ?? placeholder ?? '';

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
        className={`flex w-full items-center justify-between gap-2 text-left outline-none transition ${
          disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
        } ${buttonClassName}`}
      >
        <span
          className={`truncate ${
            !selectedOption && placeholder
              ? 'text-black/45 dark:text-[#F7F8F4]/45'
              : ''
          }`}
        >
          {displayLabel}
        </span>
        <ChevronDown
          size={14}
          className={`shrink-0 opacity-60 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={`absolute top-full z-40 mt-1.5 max-h-60 min-w-full w-max max-w-[320px] overflow-y-auto rounded-2xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#16171A] p-1.5 shadow-xl ${
            align === 'right' ? 'right-0' : 'left-0'
          } ${menuClassName}`}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                disabled={opt.disabled}
                onClick={() => {
                  if (opt.disabled) return;
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs font-bold transition ${
                  opt.disabled
                    ? 'cursor-not-allowed text-black/30 dark:text-[#F7F8F4]/30'
                    : isSelected
                    ? 'bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310]'
                    : 'text-[#101310] dark:text-[#F7F8F4] hover:bg-[#f7f8f4] dark:hover:bg-white/10'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected && <Check size={13} className="shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const DEFAULT_HOURS = [
  '00:00', '01:00', '02:00', '03:00', '04:00', '05:00', '06:00',
  '07:00', '08:00', '09:00', '10:00', '11:00', '12:00', '13:00',
  '14:00', '15:00', '16:00', '17:00', '18:00', '19:00',
  '20:00', '21:00', '22:00', '23:00',
];

const ADDABLE_SPORTS = [
  'Badminton',
  'Tennis',
  'Padel',
  'Pickleball',
  'Basketball',
  'Futsal',
  'Squash',
  'Table Tennis',
];

const getLocalTodayStr = () => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const toFullSlotLabel = (startHourStr: string) => {
  const hr = parseInt(startHourStr.split(':')[0], 10);
  const nextHr = (hr + 1) % 24;
  return `${String(hr).padStart(2, '0')}:00 - ${String(nextHr).padStart(2, '0')}:00`;
};

const formatSportLabel = (raw: string) => {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return trimmed
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
};

const getMatrixColumnSportLabel = (rawSport: string) => {
  const trimmed = rawSport.trim();
  if (/^badminton$/i.test(trimmed)) return 'BAD';
  return trimmed;
};

const extractVenueSports = (venue: Venue | null): string[] => {
  if (!venue) return [];
  const rawList: string[] = [];

  if (Array.isArray((venue as any).sports)) {
    (venue as any).sports.forEach((s: unknown) => {
      if (typeof s === 'string') rawList.push(s);
    });
  }

  const sportConfigs = (venue as any).sport_configs;
  if (sportConfigs && typeof sportConfigs === 'object') {
    Object.keys(sportConfigs).forEach((k) => rawList.push(k));
  }

  if (typeof venue.sport === 'string' && venue.sport.trim()) {
    venue.sport.split(/[,/|]+/).forEach((s) => rawList.push(s));
  }

  const uniqueMap = new Map<string, string>();
  rawList.forEach((item) => {
    const formatted = formatSportLabel(item);
    if (formatted) {
      uniqueMap.set(formatted.toUpperCase(), formatted);
    }
  });

  return Array.from(uniqueMap.values());
};

const getMatrixBookerLabel = (booking: DashboardBooking): string => {
  if (booking.isNameLoading) return '…';
  if (booking.displayName) return booking.displayName;
  return getSavedBookerLabel(booking);
};

/** The booker's name as it was saved with the booking. */
const getSavedBookerLabel = (booking: DashboardBooking): string => {
  const rawName = String(booking.customerName || '').trim();
  if (rawName) {
    const cleaned = rawName
      .replace(/\s*\(front\s*desk\)\s*$/i, '')
      .replace(/\s*(?:[-–|/·•]\s*)?\(?\+?\d[\d\s\-()]{5,}\)?\s*$/, '')
      .trim();
    if (!cleaned || /^walk[-\s]?in(\s+player)?$/i.test(cleaned)) {
      return 'Walk-in';
    }
    return cleaned;
  }

  const rawEmail = String(booking.customerEmail || '').trim();
  if (rawEmail && !rawEmail.toLowerCase().startsWith('frontdesk@')) {
    return rawEmail.split('@')[0];
  }

  return 'Walk-in';
};

const getBookerIdentityKey = (booking: DashboardBooking): string => {
  // Uses the saved name and account, so blocks don't change shape when names load
  const label = getSavedBookerLabel(booking).toLowerCase();
  if (label === 'walk-in') {
    return `walkin:${booking.dbId || booking.id}`;
  }
  if (booking.userId) {
    return `user:${booking.userId}`;
  }
  const email = String(booking.customerEmail || '').trim().toLowerCase();
  if (email) return `name:${label}:email:${email}`;
  const phoneKey = String(booking.customerPhone || '').trim();
  return phoneKey ? `name:${label}:phone:${phoneKey}` : `name:${label}`;
};

/** Where a booking's name goes in the court matrix. Rows count from 0, courts from 1. */
type ClusterLabel = { text: string; row: number; court: number; rows: number; courts: number };

/** The biggest full rectangle inside a booking's cells, so its name never leaves them. */
function getLabelArea(cells: { r: number; c: number }[]): Omit<ClusterLabel, 'text'> {
  const filled = new Set(cells.map(({ r, c }) => `${r}:${c}`));
  let best = { row: cells[0].r, court: cells[0].c, rows: 1, courts: 1 };
  for (const { r, c } of cells) {
    let maxCourts = Infinity;
    for (let rows = 1; filled.has(`${r + rows - 1}:${c}`); rows++) {
      let courts = 1;
      while (courts < maxCourts && filled.has(`${r + rows - 1}:${c + courts}`)) courts++;
      maxCourts = courts;
      const gain = rows * courts - best.rows * best.courts;
      // For equal sizes, the wider one fits a name better
      if (gain > 0 || (gain === 0 && courts > best.courts)) {
        best = { row: r, court: c, rows, courts };
      }
    }
  }
  return best;
}

const isBookingInPast = (booking: DashboardBooking, now: Date) => {
  if (!booking.date) return false;
  const parts = booking.date.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return false;

  const [year, month, day] = parts;
  const rawTime = String(booking.time || '');

  const rangeMatch = rawTime.match(/(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})/);
  const singleMatch = rawTime.match(/(\d{1,2}):(\d{2})/);

  let endHour = 23;
  let endMinute = 59;
  let isNextDayMidnight = false;

  if (rangeMatch) {
    const startH = parseInt(rangeMatch[1], 10);
    endHour = parseInt(rangeMatch[3], 10);
    endMinute = parseInt(rangeMatch[4], 10);
    if (endHour === 0 && endMinute === 0 && startH > 0) {
      isNextDayMidnight = true;
    }
  } else if (singleMatch) {
    endHour = parseInt(singleMatch[1], 10) + 1;
    endMinute = parseInt(singleMatch[2], 10);
    if (endHour >= 24) {
      endHour = 0;
      isNextDayMidnight = true;
    }
  }

  const endDateTime = new Date(
    year,
    month - 1,
    day + (isNextDayMidnight ? 1 : 0),
    endHour,
    endMinute,
    0
  );

  return endDateTime.getTime() < now.getTime();
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const VENUE_IMAGES_BUCKET = 'venue-images';
const MAX_VENUE_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_VENUE_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const extractVenueStoragePath = (url?: string | null): string | null => {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${VENUE_IMAGES_BUCKET}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  const pathWithQuery = url.slice(idx + marker.length).split('?')[0];
  try {
    const cleaned = decodeURIComponent(pathWithQuery).replace(/^\/+/, '');
    return cleaned || null;
  } catch {
    return pathWithQuery.replace(/^\/+/, '') || null;
  }
};

export default function Dashboard({
  user,
  bookings,
  venues,
  hasActiveCoach = false,
  onBack,
  onCancel,
  onVenueUpdate,
}: {
  user: any;
  bookings: Booking[];
  venues: Venue[];
  hasActiveCoach?: boolean;
  onBack?: () => void;
  onCancel: (id: string) => void;
  onVenueUpdate?: (updatedVenue: Venue) => void;
}) {
  const { language, t, tData, tBooking, tError, tDate } = useLanguage();
  const [activeRole, setActiveRole] = useState<'venue' | 'coach'>('venue');
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalTodayStr());
  const [selectedVenueId, setSelectedVenueId] = useState<string>('');
  const [selectedMatrixSport, setSelectedMatrixSport] = useState<string>('');

  const [isEditingConfig, setIsEditingConfig] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showVenueStats, setShowVenueStats] = useState(false);

  const [showAddSportModal, setShowAddSportModal] = useState(false);
  const [newSportName, setNewSportName] = useState('Padel');
  const [newSportCourts, setNewSportCourts] = useState(2);
  const [newSportRate, setNewSportRate] = useState(350);
  const [isAddingSport, setIsAddingSport] = useState(false);

  const [isBookingMode, setIsBookingMode] = useState(false);

  const [isSwapMode, setIsSwapMode] = useState(false);
  const [draggedCell, setDraggedCell] = useState<SelectedBookedCell | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [isSwapping, setIsSwapping] = useState(false);

  const [selectedSlots, setSelectedSlots] = useState<
    { court: number; time: string }[]
  >([]);
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');
  const [isSubmittingBooking, setIsSubmittingBooking] = useState(false);

  const [selectedBookedCells, setSelectedBookedCells] = useState<
    SelectedBookedCell[]
  >([]);
  const [targetMoveCourt, setTargetMoveCourt] = useState<number>(1);
  const [isProcessingBookedAction, setIsProcessingBookedAction] = useState(false);

  const [masterTimeTab, setMasterTimeTab] = useState<'active' | 'past'>('active');
  const [masterSearchQuery, setMasterSearchQuery] = useState<string>('');
  const [masterSportFilter, setMasterSportFilter] = useState<string>('ALL');
  const [masterVisibleCount, setMasterVisibleCount] = useState<number>(10);
  const [masterViewMode, setMasterViewMode] = useState<'list' | 'grid'>('list');
  const [currentTime, setCurrentTime] = useState<Date>(() => new Date());

  // Venue Coach Roster & Searchable Coach Invite States
  const [venueCoaches, setVenueCoaches] = useState<CoachVenueAffiliation[]>([]);
  const [coachSearchQuery, setCoachSearchQuery] = useState('');
  const [coachSearchResults, setCoachSearchResults] = useState<CoachSearchResult[]>([]);
  const [selectedCoachCandidate, setSelectedCoachCandidate] =
    useState<CoachSearchResult | null>(null);
  const [isSearchingCoaches, setIsSearchingCoaches] = useState(false);
  const [coachDropdownOpen, setCoachDropdownOpen] = useState(false);
  const [coachInviteSport, setCoachInviteSport] = useState('Badminton');
  const [isAddingVenueCoach, setIsAddingVenueCoach] = useState(false);
  const coachSearchContainerRef = useRef<HTMLDivElement | null>(null);
  const [respondingAffiliationId, setRespondingAffiliationId] = useState<string | null>(null);

  // Tactile Coach Detail Modal States
  const [activeCoachModal, setActiveCoachModal] =
    useState<CoachVenueAffiliation | null>(null);
  const [isCoachModalVisible, setIsCoachModalVisible] = useState(false);
  const [coachModalProfile, setCoachModalProfile] =
    useState<CoachModalProfile | null>(null);
  const [isLoadingCoachProfile, setIsLoadingCoachProfile] = useState(false);
  const [copiedCoachId, setCopiedCoachId] = useState(false);

  // Coach Portal Venue Affiliation States
  const [coachVenueLinks, setCoachVenueLinks] = useState<CoachVenueAffiliation[]>([]);
  const [applyTargetVenueId, setApplyTargetVenueId] = useState('');
  const [applyTargetSport, setApplyTargetSport] = useState('');
  const [isApplyingToVenue, setIsApplyingToVenue] = useState(false);

  const [savedBookings, setVenueBookings] = useState<DashboardBooking[]>(
    bookings || []
  );

  const [bookerNames, setBookerNames] = useState<Record<string, string | null>>({});
  const [areNamesLoading, setAreNamesLoading] = useState(true);
  const latestNamesRequest = useRef(0);
  const venueBookings = useMemo(
    () =>
      savedBookings.map((b): DashboardBooking => {
        const name = bookerNames[b.dbId ?? ''];
        return {
          ...b,
          displayName: name ?? undefined,
          isNameLoading: areNamesLoading && name === undefined,
        };
      }),
    [savedBookings, bookerNames, areNamesLoading]
  );

  const isSuperAdmin = useMemo(() => {
    return Boolean(
      user?.email &&
        [
          'mingtan0403@gmail.com',
          'motionsportsapp@gmail.com',
          'kvorakijkamjorn@gmail.com',
          'darylhsu45@gmail.com',
        ].includes(user.email.toLowerCase())
    );
  }, [user]);

  const ownedVenues = useMemo(() => {
    if (!venues || venues.length === 0) return [];
    if (isSuperAdmin) return venues;
    if (!user?.id) return [];
    return venues.filter((v) => v.user_id === user.id || v.owner_id === user.id);
  }, [venues, user, isSuperAdmin]);

  const selectedVenue = useMemo(() => {
    if (ownedVenues.length === 0) return null;
    return ownedVenues.find((v) => v.id === selectedVenueId) || ownedVenues[0];
  }, [ownedVenues, selectedVenueId]);

  // Venue Cover Photo Upload States
  const venuePhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploadingVenuePhoto, setIsUploadingVenuePhoto] = useState(false);
  const [venuePhotoError, setVenuePhotoError] = useState('');
  const [venuePhotoSuccess, setVenuePhotoSuccess] = useState('');

  const currentVenuePhotoUrl =
    selectedVenue?.image_url || selectedVenue?.image || '';

  useEffect(() => {
    setVenuePhotoError('');
    setVenuePhotoSuccess('');
  }, [selectedVenue?.id]);

  const handleVenuePhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (venuePhotoInputRef.current) {
      venuePhotoInputRef.current.value = '';
    }
    if (!file || !selectedVenue?.id) return;

    setVenuePhotoError('');
    setVenuePhotoSuccess('');

    if (!ALLOWED_VENUE_IMAGE_TYPES.includes(file.type)) {
      setVenuePhotoError(t('Please upload a JPG, PNG, or WebP image.'));
      return;
    }

    if (file.size > MAX_VENUE_PHOTO_BYTES) {
      setVenuePhotoError(t('Image must be 5 MB or smaller.'));
      return;
    }

    const oldStoragePath = extractVenueStoragePath(currentVenuePhotoUrl);
    const dotIdx = file.name.lastIndexOf('.');
    const extFromType =
      file.type === 'image/png'
        ? 'png'
        : file.type === 'image/webp'
        ? 'webp'
        : 'jpg';
    const rawExt =
      dotIdx > -1 ? file.name.slice(dotIdx + 1).toLowerCase() : extFromType;
    const ext = ['jpg', 'jpeg', 'png', 'webp'].includes(rawExt)
      ? rawExt
      : extFromType;
    const rawBase = dotIdx > -1 ? file.name.slice(0, dotIdx) : file.name;
    const safeBase =
      rawBase
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-+|-+$/g, '') || 'cover';
    const newPath = `${selectedVenue.id}/${Date.now()}-${safeBase}.${ext}`;

    setIsUploadingVenuePhoto(true);
    try {
      const { error: uploadError } = await supabase.storage
        .from(VENUE_IMAGES_BUCKET)
        .upload(newPath, file, {
          contentType: file.type,
          cacheControl: '3600',
          upsert: false,
        });

      if (uploadError) {
        throw uploadError;
      }

      const { data: publicUrlData } = supabase.storage
        .from(VENUE_IMAGES_BUCKET)
        .getPublicUrl(newPath);

      const publicUrl = publicUrlData.publicUrl;

      const { data: updatedRow, error: dbError } = await supabase
        .from('venues')
        .update({ image_url: publicUrl })
        .eq('id', selectedVenue.id)
        .select()
        .single();

      if (dbError) {
        await supabase.storage.from(VENUE_IMAGES_BUCKET).remove([newPath]);
        throw dbError;
      }

      if (
        oldStoragePath &&
        oldStoragePath !== newPath &&
        oldStoragePath.startsWith(`${selectedVenue.id}/`)
      ) {
        await supabase.storage
          .from(VENUE_IMAGES_BUCKET)
          .remove([oldStoragePath]);
      }

      const mergedVenue: Venue = {
        ...selectedVenue,
        ...(updatedRow || {}),
        image_url: publicUrl,
        image: publicUrl,
      };

      onVenueUpdate?.(mergedVenue);
      setVenuePhotoSuccess(t('Venue photo updated.'));
    } catch (err: any) {
      console.error('Venue photo upload failed:', err);
      setVenuePhotoError(
        tError(err) || t('Could not upload photo. Please try again.')
      );
    } finally {
      setIsUploadingVenuePhoto(false);
    }
  };

  const handleRemoveVenuePhoto = async () => {
    if (!selectedVenue?.id || !currentVenuePhotoUrl) return;
    setVenuePhotoError('');
    setVenuePhotoSuccess('');
    setIsUploadingVenuePhoto(true);

    const oldStoragePath = extractVenueStoragePath(currentVenuePhotoUrl);

    try {
      const { data: updatedRow, error: dbError } = await supabase
        .from('venues')
        .update({ image_url: null })
        .eq('id', selectedVenue.id)
        .select()
        .single();

      if (dbError) {
        throw dbError;
      }

      if (
        oldStoragePath &&
        oldStoragePath.startsWith(`${selectedVenue.id}/`)
      ) {
        await supabase.storage
          .from(VENUE_IMAGES_BUCKET)
          .remove([oldStoragePath]);
      }

      const mergedVenue: Venue = {
        ...selectedVenue,
        ...(updatedRow || {}),
        image_url: undefined,
        image: undefined,
      };

      onVenueUpdate?.(mergedVenue);
      setVenuePhotoSuccess(t('Photo removed. Default cover image restored.'));
    } catch (err: any) {
      console.error('Failed to remove venue photo:', err);
      setVenuePhotoError(
        tError(err) || t('Could not remove photo. Please try again.')
      );
    } finally {
      setIsUploadingVenuePhoto(false);
    }
  };

  const [isApprovedCoach, setIsApprovedCoach] = useState<boolean>(hasActiveCoach);

  useEffect(() => {
    setIsApprovedCoach(hasActiveCoach);
  }, [hasActiveCoach]);

  useEffect(() => {
    if (!user?.id) {
      setIsApprovedCoach(false);
      return;
    }
    partnerService.getUserApplicationStatuses(user.id).then(({ coachStatus }) => {
      setIsApprovedCoach(coachStatus === 'approved');
    });
  }, [user?.id]);

  const hasVenueAccess = isSuperAdmin || ownedVenues.length > 0;
  const hasCoachAccess = isSuperAdmin || isApprovedCoach;
  const hasBothRoles = hasVenueAccess && hasCoachAccess;

  useEffect(() => {
    if (hasVenueAccess && !hasCoachAccess) {
      setActiveRole('venue');
    } else if (!hasVenueAccess && hasCoachAccess) {
      setActiveRole('coach');
    }
  }, [hasVenueAccess, hasCoachAccess]);

  // Close coach search dropdown when clicking outside
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        coachSearchContainerRef.current &&
        !coachSearchContainerRef.current.contains(e.target as Node)
      ) {
        setCoachDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Debounced coach search by username / nickname or User ID
  useEffect(() => {
    if (!coachDropdownOpen) return;
    let active = true;
    setIsSearchingCoaches(true);
    const timer = setTimeout(async () => {
      const results = await partnerService.searchRegisteredCoaches(coachSearchQuery);
      if (active) {
        setCoachSearchResults(results);
        setIsSearchingCoaches(false);
      }
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [coachSearchQuery, coachDropdownOpen]);

  const openCoachDetailsModal = useCallback(
    async (coach: CoachVenueAffiliation) => {
      const fallbackNickname =
        (coach as any).coach_nickname ||
        (coach as any).display_name ||
        coach.coach_name ||
        'Coach';

      const initialPhotos = Array.isArray((coach as any).photos)
        ? (coach as any).photos.filter(Boolean)
        : (coach as any).cover_photo_url
        ? [(coach as any).cover_photo_url]
        : [];

      setActiveCoachModal(coach);
      setCopiedCoachId(false);
      setCoachModalProfile({
        fullName: coach.coach_name || 'Coach',
        nickname: fallbackNickname,
        userId: coach.coach_user_id || '',
        avatarUrl: (coach as any).avatar_url || null,
        coverPhotos: initialPhotos,
        bio: coach.bio || null,
        experience: null,
        hourlyRate: null,
      });

      requestAnimationFrame(() => {
        setIsCoachModalVisible(true);
      });

      if (!coach.coach_user_id) return;

      setIsLoadingCoachProfile(true);
      try {
        const [{ data: profileData }, { data: appData }] = await Promise.all([
          supabase
            .from('profiles')
            .select(
              'full_name, display_name, username, nickname, avatar_url, bio, photos, cover_url'
            )
            .eq('id', coach.coach_user_id)
            .maybeSingle(),
          supabase
            .from('partner_applications')
            .select(
              'full_name, applicant_name, business_name, nickname, bio, description, experience, hourly_rate, photos, image_url'
            )
            .eq('user_id', coach.coach_user_id)
            .eq('application_type', 'coach')
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);

        const resolvedFullName =
          profileData?.full_name ||
          appData?.full_name ||
          appData?.applicant_name ||
          coach.coach_name ||
          'Coach';

        const resolvedNickname =
          profileData?.nickname ||
          profileData?.display_name ||
          profileData?.username ||
          appData?.nickname ||
          appData?.business_name ||
          fallbackNickname;

        const gatheredPhotos: string[] = [];
        const pushUnique = (val: unknown) => {
          if (typeof val === 'string' && val.trim() && !gatheredPhotos.includes(val.trim())) {
            gatheredPhotos.push(val.trim());
          }
        };

        if (Array.isArray(profileData?.photos)) profileData.photos.forEach(pushUnique);
        if (Array.isArray(appData?.photos)) appData.photos.forEach(pushUnique);
        pushUnique(profileData?.cover_url);
        pushUnique(appData?.image_url);
        initialPhotos.forEach(pushUnique);

        setCoachModalProfile({
          fullName: resolvedFullName,
          nickname: resolvedNickname,
          userId: coach.coach_user_id,
          avatarUrl: profileData?.avatar_url || (coach as any).avatar_url || null,
          coverPhotos: gatheredPhotos,
          bio:
            coach.bio ||
            appData?.bio ||
            appData?.description ||
            profileData?.bio ||
            null,
          experience: appData?.experience || null,
          hourlyRate:
            appData?.hourly_rate != null ? Number(appData.hourly_rate) : null,
        });
      } catch (err) {
        console.error('Error loading coach profile details:', err);
      } finally {
        setIsLoadingCoachProfile(false);
      }
    },
    []
  );

  const closeCoachDetailsModal = useCallback(() => {
    setIsCoachModalVisible(false);
    setTimeout(() => {
      setActiveCoachModal(null);
      setCoachModalProfile(null);
      setCopiedCoachId(false);
    }, 220);
  }, []);

  useEffect(() => {
    if (!activeCoachModal) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeCoachDetailsModal();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [activeCoachModal, closeCoachDetailsModal]);

  const selectedCoachVenueBookings = useMemo(() => {
    if (!activeCoachModal) return [];
    const targetUserId = String(activeCoachModal.coach_user_id || '').trim();
    const targetName = String(
      coachModalProfile?.fullName || activeCoachModal.coach_name || ''
    )
      .trim()
      .toLowerCase();
    const targetNickname = String(coachModalProfile?.nickname || '')
      .trim()
      .toLowerCase();

    return venueBookings.filter((b) => {
      if (b.status !== 'Confirmed') return false;
      if (isBookingInPast(b, currentTime)) return false;

      if (targetUserId && b.userId && String(b.userId) === targetUserId) {
        return true;
      }

      const bookerName = String(b.customerName || '').trim().toLowerCase();
      if (!bookerName) return false;

      return (
        (targetName && bookerName === targetName) ||
        (targetNickname &&
          targetNickname !== 'not set' &&
          bookerName === targetNickname)
      );
    });
  }, [activeCoachModal, coachModalProfile, venueBookings, currentTime]);

  const fetchVenueBookings = useCallback(async () => {
    if (!selectedVenue?.id && !selectedVenue?.name) return;

    if (selectedVenue.id) {
      const request = ++latestNamesRequest.current;
      setAreNamesLoading(true);
      bookingService.getBookerNames(String(selectedVenue.id)).then((names) => {
        setBookerNames((old) => ({ ...old, ...names }));
        if (request === latestNamesRequest.current) setAreNamesLoading(false);
      });
    } else {
      setAreNamesLoading(false);
    }

    const { data, error } = await supabase
      .from('bookings')
      .select('*')
      .order('created_at', { ascending: false });

    if (!error && data) {
      const venueRows = data.filter((b: any) => {
        if (b.venue_id && selectedVenue.id) {
          return String(b.venue_id) === String(selectedVenue.id);
        }
        return (
          String(b.venue_name || '').trim().toLowerCase() ===
          String(selectedVenue.name || '').trim().toLowerCase()
        );
      });

      const primaryVenueSport =
        extractVenueSports(selectedVenue)[0] || 'Badminton';

      const mapped: DashboardBooking[] = venueRows.map((b: any) => ({
        id: b.booking_code || String(b.id),
        dbId: String(b.id),
        venue: b.venue_name || selectedVenue.name || 'Court Booking',
        sport: formatSportLabel(String(b.sport || primaryVenueSport)),
        date: b.booking_date || b.date,
        time: b.time_slot || b.booking_time || '',
        price: Number(b.total_amount ?? b.price ?? 0),
        status:
          String(b.status || '').toLowerCase() === 'cancelled'
            ? 'Cancelled'
            : 'Confirmed',
        pointsEarned: b.points_earned || 0,
        customerName: b.customer_name || '',
        customerPhone: b.customer_phone || b.phone || '',
        customerEmail: b.customer_email || '',
        courtCount: Number(b.court_count || 1),
        userId: b.user_id || null,
      }));
      setVenueBookings(mapped);
    } else if (error) {
      console.error('Error fetching venue bookings:', error);
    }
  }, [selectedVenue]);

  useEffect(() => {
    fetchVenueBookings();
  }, [fetchVenueBookings]);

  const loadVenueCoaches = useCallback(async () => {
    if (!selectedVenue?.id) {
      setVenueCoaches([]);
      return;
    }
    const list = await partnerService.getVenueCoachAffiliations(selectedVenue.id);
    setVenueCoaches(list);
  }, [selectedVenue?.id]);

  const loadCoachAffiliations = useCallback(async () => {
    if (!user?.id) {
      setCoachVenueLinks([]);
      return;
    }
    const list = await partnerService.getCoachAffiliations(user.id);
    setCoachVenueLinks(list);
  }, [user?.id, user?.email]);

  useEffect(() => {
    loadVenueCoaches();
  }, [loadVenueCoaches]);

  useEffect(() => {
    loadCoachAffiliations();
  }, [loadCoachAffiliations]);

  const [coachBookings, setCoachBookings] = useState<DashboardBooking[]>([]);
  const [isLoadingCoachBookings, setIsLoadingCoachBookings] = useState(false);
  const [coachScheduleTab, setCoachScheduleTab] = useState<'active' | 'past'>('active');

  const fetchCoachBookings = useCallback(async () => {
    if (!user?.id && !user?.email) {
      setCoachBookings([]);
      return;
    }

    setIsLoadingCoachBookings(true);
    try {
      const filters: string[] = [];
      if (user?.id) filters.push(`user_id.eq.${user.id}`);
      if (user?.email) {
        filters.push(`customer_email.eq.${user.email.trim().toLowerCase()}`);
      }

      const { data, error } = await supabase
        .from('bookings')
        .select('*')
        .or(filters.join(','))
        .order('booking_date', { ascending: true });

      if (error) {
        console.error('Error fetching coach schedule bookings:', error);
        setCoachBookings([]);
        return;
      }

      const mapped: DashboardBooking[] = (data || []).map((b: any) => ({
        id: b.booking_code || String(b.id),
        dbId: String(b.id),
        venue: b.venue_name || 'Court Booking',
        sport: formatSportLabel(String(b.sport || 'Badminton')),
        date: b.booking_date || b.date || '',
        time: b.time_slot || b.booking_time || '',
        price: Number(b.total_amount ?? b.price ?? 0),
        status:
          String(b.status || '').toLowerCase() === 'cancelled'
            ? 'Cancelled'
            : 'Confirmed',
        pointsEarned: b.points_earned || 0,
        customerName: b.customer_name || '',
        customerPhone: b.customer_phone || b.phone || '',
        customerEmail: b.customer_email || '',
        courtCount: Number(b.court_count || 1),
        userId: b.user_id || null,
      }));

      setCoachBookings(mapped);
    } finally {
      setIsLoadingCoachBookings(false);
    }
  }, [user?.id, user?.email]);

  useEffect(() => {
    fetchCoachBookings();
  }, [fetchCoachBookings]);

  const { upcomingCoachBookings, pastCoachBookings } = useMemo(() => {
    const upcoming: DashboardBooking[] = [];
    const past: DashboardBooking[] = [];
    coachBookings.forEach((b) => {
      if (b.status === 'Cancelled' || isBookingInPast(b, currentTime)) {
        past.push(b);
      } else {
        upcoming.push(b);
      }
    });
    past.reverse();
    return { upcomingCoachBookings: upcoming, pastCoachBookings: past };
  }, [coachBookings, currentTime]);

  const visibleCoachBookings =
    coachScheduleTab === 'active' ? upcomingCoachBookings : pastCoachBookings;

  const venueSportOptions = useMemo(() => {
    const map = new Map<string, string>();

    extractVenueSports(selectedVenue).forEach((s) => {
      map.set(s.toUpperCase(), s);
    });

    venueBookings.forEach((b) => {
      const formatted = formatSportLabel(String(b.sport || ''));
      if (formatted) {
        map.set(formatted.toUpperCase(), formatted);
      }
    });

    if (map.size === 0) {
      map.set('BADMINTON', 'Badminton');
    }

    return Array.from(map.values());
  }, [selectedVenue, venueBookings]);

  useEffect(() => {
    if (venueSportOptions.length > 0 && !venueSportOptions.includes(coachInviteSport)) {
      setCoachInviteSport(venueSportOptions[0]);
    }
  }, [venueSportOptions, coachInviteSport]);

  useEffect(() => {
    if (venueSportOptions.length === 0) return;
    const isStillValid = venueSportOptions.some(
      (s) => s.toUpperCase() === selectedMatrixSport.toUpperCase()
    );
    if (!selectedMatrixSport || !isStillValid) {
      setSelectedMatrixSport(venueSportOptions[0]);
    }
  }, [venueSportOptions, selectedMatrixSport]);

  const activeSportConfig = useMemo<SportConfig | null>(() => {
    if (!selectedVenue) return null;
    const sportConfigs = (selectedVenue as any).sport_configs || {};
    if (!sportConfigs || typeof sportConfigs !== 'object') return null;

    const targetKey = selectedMatrixSport.trim().toLowerCase();
    const matchedKey = Object.keys(sportConfigs).find(
      (k) => k.trim().toLowerCase() === targetKey
    );
    return matchedKey ? (sportConfigs[matchedKey] as SportConfig) : null;
  }, [selectedVenue, selectedMatrixSport]);

  const [totalCourts, setTotalCourts] = useState<number>(1);
  const [openTime, setOpenTime] = useState<string>('08:00');
  const [closeTime, setCloseTime] = useState<string>('22:00');
  const [sportHourlyRate, setSportHourlyRate] = useState<number>(0);

  useEffect(() => {
    let currentDay = getLocalTodayStr();
    const interval = setInterval(() => {
      setCurrentTime(new Date());
      const latestDay = getLocalTodayStr();
      if (latestDay !== currentDay) {
        setSelectedDate((prev) => (prev === currentDay ? latestDay : prev));
        currentDay = latestDay;
      }
    }, 60_000);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!selectedVenue) return;

    const courtCount =
      activeSportConfig?.total_courts ?? selectedVenue.total_courts ?? 1;
    setTotalCourts(Number(courtCount) > 0 ? Number(courtCount) : 1);

    const rate =
      activeSportConfig?.price_per_hour ??
      selectedVenue.price_per_hour ??
      selectedVenue.price ??
      0;
    setSportHourlyRate(Number(rate) >= 0 ? Number(rate) : 0);

    let parsedHours: OperatingHours | null =
      activeSportConfig?.operating_hours || null;

    if (!parsedHours) {
      const rawHours = selectedVenue.operating_hours;
      if (typeof rawHours === 'string') {
        try {
          parsedHours = JSON.parse(rawHours);
        } catch {
          parsedHours = null;
        }
      } else if (rawHours && typeof rawHours === 'object') {
        parsedHours = rawHours as OperatingHours;
      }
    }

    setOpenTime(parsedHours?.open_time || '08:00');
    setCloseTime(parsedHours?.close_time || '22:00');
  }, [selectedVenue, activeSportConfig]);

  const handleOpenTimeChange = (newOpen: string) => {
    setOpenTime(newOpen);
    const newOpenHr = parseInt(newOpen.split(':')[0], 10);
    const currentCloseHr = parseInt(closeTime.split(':')[0], 10);
    if (closeTime !== '00:00' && currentCloseHr <= newOpenHr) {
      const nextValidClose =
        newOpenHr + 1 >= 24 ? '00:00' : `${String(newOpenHr + 1).padStart(2, '0')}:00`;
      setCloseTime(nextValidClose);
    }
  };

  const activeHours = useMemo(() => {
    const startHour = parseInt(openTime.split(':')[0], 10);
    const rawEndHour = parseInt(closeTime.split(':')[0], 10);
    const safeStart = isNaN(startHour) ? 8 : startHour;
    const safeEnd = isNaN(rawEndHour) ? 22 : rawEndHour === 0 ? 24 : rawEndHour;

    return DEFAULT_HOURS.filter((h) => {
      const hr = parseInt(h.split(':')[0], 10);
      return hr >= safeStart && hr < safeEnd;
    });
  }, [openTime, closeTime]);

  const bookedCellMap = useMemo(() => {
    const map: Record<string, DashboardBooking> = {};
    const targetSportUpper = selectedMatrixSport.trim().toUpperCase();

    const activeOnDate = venueBookings.filter((b) => {
      if (b.status !== 'Confirmed' || b.date !== selectedDate) return false;
      if (!targetSportUpper) return true;
      return String(b.sport || '').trim().toUpperCase() === targetSportUpper;
    });

    const fallbackUsedByTime: Record<string, number> = {};

    activeOnDate.forEach((b) => {
      const rawTime = String(b.time || '');
      const rangeMatch = rawTime.match(/(\d{2}):\d{2}\s*[-–]\s*(\d{2}):\d{2}/);
      const singleMatch = rawTime.match(/(\d{2}):\d{2}/);

      let slotTimes: string[] = [];
      if (rangeMatch) {
        const startHr = parseInt(rangeMatch[1], 10);
        const rawEndHr = parseInt(rangeMatch[2], 10);
        const endHr = rawEndHr === 0 && startHr > 0 ? 24 : rawEndHr;
        if (endHr > startHr) {
          for (let h = startHr; h < endHr; h++) {
            slotTimes.push(`${String(h).padStart(2, '0')}:00`);
          }
        } else {
          slotTimes = [`${String(startHr).padStart(2, '0')}:00`];
        }
      } else if (singleMatch) {
        slotTimes = [singleMatch[0]];
      } else {
        slotTimes = [rawTime];
      }

      const courtListMatch = rawTime.match(/Courts?\s*([\d,\s]+)/i);
      const explicitCourts = courtListMatch
        ? courtListMatch[1]
            .split(',')
            .map((n) => parseInt(n.trim(), 10))
            .filter((n) => !isNaN(n) && n >= 1 && n <= totalCourts)
        : [];

      slotTimes.forEach((slotTime) => {
        if (explicitCourts.length > 0) {
          explicitCourts.forEach((c) => {
            map[`C${c}_${slotTime}`] = b;
          });
        } else {
          const qty = Math.max(1, Number(b.courtCount || 1));
          for (let q = 0; q < qty; q++) {
            let assignedCourt = (fallbackUsedByTime[slotTime] || 0) + 1;
            while (
              map[`C${assignedCourt}_${slotTime}`] &&
              assignedCourt <= totalCourts
            ) {
              assignedCourt++;
            }
            if (assignedCourt <= totalCourts) {
              fallbackUsedByTime[slotTime] = assignedCourt;
              map[`C${assignedCourt}_${slotTime}`] = b;
            }
          }
        }
      });
    });

    return map;
  }, [venueBookings, selectedDate, selectedMatrixSport, totalCourts]);

  const { meta: bookingClusterMeta, labels: bookingLabels } = useMemo(() => {
    const meta: Record<string, ClusterCellVisual> = {};
    const labels: ClusterLabel[] = [];
    const visited = new Set<string>();
    const rowCount = activeHours.length;

    const getIdentityAt = (r: number, c: number): string | null => {
      if (r < 0 || r >= rowCount || c < 1 || c > totalCourts) return null;
      const b = bookedCellMap[`C${c}_${activeHours[r]}`];
      return b ? getBookerIdentityKey(b) : null;
    };

    for (let r = 0; r < rowCount; r++) {
      for (let c = 1; c <= totalCourts; c++) {
        const startKey = `C${c}_${activeHours[r]}`;
        const startBooking = bookedCellMap[startKey];
        if (!startBooking || visited.has(startKey)) continue;

        const identity = getBookerIdentityKey(startBooking);
        const component: { r: number; c: number; key: string }[] = [];
        const queue: { r: number; c: number }[] = [{ r, c }];
        visited.add(startKey);

        while (queue.length > 0) {
          const curr = queue.shift()!;
          const currKey = `C${curr.c}_${activeHours[curr.r]}`;
          component.push({ r: curr.r, c: curr.c, key: currKey });

          const neighbors = [
            { r: curr.r - 1, c: curr.c },
            { r: curr.r + 1, c: curr.c },
            { r: curr.r, c: curr.c - 1 },
            { r: curr.r, c: curr.c + 1 },
          ];

          for (const nb of neighbors) {
            if (nb.r < 0 || nb.r >= rowCount || nb.c < 1 || nb.c > totalCourts) {
              continue;
            }
            const nbKey = `C${nb.c}_${activeHours[nb.r]}`;
            if (visited.has(nbKey)) continue;
            const nbBooking = bookedCellMap[nbKey];
            if (nbBooking && getBookerIdentityKey(nbBooking) === identity) {
              visited.add(nbKey);
              queue.push(nb);
            }
          }
        }

        labels.push({ text: getMatrixBookerLabel(startBooking), ...getLabelArea(component) });

        for (const item of component) {
          meta[item.key] = {
            topEdge: getIdentityAt(item.r - 1, item.c) !== identity,
            bottomEdge: getIdentityAt(item.r + 1, item.c) !== identity,
            leftEdge: getIdentityAt(item.r, item.c - 1) !== identity,
            rightEdge: getIdentityAt(item.r, item.c + 1) !== identity,
          };
        }
      }
    }

    return { meta, labels };
  }, [bookedCellMap, activeHours, totalCourts]);

  const validMoveCourts = useMemo(() => {
    if (selectedBookedCells.length === 0) return [];
    const selectedKeys = new Set(selectedBookedCells.map((c) => c.key));

    const available: number[] = [];
    for (let c = 1; c <= totalCourts; c++) {
      const hasConflict = selectedBookedCells.some((cell) => {
        const targetKey = `C${c}_${cell.time}`;
        return Boolean(bookedCellMap[targetKey]) && !selectedKeys.has(targetKey);
      });
      if (!hasConflict) {
        available.push(c);
      }
    }
    return available;
  }, [selectedBookedCells, totalCourts, bookedCellMap]);

  useEffect(() => {
    if (validMoveCourts.length > 0 && !validMoveCourts.includes(targetMoveCourt)) {
      const differentCourt = validMoveCourts.find(
        (c) => !selectedBookedCells.every((cell) => cell.court === c)
      );
      setTargetMoveCourt(differentCourt ?? validMoveCourts[0]);
    }
  }, [validMoveCourts, targetMoveCourt, selectedBookedCells]);

  const stats = useMemo(() => {
    const active = venueBookings.filter((b) => b.status === 'Confirmed');
    const cancelled = venueBookings.filter((b) => b.status === 'Cancelled');
    const totalRev = active.reduce((sum, b) => sum + Number(b.price || 0), 0);

    const totalDailySlots = totalCourts * Math.max(activeHours.length, 1);
    const bookedTodayCount = Object.keys(bookedCellMap).length;
    const occupancyRate =
      totalDailySlots > 0
        ? Math.min(100, Math.round((bookedTodayCount / totalDailySlots) * 100))
        : 0;

    return {
      revenue: totalRev,
      activeCount: active.length,
      cancelCount: cancelled.length,
      listings: ownedVenues.length,
      occupancyRate,
    };
  }, [venueBookings, ownedVenues, totalCourts, activeHours, bookedCellMap]);

  const { activeTimeBookings, pastTimeBookings } = useMemo(() => {
    const activeList: DashboardBooking[] = [];
    const pastList: DashboardBooking[] = [];

    venueBookings.forEach((b) => {
      if (isBookingInPast(b, currentTime)) {
        pastList.push(b);
      } else {
        activeList.push(b);
      }
    });

    return { activeTimeBookings: activeList, pastTimeBookings: pastList };
  }, [venueBookings, currentTime]);

  const baseTabBookings =
    masterTimeTab === 'active' ? activeTimeBookings : pastTimeBookings;

  const availableMasterSports = useMemo(() => {
    const sportSet = new Set<string>();

    venueSportOptions.forEach((s) => {
      if (s.trim()) sportSet.add(s.trim().toUpperCase());
    });

    venueBookings.forEach((b) => {
      const s = String(b.sport || '').trim().toUpperCase();
      if (s) sportSet.add(s);
    });

    return Array.from(sportSet);
  }, [venueSportOptions, venueBookings]);

  const filteredMasterBookings = useMemo(() => {
    const query = masterSearchQuery.trim().toLowerCase();

    return baseTabBookings.filter((b) => {
      const bookingCode = String(b.id || '').toLowerCase();
      const matchesSearch = !query || bookingCode.includes(query);

      const sportUpper = String(b.sport || '').trim().toUpperCase();
      const matchesSport =
        masterSportFilter === 'ALL' || sportUpper === masterSportFilter;

      return matchesSearch && matchesSport;
    });
  }, [baseTabBookings, masterSearchQuery, masterSportFilter]);

  const visibleMasterBookings = useMemo(() => {
    return filteredMasterBookings.slice(0, masterVisibleCount);
  }, [filteredMasterBookings, masterVisibleCount]);

  const hasMoreMasterBookings =
    masterVisibleCount < filteredMasterBookings.length;

  const resetSwapMode = () => {
    setIsSwapMode(false);
    setDraggedCell(null);
    setDragOverKey(null);
  };

  // Venue Owner: Send an affiliation invite to a coach by User ID / selected search candidate
  const handleVenueAddCoach = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVenue?.id) return;

    const resolvedUserId =
      selectedCoachCandidate?.coach_user_id ||
      (UUID_REGEX.test(coachSearchQuery.trim()) ? coachSearchQuery.trim() : '');

    if (!resolvedUserId) {
      alert(
        t('Please select a coach from the search dropdown or paste their full Motion User ID.')
      );
      return;
    }

    setIsAddingVenueCoach(true);
    const res = await partnerService.inviteCoachToVenueByUserId(
      { id: selectedVenue.id, name: selectedVenue.name },
      {
        coachUserId: resolvedUserId,
        sport: coachInviteSport,
      }
    );
    setIsAddingVenueCoach(false);
    if (!res.success) {
      alert(tError(res.error));
      return;
    }

    setSelectedCoachCandidate(null);
    setCoachSearchQuery('');
    setCoachDropdownOpen(false);
    await loadVenueCoaches();
  };

  // Coach Portal: Apply to affiliate with a specific venue
  const handleCoachApplyVenue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id || !applyTargetVenueId) return;
    const targetVenue = venues.find((v) => v.id === applyTargetVenueId);
    if (!targetVenue) return;
    setIsApplyingToVenue(true);
    const res = await partnerService.applyCoachToVenue(
      user.id,
      { id: targetVenue.id, name: targetVenue.name },
      {
        coachName: user.user_metadata?.full_name || user.email?.split('@')[0],
        coachEmail: user.email,
        sport: applyTargetSport || undefined,
      }
    );
    setIsApplyingToVenue(false);
    if (!res.success) {
      alert(tError(res.error));
      return;
    }
    setApplyTargetVenueId('');
    setApplyTargetSport('');
    await loadCoachAffiliations();
  };

  const applyCourtMoves = async (
    moves: {
      booking: DashboardBooking;
      fromCourt: number;
      toCourt: number;
      time: string;
    }[]
  ) => {
    if (!selectedVenue || moves.length === 0) return;

    const movesByBooking = new Map<
      string,
      { booking: DashboardBooking; items: typeof moves }
    >();
    moves.forEach((m) => {
      const bKey = m.booking.dbId || m.booking.id;
      const entry = movesByBooking.get(bKey) || {
        booking: m.booking,
        items: [],
      };
      entry.items.push(m);
      movesByBooking.set(bKey, entry);
    });

    for (const [, { booking, items }] of movesByBooking.entries()) {
      const rawTime = String(booking.time || '');
      const slotRange =
        rawTime.match(/\d{2}:\d{2}\s*[-–]\s*\d{2}:\d{2}/)?.[0] ||
        toFullSlotLabel(items[0].time);

      const courtListMatch = rawTime.match(/Courts?\s*([\d,\s]+)/i);
      const existingCourts = courtListMatch
        ? courtListMatch[1]
            .split(',')
            .map((n) => parseInt(n.trim(), 10))
            .filter((n) => !isNaN(n))
        : Array.from(
            { length: Math.max(1, Number(booking.courtCount || 1)) },
            (_, idx) => idx + 1
          );

      const movedFromSet = new Set(items.map((it) => it.fromCourt));
      const newTargetCourts = items
        .map((it) => it.toCourt)
        .sort((a, b) => a - b);
      const untouchedCourts = existingCourts
        .filter((c) => !movedFromSet.has(c))
        .sort((a, b) => a - b);

      const updateFilter =
        booking.dbId &&
        (UUID_REGEX.test(booking.dbId) || /^\d+$/.test(booking.dbId))
          ? { col: 'id', val: booking.dbId }
          : { col: 'booking_code', val: booking.id };

      if (untouchedCourts.length === 0) {
        const updatedLabel =
          newTargetCourts.length === 1
            ? `${slotRange} · Court ${newTargetCourts[0]}`
            : `${slotRange} · Courts ${newTargetCourts.join(', ')}`;

        const { data: updatedRows, error } = await supabase
          .from('bookings')
          .update({
            time_slot: updatedLabel,
            booking_time: updatedLabel,
          })
          .eq(updateFilter.col, updateFilter.val)
          .select('id');

        if (error) throw error;
        if (!updatedRows || updatedRows.length === 0) {
          throw new Error(
            t('You do not have permission to update one of the bookings.')
          );
        }
      } else {
        const remainingLabel =
          untouchedCourts.length === 1
            ? `${slotRange} · Court ${untouchedCourts[0]}`
            : `${slotRange} · Courts ${untouchedCourts.join(', ')}`;

        const swappedLabel =
          newTargetCourts.length === 1
            ? `${slotRange} · Court ${newTargetCourts[0]}`
            : `${slotRange} · Courts ${newTargetCourts.join(', ')}`;

        const unitPrice =
          existingCourts.length > 0
            ? Number(booking.price || 0) / existingCourts.length
            : Number(booking.price || 0);
        const remainingPrice =
          Math.round(unitPrice * untouchedCourts.length * 100) / 100;
        const swappedPrice =
          Math.round(unitPrice * newTargetCourts.length * 100) / 100;

        const { data: updatedRows, error: updateErr } = await supabase
          .from('bookings')
          .update({
            time_slot: remainingLabel,
            booking_time: remainingLabel,
            court_count: untouchedCourts.length,
            price: remainingPrice,
            total_amount: remainingPrice,
          })
          .eq(updateFilter.col, updateFilter.val)
          .select('id');

        if (updateErr) throw updateErr;
        if (!updatedRows || updatedRows.length === 0) {
          throw new Error(
            t('You do not have permission to update one of the bookings.')
          );
        }

        const newCode = `MTN-${Math.random()
          .toString(36)
          .substring(2, 8)
          .toUpperCase()}`;
        const { error: insertErr } = await supabase.from('bookings').insert({
          booking_code: newCode,
          venue_id: selectedVenue.id,
          venue_name: selectedVenue.name,
          sport:
            booking.sport ||
            selectedMatrixSport ||
            venueSportOptions[0] ||
            'Badminton',
          booking_date: booking.date,
          booking_time: swappedLabel,
          time_slot: swappedLabel,
          court_count: newTargetCourts.length,
          price: swappedPrice,
          total_amount: swappedPrice,
          status: 'Confirmed',
          customer_name: booking.customerName?.trim() || getSavedBookerLabel(booking),
          ...(booking.customerPhone ? { customer_phone: booking.customerPhone } : {}),
          customer_email: booking.customerEmail || '',
          user_id: booking.userId || null,
        });

        if (insertErr) throw insertErr;
      }
    }
  };

  const handleDropOnCell = async (targetCourt: number, targetTime: string) => {
    setDragOverKey(null);
    if (!isSwapMode || !draggedCell || !selectedVenue) return;

    const source = draggedCell;
    setDraggedCell(null);

    if (source.court === targetCourt && source.time === targetTime) return;
    if (source.time !== targetTime) {
      alert(t('Drag and drop across courts within the same timeslot row (e.g. 13:00).'));
      return;
    }

    const targetBooking = bookedCellMap[`C${targetCourt}_${targetTime}`];
    const moves: {
      booking: DashboardBooking;
      fromCourt: number;
      toCourt: number;
      time: string;
    }[] = [
      {
        booking: source.booking,
        fromCourt: source.court,
        toCourt: targetCourt,
        time: targetTime,
      },
    ];

    if (targetBooking) {
      moves.push({
        booking: targetBooking,
        fromCourt: targetCourt,
        toCourt: source.court,
        time: targetTime,
      });
    }

    setIsSwapping(true);
    try {
      await applyCourtMoves(moves);
      setSelectedBookedCells([]);
      await fetchVenueBookings();
    } catch (err: any) {
      console.error('Error swapping courts via drag & drop:', err);
      alert(t('Could not swap courts: {error}', { error: tError(err) }));
    } finally {
      setIsSwapping(false);
    }
  };

  const handleCellClick = (courtNum: number, time: string) => {
    if (isSwapMode) return;

    const cellKey = `C${courtNum}_${time}`;
    const existingBooking = bookedCellMap[cellKey];

    if (existingBooking) {
      if (isBookingMode) {
        setIsBookingMode(false);
        setSelectedSlots([]);
      }
      setSelectedBookedCells((prev) => {
        const exists = prev.some((c) => c.key === cellKey);
        if (exists) {
          return prev.filter((c) => c.key !== cellKey);
        }
        return [
          ...prev,
          { key: cellKey, court: courtNum, time, booking: existingBooking },
        ];
      });
      return;
    }

    if (isBookingMode) {
      setSelectedSlots((prev) => {
        const exists = prev.some((s) => s.court === courtNum && s.time === time);
        if (exists) {
          return prev.filter((s) => !(s.court === courtNum && s.time === time));
        }
        return [...prev, { court: courtNum, time }];
      });
    }
  };

  const handleConfirmFrontDeskBooking = async () => {
    if (!selectedVenue || selectedSlots.length === 0) return;

    setIsSubmittingBooking(true);
    try {
      const guestName = walkInName.trim() || 'Walk-in Player';
      const guestPhone = walkInPhone.trim();
      const frontDeskEmail = user?.email || 'frontdesk@motion.app';
      const bookingSport =
        selectedMatrixSport || venueSportOptions[0] || 'Badminton';

      const results = await Promise.all(
        selectedSlots.map(async (slot) => {
          const res = await bookingService.createViaRPC({
            venueId: selectedVenue.id,
            venueName: selectedVenue.name,
            sport: bookingSport,
            date: selectedDate,
            timeSlot: `${toFullSlotLabel(slot.time)} · Court ${slot.court}`,
            courtCount: 1,
            totalPrice: sportHourlyRate,
            customerName: guestName,
            customerEmail: frontDeskEmail,
            totalCourts: Number(totalCourts),
          });

          const bookingRecord = Array.isArray(res.data) ? res.data[0] : res.data;
          if (res.success && guestPhone && bookingRecord) {
            if (bookingRecord.id) {
              await supabase
                .from('bookings')
                .update({ customer_phone: guestPhone })
                .eq('id', bookingRecord.id);
            } else if (bookingRecord.booking_code) {
              await supabase
                .from('bookings')
                .update({ customer_phone: guestPhone })
                .eq('booking_code', bookingRecord.booking_code);
            }
          }

          return res;
        })
      );

      const failed = results.find((r) => !r.success);
      if (failed) {
        throw new Error(failed.error || t('One or more slots failed to book.'));
      }

      await fetchVenueBookings();
      setSelectedSlots([]);
      setWalkInName('');
      setWalkInPhone('');
      setIsBookingMode(false);
    } catch (err: any) {
      console.error('Front-desk booking error:', err);
      alert(t('Failed to create booking: {error}', { error: tError(err) }));
    } finally {
      setIsSubmittingBooking(false);
    }
  };

  const handleCancelReservation = async (booking: DashboardBooking) => {
    const targetId = booking.dbId || booking.id;

    setVenueBookings((prev) =>
      prev.map((b) =>
        (b.dbId || b.id) === targetId ? { ...b, status: 'Cancelled' } : b
      )
    );

    const ok = await bookingService.cancel(targetId);
    if (!ok) {
      alert(
        t('Could not cancel booking in Supabase. Please make sure your bookings UPDATE policy allows venue owners to update bookings.')
      );
      await fetchVenueBookings();
      return;
    }

    void bookingService.sendEmails('cancelled-by-venue', [booking.id], language);
    if (onCancel) {
      onCancel(booking.id);
    }
  };

  const handleBulkCancelSelected = async () => {
    if (selectedBookedCells.length === 0) return;

    const uniqueBookings = Array.from(
      new Map(
        selectedBookedCells.map((c) => [c.booking.dbId || c.booking.id, c.booking])
      ).values()
    );

    setIsProcessingBookedAction(true);
    try {
      const targetIds = new Set(uniqueBookings.map((b) => b.dbId || b.id));

      setVenueBookings((prev) =>
        prev.map((b) =>
          targetIds.has(b.dbId || b.id) ? { ...b, status: 'Cancelled' } : b
        )
      );

      const results = await Promise.all(
        uniqueBookings.map((b) => bookingService.cancel(b.dbId || b.id))
      );

      void bookingService.sendEmails(
        'cancelled-by-venue',
        uniqueBookings.filter((_, i) => results[i]).map((b) => b.id),
        language
      );

      if (results.some((ok) => !ok)) {
        alert(
          t('One or more bookings could not be cancelled in Supabase. Check your bookings UPDATE policy.')
        );
      } else if (onCancel) {
        uniqueBookings.forEach((b) => onCancel(b.id));
      }

      setSelectedBookedCells([]);
      await fetchVenueBookings();
    } finally {
      setIsProcessingBookedAction(false);
    }
  };

  const handleMoveSelectedToCourt = async () => {
    if (selectedBookedCells.length === 0 || !selectedVenue) return;

    setIsProcessingBookedAction(true);
    try {
      const moves = selectedBookedCells.map((cell) => ({
        booking: cell.booking,
        fromCourt: cell.court,
        toCourt: targetMoveCourt,
        time: cell.time,
      }));
      await applyCourtMoves(moves);
      setSelectedBookedCells([]);
      await fetchVenueBookings();
    } catch (err: any) {
      console.error('Error moving bookings:', err);
      alert(t('Could not move booking: {error}', { error: tError(err) }));
    } finally {
      setIsProcessingBookedAction(false);
    }
  };

  const handleSaveConfig = async () => {
    if (!selectedVenue?.id) {
      alert(t('No venue selected to update.'));
      return;
    }

    setIsSaving(true);
    try {
      const existingConfigs: Record<string, SportConfig> = {
        ...((selectedVenue as any).sport_configs || {}),
      };
      const currentSportKey =
        selectedMatrixSport || venueSportOptions[0] || 'Badminton';

      venueSportOptions.forEach((s) => {
        if (!existingConfigs[s]) {
          existingConfigs[s] = {
            total_courts: Number(selectedVenue.total_courts ?? 1),
            price_per_hour: Number(
              selectedVenue.price_per_hour ?? selectedVenue.price ?? 0
            ),
            operating_hours: {
              open_time: openTime,
              close_time: closeTime,
              slot_duration_minutes: 60,
            },
          };
        }
      });

      existingConfigs[currentSportKey] = {
        total_courts: Number(totalCourts),
        price_per_hour: Number(sportHourlyRate),
        operating_hours: {
          open_time: openTime,
          close_time: closeTime,
          slot_duration_minutes: 60,
        },
      };

      const updatedSportsList = Array.from(
        new Set([...venueSportOptions, currentSportKey])
      );

      const totalAllSportCourts =
        Object.values(existingConfigs).reduce(
          (sum, cfg) => sum + Number(cfg?.total_courts || 0),
          0
        ) || Number(totalCourts);

      const matrixPayload = {
        total_courts: totalAllSportCourts,
        sports: updatedSportsList,
        sport_configs: existingConfigs,
        operating_hours: {
          open_time: openTime,
          close_time: closeTime,
          slot_duration_minutes: 60,
        },
      };

      const res = await partnerService.updateVenueMatrix(
        selectedVenue.id,
        matrixPayload
      );

      if (res.success) {
        const dbRecord = Array.isArray(res.data) ? res.data[0] : res.data;

        const mergedVenue: Venue = {
          ...selectedVenue,
          sport: updatedSportsList.join(', '),
          price:
            selectedVenue.price ??
            dbRecord?.price ??
            dbRecord?.price_per_hour ??
            sportHourlyRate,
          price_per_hour:
            selectedVenue.price_per_hour ??
            dbRecord?.price_per_hour ??
            sportHourlyRate,
          facilities: selectedVenue.facilities || [],
          slots: selectedVenue.slots || [],
          ...matrixPayload,
          ...(dbRecord || {}),
        };

        if (onVenueUpdate) {
          onVenueUpdate(mergedVenue);
        }
        setIsEditingConfig(false);
      } else {
        alert(t('Save error: {error}', { error: tError(res.error) }));
      }
    } catch (err: any) {
      console.error('Failed to update venue configuration:', err);
      alert(t('Save error: {error}', { error: tError(err) }));
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddSportToVenue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVenue?.id || !newSportName) return;

    setIsAddingSport(true);
    try {
      const formattedSport = formatSportLabel(newSportName);
      const existingConfigs: Record<string, SportConfig> = {
        ...((selectedVenue as any).sport_configs || {}),
      };

      venueSportOptions.forEach((s) => {
        if (!existingConfigs[s]) {
          existingConfigs[s] = {
            total_courts: Number(selectedVenue.total_courts ?? 1),
            price_per_hour: Number(
              selectedVenue.price_per_hour ?? selectedVenue.price ?? 0
            ),
            operating_hours: {
              open_time: openTime,
              close_time: closeTime,
              slot_duration_minutes: 60,
            },
          };
        }
      });

      existingConfigs[formattedSport] = {
        total_courts: Math.max(1, Number(newSportCourts)),
        price_per_hour: Math.max(0, Number(newSportRate)),
        operating_hours: {
          open_time: openTime,
          close_time: closeTime,
          slot_duration_minutes: 60,
        },
      };

      const updatedSportsList = Array.from(
        new Set([...venueSportOptions, formattedSport])
      );

      const totalAllSportCourts = Object.values(existingConfigs).reduce(
        (sum, cfg) => sum + Number(cfg?.total_courts || 0),
        0
      );

      const res = await partnerService.updateVenueMatrix(selectedVenue.id, {
        total_courts: totalAllSportCourts,
        sports: updatedSportsList,
        sport_configs: existingConfigs,
        operating_hours: {
          open_time: openTime,
          close_time: closeTime,
          slot_duration_minutes: 60,
        },
      });

      if (!res.success) {
        alert(t('Could not add sport: {error}', { error: tError(res.error) }));
        return;
      }

      const mergedVenue: Venue = {
        ...selectedVenue,
        sport: updatedSportsList.join(', '),
        total_courts: totalAllSportCourts,
        ...({ sports: updatedSportsList, sport_configs: existingConfigs } as any),
      };

      if (onVenueUpdate) {
        onVenueUpdate(mergedVenue);
      }

      setSelectedMatrixSport(formattedSport);
      setShowAddSportModal(false);
    } finally {
      setIsAddingSport(false);
    }
  };

  const remainingAddableSports = useMemo(() => {
    const existingUpper = new Set(
      venueSportOptions.map((s) => s.toUpperCase())
    );
    return ADDABLE_SPORTS.filter((s) => !existingUpper.has(s.toUpperCase()));
  }, [venueSportOptions]);

  const totalSelectedAmount = selectedSlots.length * sportHourlyRate;
  const openHourNum = parseInt(openTime.split(':')[0], 10);

  const selectedApplyVenue = useMemo(
    () => venues.find((v) => v.id === applyTargetVenueId) || null,
    [venues, applyTargetVenueId]
  );

  const applyVenueSports = useMemo(
    () => extractVenueSports(selectedApplyVenue),
    [selectedApplyVenue]
  );

  const matrixColumnSportLabel = getMatrixColumnSportLabel(selectedMatrixSport);

  return (
    <section className="mx-auto min-h-[85vh] max-w-6xl px-5 py-6 lg:px-8 lg:py-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-black/10 dark:border-white/10 pb-4">
        <p className="text-xs font-black uppercase tracking-[.2em] text-[#81971d] dark:text-[#d8ff3e]">
          {activeRole === 'venue'
            ? t('{name} Control Centre', { name: selectedVenue?.name || t('Venue') })
            : t('Coach Control Centre')}
        </p>

        <div className="flex flex-wrap items-center gap-3">
          {activeRole === 'venue' && ownedVenues.length > 1 && (
            <DashboardSelect
              value={selectedVenue?.id || ''}
              onChange={(nextVenueId) => {
                setSelectedVenueId(nextVenueId);
                setSelectedMatrixSport('');
                setIsEditingConfig(false);
                setIsBookingMode(false);
                setSelectedSlots([]);
                setSelectedBookedCells([]);
                resetSwapMode();
                setMasterVisibleCount(10);
              }}
              options={ownedVenues.map((v) => ({
                value: v.id,
                label: v.name,
              }))}
              align="right"
              className="min-w-[180px]"
              buttonClassName="rounded-xl border border-black/15 dark:border-white/10 bg-white dark:bg-[#16171A] px-3 py-2 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] hover:border-black/30 dark:hover:border-white/25"
            />
          )}

          {hasBothRoles ? (
            <div className="flex items-center rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#16171A] p-1">
              <button
                onClick={() => setActiveRole('venue')}
                className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-black transition ${
                  activeRole === 'venue'
                    ? 'bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310] shadow-sm'
                    : 'text-black/60 dark:text-[#F7F8F4]/70 hover:text-black dark:hover:text-[#F7F8F4]'
                }`}
              >
                <Building2 size={15} /> {t('Venue Owner')}
              </button>
              <button
                onClick={() => setActiveRole('coach')}
                className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-black transition ${
                  activeRole === 'coach'
                    ? 'bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310] shadow-sm'
                    : 'text-black/60 dark:text-[#F7F8F4]/70 hover:text-black dark:hover:text-[#F7F8F4]'
                }`}
              >
                <UserCheck size={15} /> {t('Coach Portal')}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-2xl bg-[#101310] dark:bg-[#d8ff3e] px-4 py-2 text-xs font-black text-[#d8ff3e] dark:text-[#101310] shadow-sm">
              {activeRole === 'coach' ? (
                <>
                  <UserCheck size={15} /> {t('Coach Portal')}
                </>
              ) : (
                <>
                  <Building2 size={15} /> {t('Venue Owner')}
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {activeRole === 'venue' &&
        (selectedVenue ? (
          <>
            {/* VENUE COVER PHOTO UPLOADER */}
            <div className="mt-5 rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-5 sm:p-6 shadow-sm">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="relative h-20 w-28 sm:h-24 sm:w-36 shrink-0 overflow-hidden rounded-2xl border border-black/10 dark:border-white/10 bg-[#141416]">
                    <img
                      src={resolveVenueImage(currentVenuePhotoUrl)}
                      alt={`${selectedVenue.name} cover`}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        if (!e.currentTarget.src.endsWith(DEFAULT_VENUE_IMAGE)) {
                          e.currentTarget.src = DEFAULT_VENUE_IMAGE;
                        }
                      }}
                      className="h-full w-full object-cover"
                    />
                    {isUploadingVenuePhoto && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/55">
                        <Loader2 size={20} className="animate-spin text-[#d8ff3e]" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-black tracking-tight text-[#101310] dark:text-[#F7F8F4]">
                      {t('Venue Cover Photo')}
                    </h2>
                    <p className="mt-0.5 text-xs text-black/55 dark:text-[#F7F8F4]/60">
                      {t('Shown on Explore cards and the booking modal. JPG, PNG, or WebP (max 5 MB).')}
                    </p>
                    {venuePhotoError && (
                      <p className="mt-1.5 text-xs font-bold text-red-600 dark:text-red-400">
                        {venuePhotoError}
                      </p>
                    )}
                    {venuePhotoSuccess && (
                      <p className="mt-1.5 text-xs font-bold text-[#5d7112] dark:text-[#d8ff3e]">
                        {venuePhotoSuccess}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <input
                    ref={venuePhotoInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleVenuePhotoUpload}
                    disabled={isUploadingVenuePhoto}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => venuePhotoInputRef.current?.click()}
                    disabled={isUploadingVenuePhoto}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#d8ff3e] px-4 py-2 text-xs font-extrabold text-[#101310] border border-black/15 dark:border-transparent transition hover:bg-[#cbf528] disabled:opacity-50"
                  >
                    {isUploadingVenuePhoto ? (
                      <>
                        <Loader2 size={14} className="animate-spin" />
                        {t('Uploading...')}
                      </>
                    ) : (
                      <>
                        <Camera size={14} />
                        {currentVenuePhotoUrl ? t('Replace Photo') : t('Upload Photo')}
                      </>
                    )}
                  </button>

                  {currentVenuePhotoUrl && (
                    <button
                      type="button"
                      onClick={handleRemoveVenuePhoto}
                      disabled={isUploadingVenuePhoto}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-black/15 dark:border-white/15 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3.5 py-2 text-xs font-extrabold text-black/70 dark:text-[#F7F8F4]/80 transition hover:border-red-400 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-50"
                    >
                      <Trash2 size={14} />
                      {t('Remove')}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {selectedVenue && (
              <CancelRequestsPanel
                venueId={String(selectedVenue.id)}
                onApproved={fetchVenueBookings}
              />
            )}

            {/* COMPACT COURT & TIMESLOT MATRIX */}
            <div className="mt-5 rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-5 sm:p-6 shadow-sm">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between border-b border-black/10 dark:border-white/10 pb-4">
                <div>
                  <h2 className="text-xl font-black tracking-tight text-[#101310] dark:text-[#F7F8F4]">
                    {t('Court & Timeslot Matrix')}
                  </h2>
                  <p className="mt-0.5 text-xs text-black/50 dark:text-[#F7F8F4]/60">
                    {isSwapMode
                      ? t('Swapping Mode Active ({sport}): Drag any red booked slot and drop it onto another court in the same hour to swap or move.', { sport: tData(selectedMatrixSport) })
                      : isBookingMode
                      ? t('Select one or more open white {sport} slots below, then confirm to book.', { sport: tData(selectedMatrixSport) })
                      : t('Showing {sport} ({courts} · {rate}) — click red slots to select, move, or cancel.', { sport: tData(selectedMatrixSport), courts: totalCourts === 1 ? t('1 court') : t('{n} courts', { n: totalCourts }), rate: t('{price}/hr', { price: money(sportHourlyRate) }) })}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="flex items-center gap-2 rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-1.5 text-xs font-bold text-[#101310] dark:text-[#F7F8F4]">
                    <Calendar size={15} />
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => {
                        setSelectedDate(e.target.value);
                        setSelectedSlots([]);
                        setSelectedBookedCells([]);
                        resetSwapMode();
                      }}
                      className="bg-transparent outline-none"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      if (isEditingConfig) setIsEditingConfig(false);
                      resetSwapMode();
                      setSelectedBookedCells([]);
                      setIsBookingMode((prev) => {
                        if (prev) setSelectedSlots([]);
                        return !prev;
                      });
                    }}
                    className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                      isBookingMode
                        ? 'bg-red-500 text-white hover:bg-red-600'
                        : 'bg-[#d8ff3e] text-[#101310] border border-black/15 dark:border-transparent hover:bg-[#cbf528]'
                    }`}
                  >
                    {isBookingMode ? (
                      <>
                        <X size={14} /> {t('Cancel Selection')}
                      </>
                    ) : (
                      <>
                        <PlusCircle size={14} /> {t('Book Court')}
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (isEditingConfig) setIsEditingConfig(false);
                      if (isBookingMode) {
                        setIsBookingMode(false);
                        setSelectedSlots([]);
                      }
                      setSelectedBookedCells([]);
                      if (isSwapMode) {
                        resetSwapMode();
                      } else {
                        setIsSwapMode(true);
                      }
                    }}
                    className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                      isSwapMode
                        ? 'bg-amber-500 text-[#101310] border border-black/20 hover:bg-amber-400'
                        : 'border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] text-[#101310] dark:text-[#F7F8F4] hover:bg-[#eef7cf] dark:hover:bg-white/10'
                    }`}
                  >
                    {isSwapMode ? (
                      <>
                        <Check size={14} /> {t('Done Swapping')}
                      </>
                    ) : (
                      <>
                        <ArrowRightLeft size={14} /> {t('Swap Courts')}
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (isBookingMode) {
                        setIsBookingMode(false);
                        setSelectedSlots([]);
                      }
                      resetSwapMode();
                      setSelectedBookedCells([]);
                      if (isEditingConfig) {
                        handleSaveConfig();
                      } else {
                        setIsEditingConfig(true);
                      }
                    }}
                    disabled={isSaving}
                    className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                      isEditingConfig
                        ? 'bg-[#d8ff3e] text-[#101310] border border-black/20 hover:bg-[#cbf528]'
                        : 'bg-[#101310] dark:bg-[#0B0B0C] dark:border dark:border-white/10 text-white dark:text-[#F7F8F4] hover:bg-black/80 dark:hover:bg-white/10'
                    }`}
                  >
                    {isSaving ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : isEditingConfig ? (
                      <>
                        <Check size={14} /> {t('Save Config')}
                      </>
                    ) : (
                      <>
                        <Edit2 size={14} /> {t('Edit Settings')}
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* SPORT SWITCHER BAR */}
              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {venueSportOptions.map((sport) => {
                    const isSelected =
                      sport.toUpperCase() === selectedMatrixSport.toUpperCase();
                    return (
                      <button
                        key={sport}
                        type="button"
                        onClick={() => {
                          setSelectedMatrixSport(sport);
                          setSelectedSlots([]);
                          setSelectedBookedCells([]);
                          setIsEditingConfig(false);
                          resetSwapMode();
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-black transition ${
                          isSelected
                            ? 'border-[#101310] dark:border-[#d8ff3e] bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310] shadow-xs'
                            : 'border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] text-black/65 dark:text-[#F7F8F4]/70 hover:border-black/35 dark:hover:border-white/25'
                        }`}
                      >
                        <Trophy size={13} />
                        {tData(sport)}
                      </button>
                    );
                  })}

                  {remainingAddableSports.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setNewSportName(remainingAddableSports[0]);
                        setNewSportCourts(2);
                        setNewSportRate(sportHourlyRate || 350);
                        setShowAddSportModal((prev) => !prev);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-dashed border-black/25 dark:border-white/20 px-3 py-1.5 text-xs font-extrabold text-black/60 dark:text-[#F7F8F4]/70 transition hover:border-black dark:hover:border-[#d8ff3e] hover:text-[#101310] dark:hover:text-[#d8ff3e]"
                    >
                      <Plus size={13} /> {t('Add Sport')}
                    </button>
                  )}
                </div>
              </div>

              {/* INLINE ADD SPORT PANEL */}
              {showAddSportModal && remainingAddableSports.length > 0 && (
                <form
                  onSubmit={handleAddSportToVenue}
                  className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl border border-[#81971d]/40 dark:border-[#d8ff3e]/30 bg-[#f0f7db] dark:bg-[#d8ff3e]/10 p-3 text-xs"
                >
                  <span className="font-black text-[#101310] dark:text-[#F7F8F4]">
                    {t('Add Sport:')}
                  </span>

                  <DashboardSelect
                    value={newSportName}
                    onChange={setNewSportName}
                    options={remainingAddableSports.map((s) => ({
                      value: s,
                      label: tData(s),
                    }))}
                    className="min-w-[140px]"
                    buttonClassName="rounded-lg border border-black/15 dark:border-white/15 bg-white dark:bg-[#0B0B0C] px-2.5 py-1.5 font-extrabold text-[#101310] dark:text-[#F7F8F4] hover:border-black/30 dark:hover:border-white/30"
                  />

                  <label className="flex items-center gap-1.5 font-bold text-[#101310] dark:text-[#F7F8F4]">
                    <span>{t('Courts:')}</span>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={newSportCourts}
                      onChange={(e) =>
                        setNewSportCourts(Math.max(1, Number(e.target.value)))
                      }
                      className="w-16 rounded-lg border border-black/15 dark:border-white/15 bg-white dark:bg-[#0B0B0C] px-2 py-1 text-center font-extrabold outline-none"
                    />
                  </label>

                  <label className="flex items-center gap-1.5 font-bold text-[#101310] dark:text-[#F7F8F4]">
                    <span>{t('Rate (฿/hr):')}</span>
                    <input
                      type="number"
                      min={0}
                      value={newSportRate}
                      onChange={(e) =>
                        setNewSportRate(Math.max(0, Number(e.target.value)))
                      }
                      className="w-20 rounded-lg border border-black/15 dark:border-white/15 bg-white dark:bg-[#0B0B0C] px-2 py-1 text-center font-extrabold outline-none"
                    />
                  </label>

                  <div className="ml-auto flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddSportModal(false)}
                      className="rounded-lg border border-black/15 dark:border-white/15 bg-white dark:bg-[#0B0B0C] px-3 py-1.5 font-bold"
                    >
                      {t('Cancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={isAddingSport}
                      className="rounded-lg bg-[#101310] dark:bg-[#d8ff3e] px-3.5 py-1.5 font-black text-[#d8ff3e] dark:text-[#101310] disabled:opacity-50"
                    >
                      {isAddingSport ? t('Adding...') : t('Save Sport')}
                    </button>
                  </div>
                </form>
              )}

              {/* DRAG & DROP SWAPPING MODE BANNER */}
              {isSwapMode && (
                <div className="mt-3 flex flex-col gap-2 rounded-2xl border border-amber-300 dark:border-amber-500/40 bg-amber-50/90 dark:bg-amber-500/15 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2 font-bold text-black/80 dark:text-amber-200">
                    <GripVertical size={15} className="shrink-0 text-amber-700 dark:text-amber-400" />
                    <span>
                      {isSwapping
                        ? t('Updating court assignment in Supabase...')
                        : draggedCell
                        ? t('Dragging {name} from Court {court} ({time}) — drop onto any court at {time}', { name: tData(getMatrixBookerLabel(draggedCell.booking)), court: draggedCell.court, time: draggedCell.time })
                        : t('Drag any booked red cell left or right and drop it onto another court in the same hour to swap or move.')}
                    </span>
                  </div>

                  {isSwapping && (
                    <span className="flex items-center gap-1.5 font-black text-amber-800 dark:text-amber-300">
                      <Loader2 size={14} className="animate-spin" /> {t('Swapping...')}
                    </span>
                  )}
                </div>
              )}

              {/* SELECTED BOOKED SLOTS ACTION BAR */}
              {!isSwapMode && selectedBookedCells.length > 0 && (
                <div className="mt-3 flex flex-col gap-3 rounded-2xl border border-red-200 dark:border-red-500/30 bg-red-50/80 dark:bg-red-500/10 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5 text-xs">
                    <span className="rounded-lg bg-red-600 px-2.5 py-1 font-black text-white">
                      {selectedBookedCells.length === 1 ? t('1 Booked Slot Selected') : t('{n} Booked Slots Selected', { n: selectedBookedCells.length })}
                    </span>
                    <span className="line-clamp-2 font-semibold text-black/70 dark:text-[#F7F8F4]/80">
                      {Array.from(
                        new Set(
                          selectedBookedCells.map((c) => {
                            const name = tData(getMatrixBookerLabel(c.booking));
                            return c.booking.customerPhone
                              ? `${name} (${c.booking.customerPhone})`
                              : name;
                          })
                        )
                      ).join(', ')}
                    </span>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5 rounded-xl border border-black/15 dark:border-white/10 bg-white dark:bg-[#0B0B0C] px-2.5 py-1 text-xs font-bold">
                      <ArrowRightLeft size={13} className="text-black/50 dark:text-[#F7F8F4]/50" />
                      <span className="text-black/60 dark:text-[#F7F8F4]/60">{t('Move to:')}</span>
                      <DashboardSelect
                        value={String(targetMoveCourt)}
                        disabled={
                          isProcessingBookedAction || validMoveCourts.length === 0
                        }
                        onChange={(val) => setTargetMoveCourt(Number(val))}
                        options={Array.from({ length: totalCourts }).map((_, idx) => {
                          const cNum = idx + 1;
                          const canMoveHere = validMoveCourts.includes(cNum);
                          return {
                            value: String(cNum),
                            label: `${t('Court {n}', { n: cNum })}${!canMoveHere ? ` ${t('(Occupied)')}` : ''}`,
                            disabled: !canMoveHere,
                          };
                        })}
                        align="right"
                        className="min-w-[100px]"
                        buttonClassName="bg-transparent py-0.5 font-extrabold text-[#101310] dark:text-[#F7F8F4]"
                      />
                      <button
                        type="button"
                        disabled={
                          isProcessingBookedAction ||
                          validMoveCourts.length === 0 ||
                          selectedBookedCells.every(
                            (c) => c.court === targetMoveCourt
                          )
                        }
                        onClick={handleMoveSelectedToCourt}
                        className="ml-1 rounded-lg bg-[#101310] dark:bg-[#d8ff3e] px-3 py-1 text-[11px] font-black text-[#d8ff3e] dark:text-[#101310] transition hover:bg-black/85 dark:hover:bg-[#c9f02e] disabled:opacity-40"
                      >
                        {isProcessingBookedAction ? t('Moving...') : t('Move')}
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={isProcessingBookedAction}
                      onClick={handleBulkCancelSelected}
                      className="flex items-center gap-1 rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-black text-white transition hover:bg-red-700 disabled:opacity-40"
                    >
                      {isProcessingBookedAction ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <XCircle size={13} />
                      )}
                      {t('Cancel Selected ({n})', { n: selectedBookedCells.length })}
                    </button>

                    <button
                      type="button"
                      disabled={isProcessingBookedAction}
                      onClick={() => setSelectedBookedCells([])}
                      className="rounded-xl border border-black/15 dark:border-white/10 bg-white dark:bg-[#0B0B0C] px-2.5 py-1.5 text-xs font-bold text-black/60 dark:text-[#F7F8F4]/70 hover:text-black dark:hover:text-[#F7F8F4]"
                    >
                      {t('Clear')}
                    </button>
                  </div>
                </div>
              )}

              {/* FRONT-DESK BOOKING CHECKOUT BAR */}
              {isBookingMode && (
                <div className="mt-3 flex flex-col gap-3 rounded-2xl border border-[#81971d]/40 dark:border-[#d8ff3e]/30 bg-[#f0f7db] dark:bg-[#d8ff3e]/10 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="rounded-lg bg-[#101310] dark:bg-[#d8ff3e] px-2.5 py-1 font-black text-[#d8ff3e] dark:text-[#101310]">
                      {selectedSlots.length === 1 ? t('1 {sport} Slot Selected', { sport: tData(selectedMatrixSport) }) : t('{n} {sport} Slots Selected', { n: selectedSlots.length, sport: tData(selectedMatrixSport) })}
                    </span>
                    <span className="font-extrabold text-[#101310] dark:text-[#F7F8F4]">
                      {t('Total: {price}', { price: money(totalSelectedAmount) })}
                    </span>
                    <input
                      type="text"
                      value={walkInName}
                      onChange={(e) => setWalkInName(e.target.value)}
                      placeholder={t('Player name (optional)')}
                      className="rounded-lg border border-black/15 dark:border-white/10 bg-white dark:bg-[#0B0B0C] px-3 py-1.5 text-xs font-medium text-[#101310] dark:text-[#F7F8F4] outline-none w-44"
                    />
                    <input
                      type="tel"
                      value={walkInPhone}
                      onChange={(e) => setWalkInPhone(e.target.value)}
                      placeholder={t('Phone number (optional)')}
                      className="rounded-lg border border-black/15 dark:border-white/10 bg-white dark:bg-[#0B0B0C] px-3 py-1.5 text-xs font-medium text-[#101310] dark:text-[#F7F8F4] outline-none w-44"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={selectedSlots.length === 0 || isSubmittingBooking}
                    onClick={handleConfirmFrontDeskBooking}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-[#101310] dark:bg-[#d8ff3e] px-5 py-2 text-xs font-black text-[#d8ff3e] dark:text-[#101310] transition hover:bg-black/85 dark:hover:bg-[#c9f02e] disabled:opacity-40"
                  >
                    {isSubmittingBooking ? (
                      <>
                        <Loader2 size={14} className="animate-spin" /> {t('Booking...')}
                      </>
                    ) : (
                      <>
                        <Check size={14} /> {t('Confirm & Book ({n})', { n: selectedSlots.length })}
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* COURTS, RATE & HOURS CONFIG BAR */}
              {!isBookingMode && !isSwapMode && selectedBookedCells.length === 0 && (
                <div
                  className={`mt-3 flex flex-wrap items-center gap-6 rounded-xl px-3 py-2 text-xs font-bold transition ${
                    isEditingConfig
                      ? 'bg-[#f0f7db] dark:bg-[#d8ff3e]/10 border border-[#d0e588] dark:border-[#d8ff3e]/30'
                      : 'bg-[#f7f8f4] dark:bg-[#0B0B0C]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Sliders size={14} className="text-black/50 dark:text-[#F7F8F4]/50" />
                    <span>{t('{sport} Courts:', { sport: tData(selectedMatrixSport) })}</span>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      disabled={!isEditingConfig}
                      value={totalCourts}
                      onChange={(e) =>
                        setTotalCourts(Math.max(1, Number(e.target.value)))
                      }
                      className={`w-14 rounded-lg border px-2 py-0.5 text-center font-extrabold outline-none opacity-100 ${
                        isEditingConfig
                          ? 'bg-white dark:bg-[#1C1C20] border-black/30 dark:border-white/25 text-[#0B0B0C] dark:text-white ring-2 ring-[#81971d]/40 dark:ring-[#FF5A36]/40'
                          : 'bg-[#f2f4ed] dark:bg-[#25252B] border-black/10 dark:border-white/15 text-[#0B0B0C] dark:text-white cursor-not-allowed'
                      }`}
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <DollarSign size={14} className="text-black/50 dark:text-[#F7F8F4]/50" />
                    <span>{t('Rate (฿/hr):')}</span>
                    <input
                      type="number"
                      min={0}
                      disabled={!isEditingConfig}
                      value={sportHourlyRate}
                      onChange={(e) =>
                        setSportHourlyRate(Math.max(0, Number(e.target.value)))
                      }
                      className={`w-20 rounded-lg border px-2 py-0.5 text-center font-extrabold outline-none opacity-100 ${
                        isEditingConfig
                          ? 'bg-white dark:bg-[#1C1C20] border-black/30 dark:border-white/25 text-[#0B0B0C] dark:text-white ring-2 ring-[#81971d]/40 dark:ring-[#FF5A36]/40'
                          : 'bg-[#f2f4ed] dark:bg-[#25252B] border-black/10 dark:border-white/15 text-[#0B0B0C] dark:text-white cursor-not-allowed'
                      }`}
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <Clock size={14} className="text-black/50 dark:text-[#F7F8F4]/50" />
                    <span>{t('Operating Hours:')}</span>
                    <DashboardSelect
                      disabled={!isEditingConfig}
                      value={openTime}
                      onChange={handleOpenTimeChange}
                      options={DEFAULT_HOURS.map((h) => ({ value: h, label: h }))}
                      className="min-w-[82px]"
                      buttonClassName={`rounded-lg border px-2.5 py-0.5 font-extrabold opacity-100 ${
                        isEditingConfig
                          ? 'bg-white dark:bg-[#1C1C20] border-black/30 dark:border-white/25 text-[#0B0B0C] dark:text-white'
                          : 'bg-[#f2f4ed] dark:bg-[#25252B] border-black/10 dark:border-white/15 text-[#0B0B0C] dark:text-white'
                      }`}
                    />
                    <span>{t('to')}</span>
                    <DashboardSelect
                      disabled={!isEditingConfig}
                      value={closeTime}
                      onChange={setCloseTime}
                      options={DEFAULT_HOURS.map((h) => {
                        const hNum = parseInt(h.split(':')[0], 10);
                        const isInvalidClose = h !== '00:00' && hNum <= openHourNum;
                        return { value: h, label: h, disabled: isInvalidClose };
                      })}
                      className="min-w-[82px]"
                      buttonClassName={`rounded-lg border px-2.5 py-0.5 font-extrabold opacity-100 ${
                        isEditingConfig
                          ? 'bg-white dark:bg-[#1C1C20] border-black/30 dark:border-white/25 text-[#0B0B0C] dark:text-white'
                          : 'bg-[#f2f4ed] dark:bg-[#25252B] border-black/10 dark:border-white/15 text-[#0B0B0C] dark:text-white'
                      }`}
                    />
                  </div>
                </div>
              )}

              {/* MATRIX TABLE */}
              <div className="mt-4 overflow-x-auto rounded-xl border border-[#d9ddd3] dark:border-white/15">
                <div className="min-w-[600px]">
                  {/* Header Row */}
                  <div
                    className="grid gap-px bg-white/20 text-white text-[11px] font-black uppercase"
                    style={{
                      gridTemplateColumns: `96px repeat(${totalCourts}, minmax(0, 1fr))`,
                    }}
                  >
                    <div className="bg-[#101310] px-3 py-2 flex items-center">
                      {t('Time')}
                    </div>
                    {Array.from({ length: totalCourts }).map((_, i) => (
                      <div
                        key={i}
                        className="bg-[#101310] px-2 py-2 text-center whitespace-nowrap"
                      >
                        {tData(matrixColumnSportLabel)} {i + 1}
                      </div>
                    ))}
                  </div>

                  {/* Body Grid */}
                  <div
                    className="relative grid gap-px bg-[#d9ddd3] dark:bg-white/15 text-xs"
                    style={{
                      gridTemplateRows: `repeat(${activeHours.length}, auto)`,
                      gridTemplateColumns: `96px repeat(${totalCourts}, minmax(0, 1fr))`,
                    }}
                  >
                    {activeHours.map((time) => (
                      <>
                        <div
                          key={`time-${time}`}
                          className="flex items-center px-3 py-1 font-extrabold bg-[#f7f8f4] dark:bg-[#0B0B0C] text-[#101310] dark:text-[#F7F8F4]"
                        >
                          {time}
                        </div>

                        {Array.from({ length: totalCourts }).map((_, i) => {
                          const courtNum = i + 1;
                          const cellKey = `C${courtNum}_${time}`;
                          const booking = bookedCellMap[cellKey];
                          const isBooked = Boolean(booking);
                          const cluster = isBooked
                            ? bookingClusterMeta[cellKey]
                            : undefined;

                          const isBookedSelected = selectedBookedCells.some(
                            (c) => c.key === cellKey
                          );
                          const isBeingDragged = draggedCell?.key === cellKey;
                          const isValidDropTarget =
                            isSwapMode &&
                            Boolean(draggedCell) &&
                            draggedCell?.time === time &&
                            draggedCell?.key !== cellKey;
                          const isDragOverTarget =
                            isValidDropTarget && dragOverKey === cellKey;
                          const isOpenSelected = selectedSlots.some(
                            (s) => s.court === courtNum && s.time === time
                          );
                          const guestName = booking
                            ? tData(getMatrixBookerLabel(booking))
                            : t('Walk-in');
                          const guestTooltip = booking?.customerPhone
                            ? `${guestName} · ${booking.customerPhone}`
                            : guestName;

                          const bookingPerimeterClasses = cluster
                            ? [
                                cluster.topEdge
                                  ? 'border-t-2 border-t-[#101310] dark:border-t-[#F7F8F4]'
                                  : '-mt-0.5 !h-[34px]',
                                cluster.bottomEdge
                                  ? 'border-b-2 border-b-[#101310] dark:border-b-[#F7F8F4]'
                                  : '',
                                cluster.leftEdge
                                  ? 'border-l-2 border-l-[#101310] dark:border-l-[#F7F8F4]'
                                  : '',
                                cluster.rightEdge
                                  ? 'border-r-2 border-r-[#101310] dark:border-r-[#F7F8F4]'
                                  : '-mr-0.5 !w-[calc(100%+2px)]',
                              ]
                                .filter(Boolean)
                                .join(' ')
                            : '';

                          return (
                            <div
                              key={cellKey}
                              onDragOver={(e) => {
                                if (isValidDropTarget) {
                                  e.preventDefault();
                                  if (dragOverKey !== cellKey) {
                                    setDragOverKey(cellKey);
                                  }
                                }
                              }}
                              onDragLeave={() => {
                                if (dragOverKey === cellKey) {
                                  setDragOverKey(null);
                                }
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                handleDropOnCell(courtNum, time);
                              }}
                              className="relative min-h-[32px] bg-white dark:bg-[#16171A]"
                            >
                              <button
                                type="button"
                                draggable={isSwapMode && isBooked && !isSwapping}
                                onDragStart={() => {
                                  if (isSwapMode && isBooked && booking) {
                                    setDraggedCell({
                                      key: cellKey,
                                      court: courtNum,
                                      time,
                                      booking,
                                    });
                                  }
                                }}
                                onDragEnd={() => {
                                  setDraggedCell(null);
                                  setDragOverKey(null);
                                }}
                                onClick={() => handleCellClick(courtNum, time)}
                                title={
                                  isSwapMode
                                    ? isBooked
                                      ? t('Drag {name} (Court {court}) to swap or move', { name: guestTooltip, court: courtNum })
                                      : isValidDropTarget
                                      ? t('Drop here to move to Court {court}', { court: courtNum })
                                      : t('Available')
                                    : isBooked
                                    ? isBookedSelected
                                      ? t('Selected ({name}) — click to unselect', { name: guestTooltip })
                                      : t('Booked ({name}) — click to select', { name: guestTooltip })
                                    : isBookingMode
                                    ? isOpenSelected
                                      ? t('Selected — click to unselect')
                                      : t('Click to select slot')
                                    : t('Available (click "Book Court" to book)')
                                }
                                className={`relative flex h-8 w-full items-center justify-center overflow-visible text-[11px] font-black transition-colors ${bookingPerimeterClasses} ${
                                  isBooked
                                    ? isBeingDragged
                                      ? 'bg-red-800 text-[#d8ff3e] opacity-60 cursor-grabbing'
                                      : isDragOverTarget
                                      ? 'bg-amber-400 text-[#101310]'
                                      : isSwapMode
                                      ? 'bg-red-500 text-white hover:bg-red-600 cursor-grab active:cursor-grabbing'
                                      : isBookedSelected
                                      ? 'bg-red-700 text-white cursor-pointer'
                                      : 'bg-red-500 text-white hover:bg-red-600 cursor-pointer'
                                    : isDragOverTarget
                                    ? 'bg-[#d8ff3e] text-[#101310] ring-2 ring-inset ring-black dark:ring-white'
                                    : isValidDropTarget
                                    ? 'bg-amber-50/70 dark:bg-amber-500/20'
                                    : isOpenSelected
                                    ? 'bg-[#d8ff3e] text-[#101310] ring-1 ring-inset ring-black/40 cursor-pointer'
                                    : isBookingMode
                                    ? 'bg-white dark:bg-[#16171A] hover:bg-[#eef7cf] dark:hover:bg-[#d8ff3e]/20 cursor-pointer'
                                    : 'bg-white dark:bg-[#16171A] cursor-default'
                                }`}
                              >
                                {isDragOverTarget ? (
                                  '⇄'
                                ) : isSwapMode && isBooked ? (
                                  <GripVertical
                                    size={10}
                                    className="absolute right-0.5 top-0.5 opacity-70"
                                  />
                                ) : isBookedSelected ? (
                                  <span className="absolute right-1 top-0.5 text-[9px] font-black text-[#d8ff3e]">
                                    ✓
                                  </span>
                                ) : (
                                  isOpenSelected && '✓'
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </>
                    ))}

                    {/* Names sit above the cells. Absolute, so they take no grid space. */}
                    {bookingLabels
                      .filter(
                        (l) =>
                          !dragOverKey ||
                          !activeHours
                            .slice(l.row, l.row + l.rows)
                            .some((time) =>
                              Array.from({ length: l.courts }).some(
                                (_, i) => dragOverKey === `C${l.court + i}_${time}`
                              )
                            )
                      )
                      .map((l) => (
                        <div
                          key={`label-${l.row}-${l.court}`}
                          style={{
                            // Column 1 is the time
                            gridColumn: `${l.court + 1} / span ${l.courts}`,
                            gridRow: `${l.row + 1} / span ${l.rows}`,
                          }}
                          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center overflow-hidden px-2.5"
                        >
                          <span className="line-clamp-2 text-center text-[11px] font-black leading-tight text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)] [overflow-wrap:anywhere]">
                            {l.text === '…' ? '' : tData(l.text)}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            </div>

            {/* COLLAPSIBLE VENUE STATISTICS */}
            <div className="mt-5">
              <button
                type="button"
                onClick={() => setShowVenueStats((prev) => !prev)}
                className="flex w-full items-center justify-between rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] px-6 py-4 text-left shadow-sm transition hover:border-black/25 dark:hover:border-white/25"
              >
                <div className="flex items-center gap-3">
                  <div className="grid h-9 w-9 place-items-center rounded-xl bg-[#eef7cf] dark:bg-[#d8ff3e]/15 text-[#586c12] dark:text-[#d8ff3e]">
                    <BarChart3 size={18} />
                  </div>
                  <div>
                    <p className="text-sm font-black text-[#101310] dark:text-[#F7F8F4]">
                      {showVenueStats
                        ? t('Hide Venue Statistics')
                        : t('View More Venue Statistics')}
                    </p>
                    <p className="text-xs text-black/50 dark:text-[#F7F8F4]/60">
                      {t('Revenue, bookings breakdown, cancellations & court utilization')}
                    </p>
                  </div>
                </div>
                {showVenueStats ? (
                  <ChevronUp size={18} className="text-black/60 dark:text-[#F7F8F4]/60" />
                ) : (
                  <ChevronDown size={18} className="text-black/60 dark:text-[#F7F8F4]/60" />
                )}
              </button>

              {showVenueStats && (
                <div
                  className={`mt-4 grid grid-cols-2 gap-4 ${
                    isSuperAdmin ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
                  }`}
                >
                  <div className="rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-6 shadow-sm">
                    <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
                      <span>{t('TOTAL REVENUE')}</span>
                      <DollarSign size={18} className="text-[#81971d] dark:text-[#d8ff3e]" />
                    </div>
                    <p className="mt-2 text-3xl font-black text-[#101310] dark:text-[#F7F8F4]">
                      {money(stats.revenue)}
                    </p>
                  </div>

                  <div className="rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-6 shadow-sm">
                    <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
                      <span>{t('ACTIVE BOOKINGS')}</span>
                      <CheckCircle2 size={18} className="text-green-600 dark:text-green-400" />
                    </div>
                    <p className="mt-2 text-3xl font-black text-[#101310] dark:text-[#F7F8F4]">
                      {stats.activeCount}
                    </p>
                  </div>

                  <div className="rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-6 shadow-sm">
                    <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
                      <span>{t('CANCELLATIONS')}</span>
                      <XCircle size={18} className="text-red-500 dark:text-red-400" />
                    </div>
                    <p className="mt-2 text-3xl font-black text-[#101310] dark:text-[#F7F8F4]">
                      {stats.cancelCount}
                    </p>
                  </div>

                  <div className="rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-6 shadow-sm">
                    <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
                      <span>{t('UTILIZATION ({date})', { date: tDate(selectedDate) })}</span>
                      <TrendingUp size={18} className="text-[#81971d] dark:text-[#d8ff3e]" />
                    </div>
                    <p className="mt-2 text-3xl font-black text-[#101310] dark:text-[#F7F8F4]">
                      {stats.occupancyRate}%
                    </p>
                  </div>

                  {isSuperAdmin && (
                    <div className="rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-6 shadow-sm">
                      <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
                        <span>{t('VENUES LISTED')}</span>
                        <Building2 size={18} className="text-black/50 dark:text-[#F7F8F4]/50" />
                      </div>
                      <p className="mt-2 text-3xl font-black text-[#101310] dark:text-[#F7F8F4]">
                        {stats.listings}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* VENUE COACH ROSTER & REQUESTS */}
            <div className="mt-6 rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-6 sm:p-8 shadow-sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-xl font-black tracking-tight text-[#101310] dark:text-[#F7F8F4]">
                    {t('Venue Coaches & Invites')}
                  </h2>
                  <p className="mt-0.5 text-xs text-black/50 dark:text-[#F7F8F4]/60">
                    {t('Search certified coaches by username / nickname or User ID, assign the sport they coach at {name}, or review incoming requests.', { name: selectedVenue.name })}
                  </p>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-bold text-black/70 dark:text-[#F7F8F4]/80 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={(selectedVenue as any).show_affiliated_coaches !== false}
                    onChange={async (e) => {
                      const nextVal = e.target.checked;
                      await partnerService.updateVenueDetails(selectedVenue.id, {
                        show_affiliated_coaches: nextVal,
                      });
                      onVenueUpdate?.({
                        ...selectedVenue,
                        ...({ show_affiliated_coaches: nextVal } as any),
                      });
                    }}
                    className="h-4 w-4 accent-[#81971d]"
                  />
                  {t('Display affiliated coaches on venue listing (coming soon)')}
                </label>
              </div>

              {/* Search & invite a certified coach by Username / Nickname or User ID */}
              <form
                onSubmit={handleVenueAddCoach}
                className="mt-4 flex flex-wrap items-center gap-2.5 rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-3 text-xs"
              >
                <div
                  ref={coachSearchContainerRef}
                  className="relative flex-1 min-w-[260px]"
                >
                  {selectedCoachCandidate ? (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-[#81971d]/50 dark:border-[#d8ff3e]/40 bg-white dark:bg-[#16171A] px-3 py-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="h-6 w-6 shrink-0 overflow-hidden rounded-full bg-[#9E9E9E]">
                          {selectedCoachCandidate.avatar_url ? (
                            <img
                              src={selectedCoachCandidate.avatar_url}
                              alt={selectedCoachCandidate.display_name}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <DefaultAvatar />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-black text-[#101310] dark:text-[#F7F8F4]">
                            {selectedCoachCandidate.display_name}{' '}
                            {selectedCoachCandidate.full_name &&
                              selectedCoachCandidate.full_name !==
                                selectedCoachCandidate.display_name && (
                                <span className="font-normal text-black/50 dark:text-[#F7F8F4]/55">
                                  ({selectedCoachCandidate.full_name})
                                </span>
                              )}
                          </p>
                          <p className="truncate font-mono text-[10px] text-black/45 dark:text-[#F7F8F4]/50">
                            {t('ID:')} {selectedCoachCandidate.coach_user_id}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCoachCandidate(null);
                          setCoachSearchQuery('');
                          setCoachDropdownOpen(true);
                        }}
                        title={t('Clear selected coach')}
                        className="rounded-lg p-1 text-black/45 hover:text-black dark:text-white/50 dark:hover:text-white"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ) : (
                    <div className="relative flex items-center">
                      <Search
                        size={14}
                        className="pointer-events-none absolute left-3 text-black/40 dark:text-[#F7F8F4]/45"
                      />
                      <input
                        type="text"
                        value={coachSearchQuery}
                        onFocus={() => setCoachDropdownOpen(true)}
                        onChange={(e) => {
                          setCoachSearchQuery(e.target.value);
                          setCoachDropdownOpen(true);
                        }}
                        placeholder={t('Search coach by username, nickname, or User ID...')}
                        className="w-full rounded-xl border border-black/15 dark:border-white/10 bg-white dark:bg-[#16171A] py-2 pl-9 pr-3 font-semibold text-[#101310] dark:text-[#F7F8F4] outline-none focus:border-[#81971d] dark:focus:border-[#d8ff3e]"
                      />
                    </div>
                  )}

                  {/* MATCHING COACHES DROPDOWN LIST */}
                  {coachDropdownOpen && !selectedCoachCandidate && (
                    <div className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-64 overflow-y-auto rounded-2xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#16171A] p-1.5 shadow-xl">
                      {isSearchingCoaches ? (
                        <div className="flex items-center justify-center gap-2 py-5 text-xs font-bold text-black/50 dark:text-[#F7F8F4]/60">
                          <Loader2 size={14} className="animate-spin" /> {t('Searching certified coaches...')}
                        </div>
                      ) : coachSearchResults.length > 0 ? (
                        coachSearchResults.map((coach) => {
                          const existingStatus = venueCoaches.find(
                            (vc) => vc.coach_user_id === coach.coach_user_id
                          )?.status;

                          return (
                            <button
                              key={coach.coach_user_id}
                              type="button"
                              disabled={Boolean(existingStatus)}
                              onClick={() => {
                                setSelectedCoachCandidate(coach);
                                setCoachDropdownOpen(false);
                                if (
                                  venueSportOptions.some(
                                    (s) =>
                                      s.toLowerCase() ===
                                      coach.primary_sport.toLowerCase()
                                  )
                                ) {
                                  const matchedSport = venueSportOptions.find(
                                    (s) =>
                                      s.toLowerCase() ===
                                      coach.primary_sport.toLowerCase()
                                  );
                                  if (matchedSport) setCoachInviteSport(matchedSport);
                                }
                              }}
                              className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-[#f7f8f4] dark:hover:bg-white/5 disabled:opacity-50"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="h-8 w-8 shrink-0 overflow-hidden rounded-full border border-black/10 dark:border-white/10 bg-[#9E9E9E]">
                                  {coach.avatar_url ? (
                                    <img
                                      src={coach.avatar_url}
                                      alt={coach.display_name}
                                      referrerPolicy="no-referrer"
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    <DefaultAvatar />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-black text-[#101310] dark:text-[#F7F8F4]">
                                    {coach.display_name}{' '}
                                    {coach.full_name &&
                                      coach.full_name !== coach.display_name && (
                                        <span className="font-normal text-black/50 dark:text-[#F7F8F4]/55">
                                          · {coach.full_name}
                                        </span>
                                      )}
                                  </p>
                                  <p className="truncate font-mono text-[10px] text-black/45 dark:text-[#F7F8F4]/50">
                                    {t('ID:')} {coach.coach_user_id}
                                  </p>
                                </div>
                              </div>

                              <div className="shrink-0 text-right">
                                {existingStatus ? (
                                  <span className="rounded-full bg-black/10 dark:bg-white/10 px-2 py-0.5 text-[10px] font-black text-black/60 dark:text-white/70">
                                    {existingStatus === 'approved'
                                      ? t('Affiliated')
                                      : t('Pending')}
                                  </span>
                                ) : (
                                  <span className="rounded-full bg-[#eef7cf] dark:bg-[#d8ff3e]/15 px-2.5 py-0.5 text-[10px] font-black text-[#5d7112] dark:text-[#d8ff3e]">
                                    {tData(coach.primary_sport)}
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })
                      ) : (
                        <div className="py-5 text-center text-xs font-semibold text-black/50 dark:text-[#F7F8F4]/55">
                          {t('No certified coaches matched “{query}”.', { query: coachSearchQuery })}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Sport they will coach at this venue */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold text-black/55 dark:text-[#F7F8F4]/60">
                    {t('Sport at venue:')}
                  </span>
                  <DashboardSelect
                    value={coachInviteSport}
                    onChange={setCoachInviteSport}
                    options={venueSportOptions.map((s) => ({
                      value: s,
                      label: tData(s),
                    }))}
                    align="right"
                    className="min-w-[130px]"
                    buttonClassName="rounded-xl border border-black/15 dark:border-white/10 bg-white dark:bg-[#16171A] px-3 py-2 font-bold text-[#101310] dark:text-[#F7F8F4] hover:border-black/30 dark:hover:border-white/25"
                  />
                </div>

                <button
                  type="submit"
                  disabled={
                    isAddingVenueCoach ||
                    (!selectedCoachCandidate &&
                      !UUID_REGEX.test(coachSearchQuery.trim()))
                  }
                  className="rounded-xl bg-[#101310] dark:bg-[#d8ff3e] px-4 py-2 font-black text-[#d8ff3e] dark:text-[#101310] disabled:opacity-40"
                >
                  {isAddingVenueCoach ? t('Sending Invite...') : t('Send Invite')}
                </button>
              </form>

              {/* List of affiliated, invited & applying coaches (Tactile Clickable Cards) */}
              {venueCoaches.length > 0 ? (
                <div className="mt-4 flex flex-col gap-2.5">
                  {venueCoaches.map((c) => (
                    <div
                      key={c.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => openCoachDetailsModal(c)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openCoachDetailsModal(c);
                        }
                      }}
                      className="group flex flex-col gap-3 rounded-2xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#16171A] p-4 shadow-[0_2px_0_0_rgba(16,19,16,0.08)] dark:shadow-[0_2px_0_0_rgba(0,0,0,0.5)] cursor-pointer select-none transition-all duration-150 ease-out hover:-translate-y-0.5 hover:border-[#81971d]/60 dark:hover:border-[#d8ff3e]/50 hover:bg-[#fafcf3] dark:hover:bg-[#1b1d21] hover:shadow-[0_6px_16px_-4px_rgba(16,19,16,0.12)] active:translate-y-[1px] active:scale-[0.985] active:shadow-inner focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#81971d] dark:focus-visible:ring-[#d8ff3e] sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="max-w-xl">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-black text-[#101310] dark:text-[#F7F8F4] transition-colors group-hover:text-[#5d7112] dark:group-hover:text-[#d8ff3e]">
                            {c.coach_name}
                          </p>
                          {c.coach_user_id && (
                            <span className="rounded-md bg-[#f7f8f4] dark:bg-[#0B0B0C] px-2 py-0.5 font-mono text-[10px] font-bold text-black/50 dark:text-[#F7F8F4]/55 border border-black/10 dark:border-white/10">
                              {t('ID:')} {c.coach_user_id.slice(0, 8)}…
                            </span>
                          )}
                          <span className="text-[10px] font-bold text-black/35 dark:text-white/35 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                            {t('Click for details')}
                          </span>
                        </div>
                        <p className="text-xs text-black/55 dark:text-[#F7F8F4]/60 mt-0.5">
                          {t('Coaching')} <strong className="text-[#101310] dark:text-[#F7F8F4]">{tData(c.sport)}</strong> {t('at {venue}', { venue: selectedVenue.name })}
                          {c.bio ? ` · "${c.bio}"` : ''}
                        </p>
                      </div>

                      <div
                        className="flex flex-wrap items-center gap-2 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {c.status === 'pending_venue_approval' ? (
                          <>
                            <span className="rounded-full bg-blue-100 dark:bg-blue-500/20 px-2.5 py-1 text-[10px] font-black text-blue-700 dark:text-blue-300">
                              {t('Applied to Venue')}
                            </span>
                            <button
                              type="button"
                              onClick={async () => {
                                await partnerService.respondToCoachAffiliation(c.id, 'approved');
                                await loadVenueCoaches();
                              }}
                              className="rounded-xl bg-[#d8ff3e] px-3 py-1.5 text-xs font-black text-[#101310] transition active:scale-95"
                            >
                              {t('Approve')}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await partnerService.respondToCoachAffiliation(c.id, 'rejected');
                                await loadVenueCoaches();
                              }}
                              className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-black text-white transition active:scale-95"
                            >
                              {t('Decline')}
                            </button>
                          </>
                        ) : c.status === 'pending_coach_approval' ? (
                          <>
                            <span className="rounded-full bg-amber-100 dark:bg-amber-500/20 px-3 py-1 text-[10px] font-black text-amber-800 dark:text-amber-300">
                              {t('Invite Sent · Awaiting Coach')}
                            </span>
                            <button
                              type="button"
                              onClick={async () => {
                                await partnerService.removeCoachAffiliation(c.id);
                                await loadVenueCoaches();
                              }}
                              className="text-xs font-bold text-red-600 dark:text-red-400 underline"
                            >
                              {t('Cancel Invite')}
                            </button>
                          </>
                        ) : (
                          <>
                            <span className="rounded-full bg-[#edf5d2] dark:bg-[#d8ff3e]/20 px-3 py-1 text-[10px] font-black text-[#5d7112] dark:text-[#d8ff3e]">
                              {t('Affiliated')}
                            </span>
                            <button
                              type="button"
                              onClick={async () => {
                                await partnerService.removeCoachAffiliation(c.id);
                                await loadVenueCoaches();
                              }}
                              className="text-xs font-bold text-red-600 dark:text-red-400 underline"
                            >
                              {t('Remove')}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-xs text-black/45 dark:text-[#F7F8F4]/50">
                  {t('No coaches affiliated or invited yet.')}
                </p>
              )}
            </div>

            {/* VENUE MASTER RESERVATION LIST */}
            <div className="mt-8 rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-6 sm:p-8 shadow-sm">
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                  <h2 className="text-2xl font-black tracking-tight text-[#101310] dark:text-[#F7F8F4]">
                    {t('Master Reservation List')}
                  </h2>
                  <p className="mt-1 text-xs text-black/50 dark:text-[#F7F8F4]/60">
                    {masterTimeTab === 'active' ? t('Showing current & upcoming player bookings for {name}.', { name: selectedVenue?.name || t('your venue') }) : t('Showing past player bookings for {name}.', { name: selectedVenue?.name || t('your venue') })}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="inline-flex items-center rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setMasterTimeTab('active');
                        setMasterVisibleCount(10);
                      }}
                      className={`rounded-xl px-3.5 py-1.5 text-xs font-black transition ${
                        masterTimeTab === 'active'
                          ? 'bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310] shadow-sm'
                          : 'text-black/60 dark:text-[#F7F8F4]/70 hover:text-black dark:hover:text-[#F7F8F4]'
                      }`}
                    >
                      {t('Current / Active ({n})', { n: activeTimeBookings.length })}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMasterTimeTab('past');
                        setMasterVisibleCount(10);
                      }}
                      className={`rounded-xl px-3.5 py-1.5 text-xs font-black transition ${
                        masterTimeTab === 'past'
                          ? 'bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310] shadow-sm'
                          : 'text-black/60 dark:text-[#F7F8F4]/70 hover:text-black dark:hover:text-[#F7F8F4]'
                      }`}
                    >
                      {t('Past ({n})', { n: pastTimeBookings.length })}
                    </button>
                  </div>

                  <div className="inline-flex items-center rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-1">
                    <button
                      type="button"
                      onClick={() => setMasterViewMode('list')}
                      className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black transition ${
                        masterViewMode === 'list'
                          ? 'bg-white dark:bg-[#16171A] text-[#101310] dark:text-[#F7F8F4] shadow-sm'
                          : 'text-black/55 dark:text-[#F7F8F4]/60 hover:text-black dark:hover:text-[#F7F8F4]'
                      }`}
                    >
                      <List size={14} />
                      {t('List')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMasterViewMode('grid')}
                      className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black transition ${
                        masterViewMode === 'grid'
                          ? 'bg-white dark:bg-[#16171A] text-[#101310] dark:text-[#F7F8F4] shadow-sm'
                          : 'text-black/55 dark:text-[#F7F8F4]/60 hover:text-black dark:hover:text-[#F7F8F4]'
                      }`}
                    >
                      <LayoutGrid size={14} />
                      {t('Grid')}
                    </button>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1 max-w-md">
                  <Search
                    size={15}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-black/40 dark:text-[#F7F8F4]/45"
                  />
                  <input
                    type="text"
                    value={masterSearchQuery}
                    onChange={(e) => {
                      setMasterSearchQuery(e.target.value);
                      setMasterVisibleCount(10);
                    }}
                    placeholder={t('Search by Booking ID (e.g. BK-A03C5A)...')}
                    className="w-full rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] py-2 pl-9 pr-8 text-xs font-semibold text-[#101310] dark:text-[#F7F8F4] placeholder:text-black/40 dark:placeholder:text-[#F7F8F4]/40 outline-none focus:border-[#81971d] dark:focus:border-[#d8ff3e]"
                  />
                  {masterSearchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setMasterSearchQuery('');
                        setMasterVisibleCount(10);
                      }}
                      aria-label={t('Clear booking ID search')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-black/45 dark:text-[#F7F8F4]/50 hover:text-black dark:hover:text-[#F7F8F4]"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-[11px] font-bold text-black/50 dark:text-[#F7F8F4]/50">
                    {t('Sport:')}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMasterSportFilter('ALL');
                      setMasterVisibleCount(10);
                    }}
                    className={`rounded-full border px-3 py-1 text-[11px] font-black transition ${
                      masterSportFilter === 'ALL'
                        ? 'border-[#101310] dark:border-[#d8ff3e] bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310]'
                        : 'border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] text-black/65 dark:text-[#F7F8F4]/75 hover:border-black/30 dark:hover:border-white/25'
                    }`}
                  >
                    {t('All ({n})', { n: baseTabBookings.length })}
                  </button>

                  {availableMasterSports.map((sport) => {
                    const countInTab = baseTabBookings.filter(
                      (b) => String(b.sport || '').trim().toUpperCase() === sport
                    ).length;

                    return (
                      <button
                        key={sport}
                        type="button"
                        onClick={() => {
                          setMasterSportFilter(sport);
                          setMasterVisibleCount(10);
                        }}
                        className={`rounded-full border px-3 py-1 text-[11px] font-black transition ${
                          masterSportFilter === sport
                            ? 'border-[#81971d] dark:border-[#d8ff3e] bg-[#81971d] dark:bg-[#d8ff3e] text-white dark:text-[#101310]'
                            : 'border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] text-black/65 dark:text-[#F7F8F4]/75 hover:border-black/30 dark:hover:border-white/25'
                        }`}
                      >
                        {language === 'en' ? sport : tData(formatSportLabel(sport))} ({countInTab})
                      </button>
                    );
                  })}
                </div>
              </div>

              {visibleMasterBookings.length > 0 ? (
                <div
                  className={
                    masterViewMode === 'grid'
                      ? 'mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3'
                      : 'mt-6 divide-y divide-black/10 dark:divide-white/10 rounded-2xl border border-black/10 dark:border-white/10'
                  }
                >
                  {visibleMasterBookings.map((b) => (
                    <div
                      key={b.dbId || b.id}
                      className={
                        masterViewMode === 'grid'
                          ? 'flex flex-col justify-between gap-4 rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4]/60 dark:bg-[#0B0B0C]/60 p-4 transition hover:border-black/25 dark:hover:border-white/25'
                          : 'flex flex-col gap-3 p-4 sm:flex-row sm:items-center justify-between'
                      }
                    >
                      <div>
                        <span className="text-[10px] font-black uppercase text-[#81971d] dark:text-[#d8ff3e]">
                          {tData(b.sport)} · {t('Ref:')} <span className="font-mono">{b.id}</span>
                        </span>
                        <p className="font-extrabold text-base text-[#101310] dark:text-[#F7F8F4] mt-0.5">
                          {tBooking(b.venue)}{' '}
                          {!b.isNameLoading && (b.customerName || b.customerEmail) && (
                            <span className="text-xs font-semibold text-black/50 dark:text-[#F7F8F4]/60">
                              ({b.displayName || b.customerName || b.customerEmail}
                              {b.customerPhone ? ` · ${b.customerPhone}` : ''})
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-black/50 dark:text-[#F7F8F4]/60 mt-0.5">
                          {tDate(b.date)} · {tBooking(b.time)}
                        </p>
                      </div>

                      <div
                        className={
                          masterViewMode === 'grid'
                            ? 'flex items-center justify-between border-t border-black/10 dark:border-white/10 pt-3'
                            : 'flex items-center gap-3'
                        }
                      >
                        <span
                          className={`rounded-full px-3 py-1 text-[10px] font-black ${
                            b.status === 'Cancelled'
                              ? 'bg-red-100 dark:bg-red-500/20 text-red-600 dark:text-red-400'
                              : 'bg-[#edf5d2] dark:bg-[#d8ff3e]/20 text-[#5d7112] dark:text-[#d8ff3e]'
                          }`}
                        >
                          {tData(b.status)}
                        </span>

                        <div className="flex items-center gap-3">
                          <b className="text-sm text-[#101310] dark:text-[#F7F8F4]">
                            {money(b.price)}
                          </b>
                          {b.status === 'Confirmed' && masterTimeTab === 'active' && (
                            <button
                              onClick={() => handleCancelReservation(b)}
                              className="text-xs font-bold text-red-600 dark:text-red-400 underline hover:text-red-800 dark:hover:text-red-300 transition"
                            >
                              {t('Cancel')}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-6 rounded-2xl border border-black/10 dark:border-white/10 p-8 text-center text-xs font-bold text-black/45 dark:text-[#F7F8F4]/50">
                  {masterTimeTab === 'active' ? t('No current or active reservations found matching your filters.') : t('No past reservations found matching your filters.')}
                </div>
              )}

              {filteredMasterBookings.length > 0 && (
                <div className="mt-6 flex flex-col items-center gap-2.5">
                  <p className="text-xs font-semibold text-black/50 dark:text-[#F7F8F4]/55">
                    {t('Showing {shown} of {total} bookings', { shown: visibleMasterBookings.length, total: filteredMasterBookings.length })}
                  </p>

                  {hasMoreMasterBookings && (
                    <button
                      type="button"
                      onClick={() => setMasterVisibleCount((prev) => prev + 10)}
                      className="rounded-xl border border-black/15 dark:border-white/15 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-5 py-2 text-xs font-black text-[#101310] dark:text-[#F7F8F4] transition hover:border-black/35 dark:hover:border-white/30 hover:bg-[#eef7cf] dark:hover:bg-white/10"
                    >
                      {t('Load More')}
                    </button>
                  )}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="mt-8 rounded-3xl border border-dashed border-black/20 dark:border-white/15 bg-white dark:bg-[#16171A] p-12 text-center">
            <h2 className="text-xl font-black text-[#101310] dark:text-[#F7F8F4]">{t('No active venue found')}</h2>
            <p className="mt-2 text-xs text-black/55 dark:text-[#F7F8F4]/60">
              {t('This account is no longer linked to an active venue listing.')}
            </p>
          </div>
        ))}

      {activeRole === 'coach' && (
        <>
          <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-3">
            <div className="rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-6 shadow-sm">
              <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
                <span>{t('COACHING REVENUE')}</span>
                <DollarSign size={18} className="text-[#81971d] dark:text-[#d8ff3e]" />
              </div>
              <p className="mt-2 text-3xl font-black text-[#101310] dark:text-[#F7F8F4]">{money(0)}</p>
            </div>

            <div className="rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-6 shadow-sm">
              <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
                <span>{t('CLIENT SESSIONS')}</span>
                <CheckCircle2 size={18} className="text-green-600 dark:text-green-400" />
              </div>
              <p className="mt-2 text-3xl font-black text-[#101310] dark:text-[#F7F8F4]">0</p>
            </div>

            <div className="rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-6 shadow-sm">
              <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
                <span>{t('CANCELLATIONS')}</span>
                <XCircle size={18} className="text-red-500 dark:text-red-400" />
              </div>
              <p className="mt-2 text-3xl font-black text-[#101310] dark:text-[#F7F8F4]">0</p>
            </div>
          </div>

          {/* VENUE AFFILIATIONS (APPLY TO VENUES OR ACCEPT INVITES) */}
          <div className="mt-8 rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-6 sm:p-8 shadow-sm">
            <h2 className="text-2xl font-black tracking-tight text-[#101310] dark:text-[#F7F8F4]">
              {t('Venue Affiliations & Invites')}
            </h2>
            <p className="mt-1 text-xs text-black/50 dark:text-[#F7F8F4]/60">
              {t('Accept affiliation invites from partner venues or apply to teach at specific venues.')}
            </p>

            <form
              onSubmit={handleCoachApplyVenue}
              className="mt-4 flex flex-wrap items-center gap-2.5 rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-3 text-xs"
            >
              <DashboardSelect
                value={applyTargetVenueId}
                onChange={(nextVenueId) => {
                  setApplyTargetVenueId(nextVenueId);
                  const v = venues.find((item) => item.id === nextVenueId);
                  const sports = extractVenueSports(v || null);
                  setApplyTargetSport(sports[0] || '');
                }}
                placeholder={t('Select a venue to apply to...')}
                options={venues
                  .filter(
                    (v) =>
                      !coachVenueLinks.some(
                        (link) =>
                          link.venue_id === v.id &&
                          [
                            'approved',
                            'pending_venue_approval',
                            'pending_coach_approval',
                          ].includes(link.status)
                      )
                  )
                  .map((v) => ({
                    value: v.id,
                    label: `${v.name} (${tData(v.area)} · ${tData(v.sport)})`,
                  }))}
                className="flex-1 min-w-[220px]"
                buttonClassName="rounded-xl border border-black/15 dark:border-white/10 bg-white dark:bg-[#16171A] px-3 py-2 font-bold text-[#101310] dark:text-[#F7F8F4] hover:border-black/30 dark:hover:border-white/25"
              />

              {applyVenueSports.length > 0 && (
                <DashboardSelect
                  value={applyTargetSport}
                  onChange={setApplyTargetSport}
                  options={applyVenueSports.map((s) => ({
                    value: s,
                    label: tData(s),
                  }))}
                  className="min-w-[130px]"
                  buttonClassName="rounded-xl border border-black/15 dark:border-white/10 bg-white dark:bg-[#16171A] px-3 py-2 font-bold text-[#101310] dark:text-[#F7F8F4] hover:border-black/30 dark:hover:border-white/25"
                />
              )}

              <button
                type="submit"
                disabled={isApplyingToVenue || !applyTargetVenueId}
                className="rounded-xl bg-[#101310] dark:bg-[#d8ff3e] px-5 py-2 font-black text-[#d8ff3e] dark:text-[#101310] disabled:opacity-40"
              >
                {isApplyingToVenue ? t('Sending Request...') : t('Apply to Venue')}
              </button>
            </form>

            {coachVenueLinks.filter((l) => l.venue_id).length > 0 ? (
              <div className="mt-4 divide-y divide-black/10 dark:divide-white/10 rounded-2xl border border-black/10 dark:border-white/10">
                {coachVenueLinks
                  .filter((l) => l.venue_id)
                  .map((link) => {
                    const matchedVenue = venues.find((v) => v.id === link.venue_id);
                    return (
                      <div
                        key={link.id}
                        className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div>
                          <p className="text-sm font-black text-[#101310] dark:text-[#F7F8F4]">
                            {matchedVenue?.name || link.venue_name || t('Partner Venue')}
                          </p>
                          <p className="text-xs text-black/50 dark:text-[#F7F8F4]/60">
                            {tData(matchedVenue?.area)} · {t('Coaching {sport}', { sport: tData(link.sport) })}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          {link.status === 'pending_coach_approval' ? (
                            <>
                              <span className="rounded-full bg-amber-100 dark:bg-amber-500/20 px-3 py-1 text-[10px] font-black text-amber-800 dark:text-amber-300">
                                {t('Invited by Venue')}
                              </span>
                              <button
                                type="button"
                                disabled={respondingAffiliationId === link.id}
                                onClick={async () => {
                                  setRespondingAffiliationId(link.id);
                                  const res =
                                    await partnerService.respondToCoachAffiliation(
                                      link.id,
                                      'approved',
                                      user.id
                                    );
                                  if (!res.success) {
                                    alert(
                                      tError(res.error) || t('Could not accept invite.')
                                    );
                                  }
                                  await loadCoachAffiliations();
                                  await loadVenueCoaches();
                                  setRespondingAffiliationId(null);
                                }}
                                className="rounded-xl bg-[#d8ff3e] px-3.5 py-1.5 text-xs font-black text-[#101310] hover:bg-[#cbf528] disabled:opacity-50"
                              >
                                {respondingAffiliationId === link.id
                                  ? t('Accepting...')
                                  : t('Accept Invite')}
                              </button>
                              <button
                                type="button"
                                disabled={respondingAffiliationId === link.id}
                                onClick={async () => {
                                  setRespondingAffiliationId(link.id);
                                  const res =
                                    await partnerService.respondToCoachAffiliation(
                                      link.id,
                                      'rejected',
                                      user.id
                                    );
                                  if (!res.success) {
                                    alert(
                                      tError(res.error) || t('Could not decline invite.')
                                    );
                                  }
                                  await loadCoachAffiliations();
                                  await loadVenueCoaches();
                                  setRespondingAffiliationId(null);
                                }}
                                className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-black text-white hover:bg-red-700 disabled:opacity-50"
                              >
                                {respondingAffiliationId === link.id
                                  ? t('Declining...')
                                  : t('Decline')}
                              </button>
                            </>
                          ) : (
                            <>
                              <span
                                className={`rounded-full px-3 py-1 text-[10px] font-black ${
                                  link.status === 'approved'
                                    ? 'bg-[#edf5d2] dark:bg-[#d8ff3e]/20 text-[#5d7112] dark:text-[#d8ff3e]'
                                    : link.status === 'rejected'
                                    ? 'bg-red-100 dark:bg-red-500/20 text-red-600 dark:text-red-400'
                                    : 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                                }`}
                              >
                                {link.status === 'approved'
                                  ? t('Affiliated')
                                  : link.status === 'rejected'
                                  ? t('Declined')
                                  : t('Pending Venue Approval')}
                              </span>

                              <button
                                type="button"
                                onClick={async () => {
                                  await partnerService.removeCoachAffiliation(link.id);
                                  await loadCoachAffiliations();
                                }}
                                className="text-xs font-bold text-red-600 dark:text-red-400 underline"
                              >
                                {link.status === 'approved' ? t('Leave') : t('Withdraw')}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            ) : (
              <p className="mt-4 text-xs text-black/45 dark:text-[#F7F8F4]/50">
                {t('You are not affiliated with any venues yet. Apply above or accept an invite from a partner venue.')}
              </p>
            )}
          </div>

          <div className="mt-8 rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-6 sm:p-8 shadow-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-2xl font-black tracking-tight text-[#101310] dark:text-[#F7F8F4]">
                  {t('My Coaching Schedule')}
                </h2>
                <p className="mt-1 text-xs text-black/50 dark:text-[#F7F8F4]/60">
                  {t('Your upcoming and past court bookings synced automatically.')}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex items-center rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-1">
                  <button
                    type="button"
                    onClick={() => setCoachScheduleTab('active')}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-black transition ${
                      coachScheduleTab === 'active'
                        ? 'bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310]'
                        : 'text-black/60 dark:text-[#F7F8F4]/70 hover:text-black dark:hover:text-[#F7F8F4]'
                    }`}
                  >
                    {t('Upcoming ({n})', { n: upcomingCoachBookings.length })}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCoachScheduleTab('past')}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-black transition ${
                      coachScheduleTab === 'past'
                        ? 'bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310]'
                        : 'text-black/60 dark:text-[#F7F8F4]/70 hover:text-black dark:hover:text-[#F7F8F4]'
                    }`}
                  >
                    {t('Past ({n})', { n: pastCoachBookings.length })}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={fetchCoachBookings}
                  aria-label={t('Refresh schedule')}
                  className="grid h-9 w-9 place-items-center rounded-xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] text-black/60 dark:text-[#F7F8F4]/70 hover:text-black dark:hover:text-white"
                >
                  <RefreshCw size={14} className={isLoadingCoachBookings ? 'animate-spin' : ''} />
                </button>
              </div>
            </div>

            {isLoadingCoachBookings ? (
              <div className="mt-6 rounded-2xl border border-black/10 dark:border-white/10 p-8 text-center text-xs font-bold text-black/45 dark:text-[#F7F8F4]/50">
                <Loader2 size={16} className="mx-auto mb-2 animate-spin" />
                {t('Loading schedule...')}
              </div>
            ) : visibleCoachBookings.length > 0 ? (
              <div className="mt-6 space-y-3">
                {visibleCoachBookings.map((b) => (
                  <div
                    key={b.dbId || b.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4]/70 dark:bg-[#0B0B0C]/60 p-4 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 text-sm font-black text-[#101310] dark:text-[#F7F8F4]">
                          <MapPin size={14} className="text-[#ff5c39] dark:text-[#d8ff3e]" />
                          {tBooking(b.venue)}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#eef7cf] dark:bg-[#d8ff3e]/15 px-2.5 py-0.5 text-[10px] font-black uppercase text-[#5d7112] dark:text-[#d8ff3e]">
                          <Trophy size={10} />
                          {tData(b.sport)}
                        </span>
                        <span className="rounded-md border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] px-2 py-0.5 font-mono text-[10px] font-bold text-black/55 dark:text-[#F7F8F4]/60">
                          {b.id}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-black/60 dark:text-[#F7F8F4]/65">
                        <span className="inline-flex items-center gap-1">
                          <Calendar size={12} />
                          {tDate(b.date)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock size={12} />
                          {tBooking(b.time)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 sm:flex-col sm:items-end sm:gap-1">
                      <b className="text-sm text-[#101310] dark:text-[#F7F8F4]">
                        {money(b.price)}
                      </b>
                      <span
                        className={`rounded-full px-3 py-0.5 text-[10px] font-black ${
                          b.status === 'Cancelled'
                            ? 'bg-red-100 dark:bg-red-500/20 text-red-600 dark:text-red-400'
                            : 'bg-[#edf5d2] dark:bg-[#d8ff3e]/20 text-[#5d7112] dark:text-[#d8ff3e]'
                        }`}
                      >
                        {tData(b.status)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-6 rounded-2xl border border-dashed border-black/15 dark:border-white/15 p-8 text-center text-xs font-bold text-black/45 dark:text-[#F7F8F4]/50">
                {coachScheduleTab === 'active'
                  ? t('No upcoming bookings on your schedule yet.')
                  : t('No past bookings found.')}
              </div>
            )}
          </div>
        </>
      )}

      {/* ANIMATED COACH DETAILS MODAL */}
      {activeCoachModal && (
        <div
          onClick={closeCoachDetailsModal}
          className={`fixed inset-0 z-50 flex items-center justify-center p-4 transition-all duration-200 ease-out ${
            isCoachModalVisible
              ? 'bg-black/55 backdrop-blur-xs opacity-100'
              : 'bg-black/0 backdrop-blur-none opacity-0'
          }`}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`relative w-full max-w-lg overflow-hidden rounded-3xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#16171A] shadow-2xl transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isCoachModalVisible
                ? 'translate-y-0 scale-100 opacity-100'
                : 'translate-y-4 scale-95 opacity-0'
            }`}
          >
            {/* TOP HALF COVER BANNER (COACH PROFILE PHOTOS + FALLBACK) */}
            <div className="relative h-36 w-full overflow-hidden bg-gradient-to-br from-[#1b2214] via-[#2b3819] to-[#101310]">
              {coachModalProfile?.coverPhotos &&
              coachModalProfile.coverPhotos.length > 0 ? (
                coachModalProfile.coverPhotos.length === 1 ? (
                  <img
                    src={coachModalProfile.coverPhotos[0]}
                    alt={`${coachModalProfile.nickname} cover`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="grid h-full w-full grid-cols-3 gap-0.5">
                    {coachModalProfile.coverPhotos.slice(0, 3).map((photoUrl, idx) => (
                      <img
                        key={`${photoUrl}-${idx}`}
                        src={photoUrl}
                        alt={`${coachModalProfile.nickname} photo ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className={`h-full w-full object-cover ${
                          coachModalProfile.coverPhotos.length === 2 && idx === 0
                            ? 'col-span-2'
                            : ''
                        }`}
                      />
                    ))}
                  </div>
                )
              ) : (
                <div
                  className="h-full w-full opacity-35"
                  style={{
                    backgroundImage:
                      'radial-gradient(circle at 20% 25%, #d8ff3e 0%, transparent 45%), radial-gradient(circle at 85% 75%, #81971d 0%, transparent 50%)',
                  }}
                />
              )}

              {/* Subtle bottom gradient for clean contrast */}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent" />

              {/* Floating Close Button */}
              <button
                type="button"
                onClick={closeCoachDetailsModal}
                aria-label={t('Close coach modal')}
                className="absolute right-3.5 top-3.5 grid h-8 w-8 place-items-center rounded-full bg-black/45 text-white backdrop-blur-md transition hover:scale-105 hover:bg-black/70 active:scale-95"
              >
                <X size={15} />
              </button>
            </div>

            {/* MODAL BODY */}
            <div className="px-6 pb-6">
              {/* Overlapping Avatar + Sport Pill */}
              <div className="-mt-10 flex items-end justify-between gap-3">
                <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-4 border-white dark:border-[#16171A] bg-[#9E9E9E] shadow-md">
                  {coachModalProfile?.avatarUrl ? (
                    <img
                      src={coachModalProfile.avatarUrl}
                      alt={coachModalProfile.nickname}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <DefaultAvatar />
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pb-1">
                  <span className="rounded-full bg-[#edf5d2] dark:bg-[#d8ff3e]/20 px-3 py-1 text-[11px] font-black text-[#5d7112] dark:text-[#d8ff3e]">
                    {t('{sport} Coach', { sport: tData(activeCoachModal.sport) })}
                  </span>
                  {coachModalProfile?.hourlyRate != null &&
                    coachModalProfile.hourlyRate > 0 && (
                      <span className="rounded-full border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-2.5 py-1 text-[11px] font-extrabold text-[#101310] dark:text-[#F7F8F4]">
                        {t('{price}/hr', { price: money(coachModalProfile.hourlyRate) })}
                      </span>
                    )}
                </div>
              </div>

              {/* Unified Nickname + Full Name + User ID */}
              <div className="mt-3">
                <h3 className="text-xl font-black leading-tight tracking-tight text-[#101310] dark:text-[#F7F8F4]">
                  {isLoadingCoachProfile ? (
                    <span className="inline-flex items-center gap-2 text-base">
                      <Loader2 size={14} className="animate-spin" />
                      {coachModalProfile?.nickname || activeCoachModal.coach_name}
                    </span>
                  ) : (
                    coachModalProfile?.nickname || activeCoachModal.coach_name
                  )}
                </h3>

                {coachModalProfile?.fullName &&
                  coachModalProfile.fullName.trim().toLowerCase() !==
                    (coachModalProfile.nickname || '').trim().toLowerCase() && (
                    <p className="mt-0.5 text-xs font-semibold text-black/55 dark:text-[#F7F8F4]/60">
                      {coachModalProfile.fullName}
                    </p>
                  )}

                {/* Compact Copyable User ID Pill */}
                {coachModalProfile?.userId && (
                  <div className="mt-2 inline-flex max-w-full items-center gap-2 rounded-lg border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-2.5 py-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-black/40 dark:text-[#F7F8F4]/45">
                      ID
                    </span>
                    <span className="truncate font-mono text-[11px] font-bold text-black/70 dark:text-[#F7F8F4]/75">
                      {coachModalProfile.userId}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(coachModalProfile.userId);
                        setCopiedCoachId(true);
                        setTimeout(() => setCopiedCoachId(false), 1800);
                      }}
                      title={t('Copy User ID')}
                      className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-black text-[#5d7112] dark:text-[#d8ff3e] transition hover:bg-black/5 dark:hover:bg-white/10 active:scale-95"
                    >
                      {copiedCoachId ? (
                        <>
                          <Check size={11} /> {t('Copied')}
                        </>
                      ) : (
                        <>
                          <Copy size={11} /> {t('Copy')}
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              {/* Coach Bio / Get Coach Caption */}
              <div className="mt-4 rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4]/80 dark:bg-[#0B0B0C]/80 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-black uppercase tracking-wider text-black/45 dark:text-[#F7F8F4]/50">
                    {t('Coach Bio')}
                  </p>
                  {coachModalProfile?.experience && (
                    <span className="text-[11px] font-bold text-[#5d7112] dark:text-[#d8ff3e]">
                      {coachModalProfile.experience}
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-black/75 dark:text-[#F7F8F4]/80">
                  {coachModalProfile?.bio?.trim()
                    ? coachModalProfile.bio
                    : t('Certified {sport} coach affiliated with {name}.', { sport: tData(activeCoachModal.sport), name: selectedVenue?.name || t('this venue') })}
                </p>
              </div>

              {/* Current Bookings with this Venue */}
              <div className="mt-5">
                <div className="flex items-center justify-between">
                  <h4 className="text-[11px] font-black uppercase tracking-wider text-black/55 dark:text-[#F7F8F4]/65">
                    {t('Current Bookings with {name}', { name: selectedVenue?.name || t('Venue') })}
                  </h4>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-black ${
                      selectedCoachVenueBookings.length > 0
                        ? 'bg-[#edf5d2] dark:bg-[#d8ff3e]/20 text-[#5d7112] dark:text-[#d8ff3e]'
                        : 'bg-[#f2f3ee] dark:bg-white/10 text-black/55 dark:text-[#F7F8F4]/65'
                    }`}
                  >
                    {t('{n} Active', { n: selectedCoachVenueBookings.length })}
                  </span>
                </div>

                {selectedCoachVenueBookings.length > 0 ? (
                  <div className="mt-2.5 max-h-48 space-y-2 overflow-y-auto pr-1">
                    {selectedCoachVenueBookings.map((b) => (
                      <div
                        key={b.dbId || b.id}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4]/80 dark:bg-[#0B0B0C]/80 px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-black text-[#101310] dark:text-[#F7F8F4]">
                            {tData(b.sport)} ·{' '}
                            <span className="font-mono text-[11px]">{b.id}</span>
                          </p>
                          <p className="mt-0.5 text-[11px] text-black/60 dark:text-[#F7F8F4]/65">
                            {tDate(b.date)} · {tBooking(b.time)}
                          </p>
                        </div>
                        <span className="shrink-0 font-black text-[#101310] dark:text-[#d8ff3e]">
                          {money(b.price)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-2.5 rounded-2xl border border-dashed border-black/15 dark:border-white/15 bg-[#f7f8f4]/50 dark:bg-[#0B0B0C]/50 px-4 py-4 text-center text-xs font-semibold text-black/45 dark:text-[#F7F8F4]/50">
                    {t('No active or upcoming court bookings with {name}.', { name: selectedVenue?.name || t('this venue') })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}