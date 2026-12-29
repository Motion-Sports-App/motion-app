'use client';

import { useState, useEffect, useRef } from 'react';
import {
  Camera,
  Check,
  Eye,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
  X,
  Trophy,
  Sparkles,
  ShieldCheck,
  Award,
  Briefcase,
  Building2,
} from 'lucide-react';
import DefaultAvatar from '@/components/DefaultAvatar';
import {
  profileService,
  type UserProfile,
  type SportEntry,
} from '@/lib/services/profileService';
import {
  partnerService,
  type CoachingExperienceItem,
  type CoachVenueAffiliation,
} from '@/lib/services/partnerService';
import ProfilePhotoEditorModal from '@/components/ProfilePhotoEditorModal';
import {
  COACH_BANNER_GRADIENTS,
  CoachProfileModal,
  getCoachBannerStorageKey,
  getStoredCoachBanner,
  type CoachBannerStyle,
  type CoachListing,
} from '@/components/FindCoaches';
import { useLanguage } from '@/components/LanguageProvider';

const SPORT_OPTIONS = [
  'Badminton',
  'Tennis',
  'Padel',
  'Pickleball',
  'Basketball',
  'Football',
  'Squash',
  'Table Tennis',
];

const COACH_SPORT_OPTIONS = [
  'Badminton',
  'Tennis',
  'Padel',
  'Pickleball',
  'Basketball',
  'Futsal',
];

const TRAINING_TYPE_OPTIONS = ['1-on-1 Training', 'Group Training'] as const;

const SKILL_LEVELS = ['Casual', 'Intermediate', 'Club', 'Competitive'] as const;
const HANDEDNESS_OPTIONS = ['Right-handed', 'Left-handed', 'Ambidextrous'] as const;
const FORMAT_OPTIONS = ['Singles', 'Doubles', 'Mixed Doubles', 'Team / 5v5'] as const;

const createEmptyExperience = (): CoachingExperienceItem => ({
  id:
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  organization: '',
  role: '',
  startDate: '',
  endDate: '',
  isCurrent: false,
  description: '',
});

export default function ProfileView({
  user,
  profile,
  hasActiveCoach = false,
  focusCoachSection = false,
  onClearFocusCoachSection,
  onProfileUpdated,
  onApplyCoachOpen,
  onOpenCoachPortal,
}: {
  user: any;
  profile: UserProfile | null;
  hasActiveCoach?: boolean;
  focusCoachSection?: boolean;
  onClearFocusCoachSection?: () => void;
  onProfileUpdated?: (updatedProfile: UserProfile) => void;
  onApplyCoachOpen?: () => void;
  onOpenCoachPortal?: () => void;
}) {
  const { t, tData, tError } = useLanguage();
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [pendingPhotoSource, setPendingPhotoSource] = useState<File | Blob | null>(null);
  const [photoEditorOpen, setPhotoEditorOpen] = useState(false);
  const [photoEditorMode, setPhotoEditorMode] = useState<'avatar' | 'banner'>('avatar');
  const [photoError, setPhotoError] = useState('');
  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const [cameraOpen, setCameraOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);
  const coachSectionRef = useRef<HTMLDivElement | null>(null);

  // Player fields
  const [avatarUrl, setAvatarUrl] = useState<string>(profile?.avatar_url || '');
  const [displayName, setDisplayName] = useState<string>(
    profile?.display_name || user?.email?.split('@')[0] || ''
  );
  const [fullName, setFullName] = useState<string>(profile?.full_name || '');
  const [phone, setPhone] = useState<string>(profile?.phone || '');
  const [bio, setBio] = useState<string>(profile?.bio || '');
  const [homeArea, setHomeArea] = useState<string>(profile?.home_area || '');
  const [handedness, setHandedness] = useState<string>(
    profile?.handedness || 'Right-handed'
  );
  const [preferredFormat, setPreferredFormat] = useState<string>(
    profile?.preferred_format || 'Doubles'
  );
  const [openToMatch, setOpenToMatch] = useState<boolean>(
    profile?.open_to_match ?? true
  );
  const [sports, setSports] = useState<SportEntry[]>(
    profile?.sports && profile.sports.length > 0
      ? profile.sports
      : [{ sport: 'Badminton', level: 'Intermediate' }]
  );
  const [gearList, setGearList] = useState<string[]>(profile?.gear || []);
  const [gearInput, setGearInput] = useState('');

  // Specialized Coach fields
  const [coachRecord, setCoachRecord] = useState<CoachVenueAffiliation | null>(null);
  const [affiliatedVenues, setAffiliatedVenues] = useState<CoachVenueAffiliation[]>([]);
  const [coachSport, setCoachSport] = useState<string>('Badminton');
  const [trainingTypes, setTrainingTypes] = useState<string[]>([
    '1-on-1 Training',
    'Group Training',
  ]);
  const [whyHireYou, setWhyHireYou] = useState<string>('');
  const [coachExperiences, setCoachExperiences] = useState<CoachingExperienceItem[]>([]);
  const [bannerStyle, setBannerStyle] = useState<CoachBannerStyle>('court-green');
  const [bannerUrl, setBannerUrl] = useState<string>('');
  const [previewModalOpen, setPreviewModalOpen] = useState(false);

  const isCoach = hasActiveCoach || Boolean(coachRecord);

  // Load saved coach banner preferences from localStorage
  useEffect(() => {
    if (!user?.id) return;
    const saved = getStoredCoachBanner(user.id);
    setBannerStyle(saved.bannerStyle);
    setBannerUrl(saved.bannerUrl);
  }, [user?.id]);

  // Smooth-scroll to Coach Profile section when navigated from Find Coaches
  useEffect(() => {
    if (!focusCoachSection || !isCoach) return;
    const timer = setTimeout(() => {
      coachSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      onClearFocusCoachSection?.();
    }, 120);
    return () => clearTimeout(timer);
  }, [focusCoachSection, isCoach, onClearFocusCoachSection]);

  useEffect(() => {
    setAvatarLoadError(false);
  }, [avatarUrl]);

  useEffect(() => {
    if (!profile) return;
    setAvatarUrl(profile.avatar_url || '');
    setDisplayName(profile.display_name || user?.email?.split('@')[0] || '');
    setFullName(profile.full_name || '');
    setPhone(profile.phone || '');
    setBio(profile.bio || '');
    setHomeArea(profile.home_area || '');
    setHandedness(profile.handedness || 'Right-handed');
    setPreferredFormat(profile.preferred_format || 'Doubles');
    setOpenToMatch(profile.open_to_match ?? true);
    if (Array.isArray(profile.sports) && profile.sports.length > 0) {
      setSports(profile.sports);
    }
    if (Array.isArray(profile.gear)) {
      setGearList(profile.gear);
    }
  }, [profile, user?.email]);

  // Load standalone coach record & affiliated venues when user is a coach
  useEffect(() => {
    if (!user?.id) {
      setCoachRecord(null);
      setAffiliatedVenues([]);
      return;
    }

    partnerService.getStandaloneCoachProfile(user.id).then((record) => {
      setCoachRecord(record);
      if (record) {
        setCoachSport(record.sport || 'Badminton');
        const savedTrainingTypes = (record as any).training_types;
        if (Array.isArray(savedTrainingTypes) && savedTrainingTypes.length > 0) {
          setTrainingTypes(savedTrainingTypes);
        }
        setWhyHireYou(record.bio || '');
        setCoachExperiences(
          Array.isArray(record.coaching_experiences) ? record.coaching_experiences : []
        );
      }
    });

    partnerService.getCoachAffiliations(user.id, user.email).then((links) => {
      setAffiliatedVenues(
        links.filter((l) => l.venue_id && l.status === 'approved')
      );
    });
  }, [user?.id, user?.email, hasActiveCoach]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  const MAX_AVATAR_INPUT_BYTES = 10 * 1024 * 1024; // 10 MB before cropping

  const openPhotoEditor = (source: File | Blob, mode: 'avatar' | 'banner' = 'avatar') => {
    setPhotoError('');
    if (source.size > MAX_AVATAR_INPUT_BYTES) {
      setPhotoError(t('Please choose an image smaller than 10 MB.'));
      return;
    }
    if (source.type && !ALLOWED_AVATAR_TYPES.includes(source.type)) {
      setPhotoError(t('Please choose a JPG, PNG, or WebP image.'));
      return;
    }
    setPhotoEditorMode(mode);
    setPendingPhotoSource(source);
    setPhotoEditorOpen(true);
  };

  const handleClosePhotoEditor = () => {
    setPhotoEditorOpen(false);
    setPendingPhotoSource(null);
  };

  const persistBannerPrefs = (nextStyle: CoachBannerStyle, nextUrl: string) => {
    if (!user?.id || typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        getCoachBannerStorageKey(user.id),
        JSON.stringify({ bannerStyle: nextStyle, bannerUrl: nextUrl })
      );
    } catch {
      // ignore storage errors
    }
  };

  const handleConfirmEditedPhoto = async ({
    blob,
    dataUrl,
  }: {
    blob: Blob;
    dataUrl: string;
  }) => {
    if (!user?.id) return;
    setUploadingPhoto(true);
    setPhotoError('');
    try {
      const uploadedUrl = await profileService.uploadAvatarBlob(
        user.id,
        blob,
        dataUrl
      );
      if (photoEditorMode === 'banner') {
        setBannerUrl(uploadedUrl);
        persistBannerPrefs(bannerStyle, uploadedUrl);
      } else {
        setAvatarLoadError(false);
        setAvatarUrl(uploadedUrl);
      }
      handleClosePhotoEditor();
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      openPhotoEditor(file, 'avatar');
    }
    e.target.value = '';
  };

  const handleBannerFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      openPhotoEditor(file, 'banner');
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      openPhotoEditor(file);
    }
  };

  const openCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: 640, height: 640 },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 50);
    } catch {
      alert(
        t('Camera access was blocked or unavailable on this device. Please choose a photo from your gallery instead.')
      );
    }
  };

  const closeCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOpen(false);
  };

  const captureFromCamera = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setPhotoError(t('Camera is still starting up. Please try again.'));
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Match the mirrored live video preview (-scale-x-100)
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (blob) {
          closeCamera();
          openPhotoEditor(blob);
        }
      },
      'image/jpeg',
      0.95
    );
  };

  const toggleSport = (sportName: string) => {
    setSports((prev) => {
      const exists = prev.some((s) => s.sport === sportName);
      if (exists) return prev.filter((s) => s.sport !== sportName);
      return [...prev, { sport: sportName, level: 'Intermediate' }];
    });
  };

  const updateSportLevel = (
    sportName: string,
    level: (typeof SKILL_LEVELS)[number]
  ) => {
    setSports((prev) =>
      prev.map((s) => (s.sport === sportName ? { ...s, level } : s))
    );
  };

  const toggleTrainingType = (type: string) => {
    setTrainingTypes((prev) => {
      if (prev.includes(type)) {
        // Keep at least one training type selected
        if (prev.length === 1) return prev;
        return prev.filter((item) => item !== type);
      }
      return [...prev, type];
    });
  };

  const handleAddGear = () => {
    const trimmed = gearInput.trim();
    if (!trimmed || gearList.includes(trimmed)) return;
    setGearList((prev) => [...prev, trimmed]);
    setGearInput('');
  };

  // Coach Experience handlers
  const handleAddCoachExperience = () => {
    setCoachExperiences((prev) => [...prev, createEmptyExperience()]);
  };

  const handleRemoveCoachExperience = (id: string) => {
    setCoachExperiences((prev) => prev.filter((exp) => exp.id !== id));
  };

  const handleUpdateCoachExperience = <K extends keyof CoachingExperienceItem>(
    id: string,
    field: K,
    value: CoachingExperienceItem[K]
  ) => {
    setCoachExperiences((prev) =>
      prev.map((exp) =>
        exp.id === id
          ? {
              ...exp,
              [field]: value,
              ...(field === 'isCurrent' && value === true ? { endDate: '' } : {}),
            }
          : exp
      )
    );
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;

    const cleanedExperiences = coachExperiences.filter(
      (exp) =>
        exp.organization.trim() ||
        exp.role.trim() ||
        exp.startDate ||
        exp.description.trim()
    );

    if (isCoach) {
      const incompleteExp = cleanedExperiences.find(
        (exp) =>
          !exp.organization.trim() ||
          !exp.startDate ||
          (!exp.isCurrent && !exp.endDate) ||
          !exp.description.trim()
      );

      if (incompleteExp) {
        alert(
          t('Please complete the company/venue, dates, and description for each coaching experience entry (or remove unused entries).')
        );
        return;
      }
    }

    setSaving(true);
    setSavedToast(false);

    const { profile: updated, error } = await profileService.update(user.id, {
      avatar_url: avatarUrl,
      display_name: displayName.trim(),
      full_name: fullName.trim(),
      phone: phone.trim(),
      bio: bio.trim(),
      home_area: homeArea.trim(),
      handedness,
      preferred_format: preferredFormat,
      open_to_match: openToMatch,
      sports,
      gear: gearList,
    });

    if (error) {
      setSaving(false);
      alert(t('Could not save profile: {error}', { error: tError(error) }));
      return;
    }

    if (isCoach) {
      const coachRes = await partnerService.updateCoachProfile(user.id, {
        coachName:
          fullName.trim() ||
          displayName.trim() ||
          user.user_metadata?.full_name ||
          user.email?.split('@')[0] ||
          'Coach',
        sport: coachSport,
        trainingTypes,
        whyHireYou,
        experiences: cleanedExperiences,
      } as any);

      if (!coachRes.success) {
        setSaving(false);
        alert(t('Player profile saved, but coach details failed: {error}', { error: tError(coachRes.error) }));
        return;
      }
      if (coachRes.data) {
        setCoachRecord(coachRes.data);
      }
      persistBannerPrefs(bannerStyle, bannerUrl);
    }

    setSaving(false);

    if (updated && onProfileUpdated) {
      onProfileUpdated(updated);
    }

    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 3000);
  };

  return (
    <section className="mx-auto min-h-[85vh] max-w-6xl px-5 py-6 lg:px-8 lg:py-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-black/10 dark:border-white/10 pb-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <p className="text-xs font-black uppercase tracking-[.2em] text-[#81971d] dark:text-[#d8ff3e]">
            {isCoach ? t('Player & Coach Profile') : t('Player Profile')}
          </p>
          {isCoach && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#d8ff3e] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#101310]">
              <Award size={12} /> {t('Certified Coach')} · {tData(coachSport)}
            </span>
          )}
        </div>
      </div>

      <form onSubmit={handleSaveProfile} className="mt-5 space-y-5">
        {/* CARD 1: AVATAR UPLOAD / CAMERA / DRAG-AND-DROP & IDENTITY */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-3xl border transition bg-white dark:bg-[#16171A] p-6 sm:p-8 shadow-sm ${
            isDragging
              ? 'border-2 border-dashed border-[#81971d] dark:border-[#d8ff3e] bg-[#f7f8f4] dark:bg-[#1E2025]'
              : 'border-black/10 dark:border-white/10'
          }`}
        >
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center border-b border-black/10 dark:border-white/10 pb-6">
            <div
              onClick={() => galleryInputRef.current?.click()}
              title={t('Click or drop an image to change profile picture')}
              className="group relative h-24 w-24 shrink-0 cursor-pointer overflow-hidden rounded-full border-2 border-black/15 dark:border-white/15 bg-[#9E9E9E]"
            >
              {uploadingPhoto ? (
                <div className="flex h-full w-full items-center justify-center bg-black/60 text-white">
                  <Loader2 size={22} className="animate-spin" />
                </div>
              ) : avatarUrl && !avatarLoadError ? (
                <img
                  src={avatarUrl}
                  alt={t('Profile avatar')}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarLoadError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <DefaultAvatar />
              )}

              <div className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition group-hover:opacity-100">
                <ImagePlus size={20} className="text-white" />
              </div>
            </div>

            <div className="flex-1">
              <h1 className="text-xl font-black tracking-tight text-[#101310] dark:text-[#F7F8F4]">
                {t('Customize Your Profile')}
              </h1>
              <p className="mt-0.5 text-xs text-black/50 dark:text-[#F7F8F4]/60">
                {t('Take a photo with your camera, pick from your gallery, or drag & drop an image anywhere here.')}
              </p>

              <input
                ref={galleryInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />

              <div className="mt-3.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={openCamera}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#101310] dark:bg-[#d8ff3e] px-3.5 py-2 text-xs font-black text-[#d8ff3e] dark:text-[#101310] transition hover:opacity-90"
                >
                  <Camera size={14} /> {t('Take Photo')}
                </button>

                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-black/15 dark:border-white/15 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3.5 py-2 text-xs font-extrabold text-[#101310] dark:text-[#F7F8F4] transition hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <ImagePlus size={14} /> {t('Choose from Gallery')}
                </button>

                {avatarUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setAvatarUrl('');
                      setAvatarLoadError(false);
                      setPhotoError('');
                    }}
                    className="inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10"
                  >
                    <Trash2 size={13} /> {t('Reset to Default')}
                  </button>
                )}

                {photoError && (
                  <p className="mt-2 text-xs font-bold text-red-600 dark:text-red-400">
                    {photoError}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-extrabold text-[#101310] dark:text-[#F7F8F4]">
                {t('Display Name (shown on court matrix)')}
              </label>
              <input
                type="text"
                required
                maxLength={24}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={t('e.g. ming')}
                className="mt-1.5 w-full rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3.5 py-2 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] outline-none focus:border-[#81971d] dark:focus:border-[#d8ff3e]"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold text-[#101310] dark:text-[#F7F8F4]">
                {t('Full Name')}
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={t('Your full name')}
                className="mt-1.5 w-full rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3.5 py-2 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] outline-none focus:border-[#81971d] dark:focus:border-[#d8ff3e]"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold text-[#101310] dark:text-[#F7F8F4]">
                {t('Phone Number')}
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={t('e.g. 081-234-5678')}
                className="mt-1.5 w-full rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3.5 py-2 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] outline-none focus:border-[#81971d] dark:focus:border-[#d8ff3e]"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-extrabold text-[#101310] dark:text-[#F7F8F4]">
                {t('Player Bio / Description')}
              </label>
              <textarea
                rows={2}
                maxLength={220}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3.5 py-2 text-xs font-medium text-[#101310] dark:text-[#F7F8F4] outline-none focus:border-[#81971d] dark:focus:border-[#d8ff3e]"
              />
            </div>
          </div>
        </div>

        {/* SPECIALIZED COACH PROFILE CARD */}
        {isCoach ? (
          <div
            id="coach-profile-section"
            ref={coachSectionRef}
            className="scroll-mt-28 rounded-3xl border-2 border-[#81971d]/40 dark:border-[#d8ff3e]/35 bg-white dark:bg-[#16171A] p-6 sm:p-8 shadow-sm space-y-5"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-black/10 dark:border-white/10 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <Award size={18} className="text-[#81971d] dark:text-[#d8ff3e]" />
                  <h2 className="text-lg font-black text-[#101310] dark:text-[#F7F8F4]">
                    {t('Coach Profile & Credentials')}
                  </h2>
                </div>
                <p className="mt-0.5 text-xs text-black/55 dark:text-[#F7F8F4]/60">
                  {t('Manage your public coaching pitch, primary sport, and LinkedIn-style coaching career timeline.')}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-black/15 dark:border-white/15 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-4 py-2 text-xs font-black text-[#101310] dark:text-[#F7F8F4] transition hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <Eye size={14} /> {t('Preview Coach Modal')}
                </button>

                {onOpenCoachPortal && (
                  <button
                    type="button"
                    onClick={onOpenCoachPortal}
                    className="inline-flex items-center gap-1.5 self-start rounded-xl bg-[#101310] dark:bg-[#d8ff3e] px-4 py-2 text-xs font-black text-[#d8ff3e] dark:text-[#101310] transition hover:opacity-90"
                  >
                    {t('Open Coach Portal')}
                  </button>
                )}
              </div>
            </div>

            {/* BANNER PREVIEW & STYLE SELECTOR (FIGMA 109:171) */}
            <div className="space-y-3">
              <div
                className={`relative h-36 w-full overflow-hidden rounded-2xl border border-black/10 dark:border-white/10 ${
                  bannerUrl
                    ? 'bg-[#0B0B0C]'
                    : COACH_BANNER_GRADIENTS[bannerStyle]
                }`}
              >
                {bannerUrl && (
                  <>
                    <img
                      src={bannerUrl}
                      alt={t('Coach banner preview')}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/15 to-black/45" />
                  </>
                )}

                <div className="absolute left-5 top-5">
                  <span className="block h-1 w-6 rounded-full bg-[#d8ff3e]" />
                  <p className="mt-2 text-[10px] font-black uppercase tracking-[.16em] text-white/95">
                    {t('BANNER PREVIEW')}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold text-[#101310] dark:text-[#F7F8F4]">
                    {t('Banner style:')}
                  </span>
                  {(
                    [
                      { id: 'court-green', label: t('Court green') },
                      { id: 'ocean-teal', label: t('Ocean teal') },
                    ] as const
                  ).map((opt) => {
                    const active = !bannerUrl && bannerStyle === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setBannerStyle(opt.id);
                          setBannerUrl('');
                          persistBannerPrefs(opt.id, '');
                        }}
                        className={`rounded-xl border px-3.5 py-1.5 text-xs font-black transition ${
                          active
                            ? 'border-[#101310] dark:border-[#d8ff3e] bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310]'
                            : 'border-black/15 dark:border-white/15 bg-[#f7f8f4] dark:bg-[#0B0B0C] text-[#101310] dark:text-[#F7F8F4] hover:border-black/30'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={bannerInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleBannerFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => bannerInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-black/15 dark:border-white/15 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3.5 py-1.5 text-xs font-extrabold text-[#101310] dark:text-[#F7F8F4] transition hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <ImagePlus size={14} /> {t('Upload Custom Banner')}
                  </button>
                  {bannerUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setBannerUrl('');
                        persistBannerPrefs(bannerStyle, '');
                      }}
                      className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10"
                    >
                      <Trash2 size={13} /> {t('Remove Banner')}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Affiliated Venues Summary Strip */}
            <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-4">
              <div className="flex items-center gap-1.5 text-xs font-black text-[#101310] dark:text-[#F7F8F4]">
                <Building2 size={14} className="text-[#81971d] dark:text-[#d8ff3e]" />
                {t('Affiliated Partner Venues ({n})', { n: affiliatedVenues.length })}
              </div>
              {affiliatedVenues.length > 0 ? (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {affiliatedVenues.map((v) => (
                    <span
                      key={v.id}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#edf5d2] dark:bg-[#d8ff3e]/20 px-3 py-1 text-xs font-black text-[#5d7112] dark:text-[#d8ff3e]"
                    >
                      ✓ {v.venue_name || t('Partner Venue')} ({tData(v.sport)})
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-[11px] text-black/50 dark:text-[#F7F8F4]/55">
                  {t('Not affiliated with any venues yet — accept a venue invite or apply inside your Coach Portal.')}
                </p>
              )}
            </div>

            {/* Primary Coaching Sport & Training Type */}
            <div className="flex flex-wrap items-start gap-x-8 gap-y-4">
              <div className="w-full sm:w-auto sm:min-w-[240px]">
                <label className="block text-xs font-extrabold text-[#101310] dark:text-[#F7F8F4]">
                  {t('Primary Coaching Sport')}
                </label>
                <select
                  value={coachSport}
                  onChange={(e) => setCoachSport(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3.5 py-2 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] outline-none"
                >
                  {COACH_SPORT_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {tData(s)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0">
                <label className="block text-xs font-extrabold text-[#101310] dark:text-[#F7F8F4]">
                  {t('Training Type')}
                </label>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {TRAINING_TYPE_OPTIONS.map((option) => {
                    const active = trainingTypes.includes(option);
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => toggleTrainingType(option)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-black transition ${
                          active
                            ? 'border-[#101310] dark:border-[#d8ff3e] bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310]'
                            : 'border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] text-black/70 dark:text-[#F7F8F4]/75 hover:border-black/30'
                        }`}
                      >
                        {active ? `✓ ${t(option)}` : `+ ${t(option)}`}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1 text-[11px] text-black/50 dark:text-[#F7F8F4]/55">
                  {t('Select whether you offer 1-on-1 training, group training, or both.')}
                </p>
              </div>
            </div>

            {/* Why should people hire you */}
            <div>
              <label className="block text-xs font-extrabold text-[#101310] dark:text-[#F7F8F4]">
                {t('Why should people hire you')}
              </label>
              <textarea
                rows={3}
                value={whyHireYou}
                onChange={(e) => setWhyHireYou(e.target.value)}
                placeholder={t('Share your coaching philosophy, certifications, tournament achievements, and what students gain from training with you...')}
                className="mt-1.5 w-full rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-3 text-xs font-medium text-[#101310] dark:text-[#F7F8F4] outline-none focus:border-[#81971d] dark:focus:border-[#d8ff3e]"
              />
            </div>

            {/* Coaching Experience Builder */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#101310] dark:text-[#F7F8F4]">
                    <Briefcase size={14} className="text-[#81971d] dark:text-[#d8ff3e]" />
                    {t('Coaching Experience')}
                  </label>
                  <p className="mt-0.5 text-[11px] text-black/50 dark:text-[#F7F8F4]/55">
                    {t('Clubs, academies, or venues you have coached at, tenure dates, and what you did.')}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleAddCoachExperience}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-black/15 dark:border-white/15 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3.5 py-1.5 text-xs font-black text-[#101310] dark:text-[#F7F8F4] transition hover:border-black/40 dark:hover:border-[#d8ff3e]"
                >
                  <Plus size={14} /> {t('Add experience')}
                </button>
              </div>

              {coachExperiences.length === 0 ? (
                <div className="mt-3 rounded-2xl border border-dashed border-black/15 dark:border-white/15 bg-[#f7f8f4]/60 dark:bg-[#0B0B0C]/60 p-5 text-center">
                  <p className="text-xs text-black/50 dark:text-[#F7F8F4]/60">
                    {t('No coaching experience listed yet.')}
                  </p>
                  <button
                    type="button"
                    onClick={handleAddCoachExperience}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-black text-[#586c12] dark:text-[#d8ff3e] hover:underline"
                  >
                    <Plus size={14} /> {t('Add coaching experience')}
                  </button>
                </div>
              ) : (
                <div className="mt-3 space-y-3.5">
                  {coachExperiences.map((exp, idx) => (
                    <div
                      key={exp.id}
                      className="rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between border-b border-black/5 dark:border-white/5 pb-2">
                        <span className="text-[11px] font-black uppercase tracking-wider text-black/50 dark:text-[#F7F8F4]/60">
                          {t('Position #{n}', { n: idx + 1 })}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveCoachExperience(exp.id)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-red-600 dark:text-red-400 hover:underline"
                        >
                          <Trash2 size={13} /> {t('Remove')}
                        </button>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-black/60 dark:text-[#F7F8F4]/70 uppercase">
                            {t('Company / Venue *')}
                          </label>
                          <input
                            type="text"
                            value={exp.organization}
                            onChange={(e) =>
                              handleUpdateCoachExperience(
                                exp.id,
                                'organization',
                                e.target.value
                              )
                            }
                            placeholder={t('e.g. Smash Arena Bangkok')}
                            className="mt-1 w-full rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] px-3 py-2 text-xs text-[#101310] dark:text-[#F7F8F4] outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-black/60 dark:text-[#F7F8F4]/70 uppercase">
                            {t('Role / Title')}
                          </label>
                          <input
                            type="text"
                            value={exp.role}
                            onChange={(e) =>
                              handleUpdateCoachExperience(exp.id, 'role', e.target.value)
                            }
                            placeholder={t('e.g. Head Coach')}
                            className="mt-1 w-full rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] px-3 py-2 text-xs text-[#101310] dark:text-[#F7F8F4] outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-3 items-end">
                        <div>
                          <label className="block text-[11px] font-bold text-black/60 dark:text-[#F7F8F4]/70 uppercase">
                            {t('Start Date *')}
                          </label>
                          <input
                            type="month"
                            value={exp.startDate}
                            onChange={(e) =>
                              handleUpdateCoachExperience(
                                exp.id,
                                'startDate',
                                e.target.value
                              )
                            }
                            className="mt-1 w-full rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] px-3 py-2 text-xs text-[#101310] dark:text-[#F7F8F4] outline-none"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between">
                            <label className="block text-[11px] font-bold text-black/60 dark:text-[#F7F8F4]/70 uppercase">
                              {t('End Date')} {!exp.isCurrent && '*'}
                            </label>
                            <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-black/65 dark:text-[#F7F8F4]/75 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={exp.isCurrent}
                                onChange={(e) =>
                                  handleUpdateCoachExperience(
                                    exp.id,
                                    'isCurrent',
                                    e.target.checked
                                  )
                                }
                                className="h-3.5 w-3.5 accent-[#81971d]"
                              />
                              {t('Currently coaching here')}
                            </label>
                          </div>
                          <input
                            type="month"
                            disabled={exp.isCurrent}
                            value={exp.isCurrent ? '' : exp.endDate}
                            onChange={(e) =>
                              handleUpdateCoachExperience(
                                exp.id,
                                'endDate',
                                e.target.value
                              )
                            }
                            className="mt-1 w-full rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] px-3 py-2 text-xs text-[#101310] dark:text-[#F7F8F4] outline-none disabled:opacity-45"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-black/60 dark:text-[#F7F8F4]/70 uppercase">
                          {t('What you did *')}
                        </label>
                        <textarea
                          rows={2}
                          value={exp.description}
                          onChange={(e) =>
                            handleUpdateCoachExperience(
                              exp.id,
                              'description',
                              e.target.value
                            )
                          }
                          placeholder={t('Describe your training programs, player levels, or results...')}
                          className="mt-1 w-full rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-2.5 text-xs text-[#101310] dark:text-[#F7F8F4] outline-none"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          onApplyCoachOpen && (
            <div className="flex flex-col gap-3 rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-6 sm:flex-row sm:items-center sm:justify-between shadow-sm">
              <div>
                <p className="text-xs font-black uppercase tracking-wider text-[#81971d] dark:text-[#d8ff3e]">
                  {t('COACHING ON MOTION')}
                </p>
                <h2 className="mt-0.5 text-base font-black text-[#101310] dark:text-[#F7F8F4]">
                  {t('Are you a sports coach?')}
                </h2>
                <p className="mt-0.5 text-xs text-black/55 dark:text-[#F7F8F4]/60">
                  {t('Register as a certified coach to unlock your specialized coach profile and accept invites from partner venues.')}
                </p>
              </div>
              <button
                type="button"
                onClick={onApplyCoachOpen}
                className="shrink-0 rounded-full bg-[#101310] dark:bg-[#d8ff3e] px-5 py-2.5 text-xs font-black text-[#d8ff3e] dark:text-[#101310] transition hover:opacity-90"
              >
                {t('Register as a Coach')}
              </button>
            </div>
          )
        )}

        {/* CARD 2: SPORTS I PLAY & PLAYSTYLE */}
        <div className="rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-6 sm:p-8 shadow-sm">
          <div className="flex items-center gap-2">
            <Trophy size={16} className="text-[#81971d] dark:text-[#d8ff3e]" />
            <h2 className="text-lg font-black text-[#101310] dark:text-[#F7F8F4]">
              {t('Sports I Play & Skill Level')}
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-black/50 dark:text-[#F7F8F4]/60">
            {t('Select your sports and set your current level for each.')}
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            {SPORT_OPTIONS.map((sport) => {
              const active = sports.some((s) => s.sport === sport);
              return (
                <button
                  key={sport}
                  type="button"
                  onClick={() => toggleSport(sport)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-black transition ${
                    active
                      ? 'border-[#101310] dark:border-[#d8ff3e] bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310]'
                      : 'border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] text-black/70 dark:text-[#F7F8F4]/75 hover:border-black/30'
                  }`}
                >
                  {active ? `✓ ${tData(sport)}` : `+ ${tData(sport)}`}
                </button>
              );
            })}
          </div>

          {sports.length > 0 && (
            <div className="mt-4 space-y-2.5 rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-4">
              {sports.map((entry) => (
                <div
                  key={entry.sport}
                  className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                >
                  <span className="text-xs font-black text-[#101310] dark:text-[#F7F8F4]">
                    {tData(entry.sport)}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {SKILL_LEVELS.map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => updateSportLevel(entry.sport, lvl)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                          entry.level === lvl
                            ? 'bg-[#81971d] dark:bg-[#d8ff3e] text-white dark:text-[#101310]'
                            : 'bg-white dark:bg-[#16171A] text-black/60 dark:text-[#F7F8F4]/60 border border-black/10 dark:border-white/10'
                        }`}
                      >
                        {tData(lvl)}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-extrabold text-[#101310] dark:text-[#F7F8F4]">
                {t('Dominant Hand')}
              </label>
              <select
                value={handedness}
                onChange={(e) => setHandedness(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] outline-none"
              >
                {HANDEDNESS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {tData(opt)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-extrabold text-[#101310] dark:text-[#F7F8F4]">
                {t('Preferred Format')}
              </label>
              <select
                value={preferredFormat}
                onChange={(e) => setPreferredFormat(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] outline-none"
              >
                {FORMAT_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {tData(opt)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-extrabold text-[#101310] dark:text-[#F7F8F4]">
                {t('Home Area / Neighborhood')}
              </label>
              <input
                type="text"
                value={homeArea}
                onChange={(e) => setHomeArea(e.target.value)}
                placeholder={t('e.g. Thonglor / Rama IX')}
                className="mt-1.5 w-full rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-2 text-xs font-bold text-[#101310] dark:text-[#F7F8F4] outline-none"
              />
            </div>
          </div>

          <label className="mt-4 flex cursor-pointer items-center justify-between rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-4 py-3">
            <div>
              <p className="text-xs font-black text-[#101310] dark:text-[#F7F8F4]">
                {t('Open to Hitting Partners & Open Games')}
              </p>
              <p className="text-[11px] text-black/55 dark:text-[#F7F8F4]/60">
                {t('Let other players know you are up for casual rallies or fill-in spots.')}
              </p>
            </div>
            <input
              type="checkbox"
              checked={openToMatch}
              onChange={(e) => setOpenToMatch(e.target.checked)}
              className="h-4 w-4 accent-[#81971d]"
            />
          </label>
        </div>

        {/* CARD 3: GEAR I USE */}
        <div className="rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#16171A] p-6 sm:p-8 shadow-sm">
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-[#81971d] dark:text-[#d8ff3e]" />
            <h2 className="text-lg font-black text-[#101310] dark:text-[#F7F8F4]">
              {t('Gear I Use')}
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-black/50 dark:text-[#F7F8F4]/60">
            {t('Add your rackets, paddles, shoes, or string tension setups.')}
          </p>

          <div className="mt-4 flex gap-2">
            <input
              type="text"
              value={gearInput}
              onChange={(e) => setGearInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddGear();
                }
              }}
              placeholder={t('e.g. Yonex Astrox 88D Pro · BG80 @ 27 lbs')}
              className="flex-1 rounded-xl border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3.5 py-2 text-xs font-semibold text-[#101310] dark:text-[#F7F8F4] outline-none focus:border-[#81971d] dark:focus:border-[#d8ff3e]"
            />
            <button
              type="button"
              onClick={handleAddGear}
              className="inline-flex items-center gap-1 rounded-xl bg-[#101310] dark:bg-[#d8ff3e] px-4 py-2 text-xs font-black text-[#d8ff3e] dark:text-[#101310] transition hover:opacity-90"
            >
              <Plus size={14} /> {t('Add')}
            </button>
          </div>

          {gearList.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {gearList.map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center gap-1.5 rounded-full border border-black/15 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-3 py-1 text-xs font-bold text-[#101310] dark:text-[#F7F8F4]"
                >
                  {item}
                  <button
                    type="button"
                    onClick={() =>
                      setGearList((prev) => prev.filter((g) => g !== item))
                    }
                    className="text-black/45 hover:text-red-500"
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* SAVE FOOTER */}
        <div className="flex items-center justify-end gap-3 pt-1">
          {savedToast && (
            <span className="inline-flex items-center gap-1.5 text-xs font-black text-green-600 dark:text-[#d8ff3e]">
              <ShieldCheck size={15} /> {t('Profile saved!')}
            </span>
          )}

          <button
            type="submit"
            disabled={saving || uploadingPhoto}
            className="inline-flex items-center gap-2 rounded-xl bg-[#d8ff3e] px-5 py-2.5 text-xs font-black text-[#101310] border border-black/15 shadow-sm transition hover:bg-[#cbf528] disabled:opacity-50"
          >
            {saving ? (
              <>
                <Loader2 size={14} className="animate-spin" /> {t('Saving...')}
              </>
            ) : (
              <>
                <Check size={14} /> {t('Save Profile')}
              </>
            )}
          </button>
        </div>
      </form>

      {/* LIVE CAMERA CAPTURE MODAL */}
      {cameraOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={closeCamera}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-white/10 bg-white dark:bg-[#16171A] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3">
              <p className="text-sm font-black text-[#101310] dark:text-[#F7F8F4]">
                {t('Take Profile Photo')}
              </p>
              <button
                type="button"
                onClick={closeCamera}
                className="rounded-full p-1 text-black/50 hover:text-black dark:text-white/60 dark:hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-black">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="h-full w-full -scale-x-100 object-cover"
              />
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={closeCamera}
                className="flex-1 rounded-xl border border-black/15 dark:border-white/15 py-2.5 text-xs font-bold text-[#101310] dark:text-[#F7F8F4]"
              >
                {t('Cancel')}
              </button>
              <button
                type="button"
                onClick={captureFromCamera}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#d8ff3e] py-2.5 text-xs font-black text-[#101310]"
              >
                <Camera size={14} /> {t('Capture')}
              </button>
            </div>
          </div>
        </div>
      )}

      <ProfilePhotoEditorModal
        isOpen={photoEditorOpen}
        imageSource={pendingPhotoSource}
        cropShape={photoEditorMode === 'banner' ? 'banner' : 'circle'}
        aspectRatio={photoEditorMode === 'banner' ? 3.2 : 1}
        title={
          photoEditorMode === 'banner'
            ? t('Edit Coach Banner')
            : t('Edit Profile Photo')
        }
        confirmLabel={
          photoEditorMode === 'banner' ? t('Use Banner') : t('Use Photo')
        }
        onCancel={handleClosePhotoEditor}
        onConfirm={handleConfirmEditedPhoto}
      />

      {previewModalOpen && (
        <CoachProfileModal
          coach={
            {
              id: coachRecord?.id || user?.id || 'preview',
              userId: user?.id || null,
              name:
                fullName.trim() ||
                displayName.trim() ||
                user?.email?.split('@')[0] ||
                'Motion Coach',
              nickname:
                displayName.trim() &&
                fullName.trim() &&
                displayName.trim().toLowerCase() !== fullName.trim().toLowerCase()
                  ? displayName.trim()
                  : undefined,
              avatarUrl: avatarUrl || null,
              sport: coachSport,
              hourlyRate: coachRecord?.hourly_rate || null,
              levelsTaught: sports.map((s) => s.level),
              specialties: [],
              areas: homeArea.trim() ? [homeArea.trim()] : [],
              courts: affiliatedVenues
                .map((v) => v.venue_name || '')
                .filter(Boolean),
              whyHireYou: whyHireYou.trim() || bio.trim() || undefined,
              experiences: coachExperiences.map((exp) => ({
                id: exp.id,
                company: exp.organization,
                role: exp.role,
                startDate: exp.startDate,
                endDate: exp.endDate,
                isCurrent: exp.isCurrent,
                description: exp.description,
              })),
              bio: bio.trim() || undefined,
            } as CoachListing
          }
          bannerStyle={bannerStyle}
          bannerUrl={bannerUrl}
          onClose={() => setPreviewModalOpen(false)}
        />
      )}
    </section>
  );
}