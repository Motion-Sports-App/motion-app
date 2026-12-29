'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Contrast,
  FlipHorizontal2,
  Loader2,
  RotateCcw,
  RotateCw,
  Sliders,
  Sparkles,
  Sun,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';

type TransformState = {
  panX: number;
  panY: number;
  zoom: number;
  rotation: number; // multiples of 90
  straighten: number; // -45 to +45
  flipX: boolean;
};

type AdjustState = {
  brightness: number; // -50 to +50
  contrast: number; // -50 to +50
  saturation: number; // -100 to +100
  warmth: number; // -50 to +50
};

type FilterPreset = {
  id: string;
  label: string;
  values: AdjustState;
};

type PointerPoint = { x: number; y: number };
type PointerMap = Map<number, PointerPoint>;

const STAGE_SIZE = 300;
const EXPORT_SIZE = 512;
const MAX_WORKING_SIDE = 1200;

const DEFAULT_TRANSFORM: TransformState = {
  panX: 0,
  panY: 0,
  zoom: 1,
  rotation: 0,
  straighten: 0,
  flipX: false,
};

const DEFAULT_ADJUSTMENTS: AdjustState = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
};

const FILTER_PRESETS: FilterPreset[] = [
  {
    id: 'original',
    label: 'Original',
    values: { brightness: 0, contrast: 0, saturation: 0, warmth: 0 },
  },
  {
    id: 'vibrant',
    label: 'Vibrant',
    values: { brightness: 4, contrast: 12, saturation: 28, warmth: 4 },
  },
  {
    id: 'crisp',
    label: 'Crisp',
    values: { brightness: 6, contrast: 22, saturation: 8, warmth: -2 },
  },
  {
    id: 'warm',
    label: 'Warm',
    values: { brightness: 4, contrast: 6, saturation: 12, warmth: 26 },
  },
  {
    id: 'cool',
    label: 'Cool',
    values: { brightness: 2, contrast: 10, saturation: -4, warmth: -24 },
  },
  {
    id: 'bw',
    label: 'B&W',
    values: { brightness: 4, contrast: 18, saturation: -100, warmth: 0 },
  },
  {
    id: 'moody',
    label: 'Moody',
    values: { brightness: -12, contrast: 20, saturation: -20, warmth: -6 },
  },
];

function computeCoverScale(
  srcW: number,
  srcH: number,
  stageW: number,
  stageH: number,
  angleDeg: number,
  zoom: number
) {
  const rad = (angleDeg * Math.PI) / 180;
  const absCos = Math.abs(Math.cos(rad));
  const absSin = Math.abs(Math.sin(rad));
  const reqW = stageW * absCos + stageH * absSin;
  const reqH = stageW * absSin + stageH * absCos;
  const minScale = Math.max(reqW / srcW, reqH / srcH);
  return {
    rad,
    reqW,
    reqH,
    totalScale: minScale * zoom,
  };
}

function clampPan(
  panX: number,
  panY: number,
  srcW: number,
  srcH: number,
  stageW: number,
  stageH: number,
  angleDeg: number,
  zoom: number
): { panX: number; panY: number } {
  if (!srcW || !srcH) return { panX: 0, panY: 0 };

  const { rad, reqW, reqH, totalScale } = computeCoverScale(
    srcW,
    srcH,
    stageW,
    stageH,
    angleDeg,
    zoom
  );

  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const halfW = (srcW * totalScale) / 2;
  const halfH = (srcH * totalScale) / 2;

  const maxPu = Math.max(0, halfW - reqW / 2);
  const maxPv = Math.max(0, halfH - reqH / 2);

  const pu = Math.max(-maxPu, Math.min(maxPu, panX * cos + panY * sin));
  const pv = Math.max(-maxPv, Math.min(maxPv, -panX * sin + panY * cos));

  return {
    panX: pu * cos - pv * sin,
    panY: pu * sin + pv * cos,
  };
}

function applyPixelAdjustments(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  adj: AdjustState
) {
  if (
    adj.brightness === 0 &&
    adj.contrast === 0 &&
    adj.saturation === 0 &&
    adj.warmth === 0
  ) {
    return;
  }

  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  const bMult = 1 + adj.brightness * 0.006;
  const bAdd = adj.brightness * 0.8;
  const cVal = adj.contrast * 1.6;
  const cFactor = (259 * (cVal + 255)) / (255 * (259 - cVal));
  const sFactor = 1 + adj.saturation / 100;
  const wShift = adj.warmth * 0.65;

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    if (adj.brightness !== 0) {
      r = r * bMult + bAdd;
      g = g * bMult + bAdd;
      b = b * bMult + bAdd;
    }

    if (adj.contrast !== 0) {
      r = (r - 128) * cFactor + 128;
      g = (g - 128) * cFactor + 128;
      b = (b - 128) * cFactor + 128;
    }

    if (adj.warmth !== 0) {
      r += wShift;
      b -= wShift;
    }

    if (adj.saturation !== 0) {
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = luma + (r - luma) * sFactor;
      g = luma + (g - luma) * sFactor;
      b = luma + (b - luma) * sFactor;
    }

    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }

  ctx.putImageData(imageData, 0, 0);
}

function drawComposedCanvas(
  ctx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  outW: number,
  outH: number,
  stageW: number,
  stageH: number,
  transform: TransformState,
  adjustments: AdjustState
) {
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  const angleDeg = transform.rotation + transform.straighten;
  const { rad, totalScale } = computeCoverScale(
    srcW,
    srcH,
    stageW,
    stageH,
    angleDeg,
    transform.zoom
  );
  const ratio = outW / stageW;

  ctx.save();
  ctx.fillStyle = '#0b0b0c';
  ctx.fillRect(0, 0, outW, outH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.translate(
    outW / 2 + transform.panX * ratio,
    outH / 2 + transform.panY * ratio
  );
  ctx.rotate(rad);
  ctx.scale(
    (transform.flipX ? -totalScale : totalScale) * ratio,
    totalScale * ratio
  );
  ctx.drawImage(sourceCanvas, -srcW / 2, -srcH / 2, srcW, srcH);
  ctx.restore();

  applyPixelAdjustments(ctx, outW, outH, adjustments);
}

function drawBannerMaskAndGrid(
  ctx: CanvasRenderingContext2D,
  outW: number,
  outH: number,
  showGrid: boolean
) {
  if (showGrid) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = Math.max(1, outW / 320);

    ctx.beginPath();
    ctx.moveTo(outW / 3, 0);
    ctx.lineTo(outW / 3, outH);
    ctx.moveTo((outW * 2) / 3, 0);
    ctx.lineTo((outW * 2) / 3, outH);
    ctx.moveTo(0, outH / 3);
    ctx.lineTo(outW, outH / 3);
    ctx.moveTo(0, (outH * 2) / 3);
    ctx.lineTo(outW, (outH * 2) / 3);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = Math.max(2, outW / 180);
  ctx.strokeRect(1, 1, outW - 2, outH - 2);
  ctx.restore();
}

function drawCircleMaskAndGrid(
  ctx: CanvasRenderingContext2D,
  outSize: number,
  showGrid: boolean
) {
  const cx = outSize / 2;
  const cy = outSize / 2;
  const radius = outSize / 2;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, outSize, outSize);
  ctx.arc(cx, cy, radius - 1, 0, Math.PI * 2, true);
  ctx.fillStyle = 'rgba(11, 11, 12, 0.58)';
  ctx.fill('evenodd');
  ctx.restore();

  if (showGrid) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 1, 0, Math.PI * 2);
    ctx.clip();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = Math.max(1, outSize / 300);

    const third = outSize / 3;
    const twoThirds = (outSize * 2) / 3;
    ctx.beginPath();
    ctx.moveTo(third, 0);
    ctx.lineTo(third, outSize);
    ctx.moveTo(twoThirds, 0);
    ctx.lineTo(twoThirds, outSize);
    ctx.moveTo(0, third);
    ctx.lineTo(outSize, third);
    ctx.moveTo(0, twoThirds);
    ctx.lineTo(outSize, twoThirds);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius - Math.max(1.5, outSize / 220), 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = Math.max(2, outSize / 150);
  ctx.stroke();
  ctx.restore();
}

export default function ProfilePhotoEditorModal({
  isOpen,
  imageSource,
  cropShape = 'circle',
  aspectRatio = 1,
  title,
  subtitle,
  confirmLabel,
  onCancel,
  onConfirm,
}: {
  isOpen: boolean;
  imageSource: File | Blob | null;
  cropShape?: 'circle' | 'banner';
  aspectRatio?: number;
  title?: string;
  subtitle?: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: (result: { blob: Blob; dataUrl: string }) => Promise<void> | void;
}) {
  const isBanner = cropShape === 'banner';
  const stageW = isBanner ? 384 : STAGE_SIZE;
  const stageH = isBanner ? Math.max(100, Math.round(stageW / aspectRatio)) : STAGE_SIZE;
  const exportW = isBanner ? 1280 : EXPORT_SIZE;
  const exportH = isBanner ? Math.max(240, Math.round(exportW / aspectRatio)) : EXPORT_SIZE;
  const { t, tData, tError } = useLanguage();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const workingCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const workingSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const pointersRef = useRef<PointerMap>(new Map());
  const pinchDistRef = useRef<number | null>(null);

  const [activeTab, setActiveTab] = useState<'crop' | 'adjust'>('crop');
  const [transform, setTransform] = useState<TransformState>(DEFAULT_TRANSFORM);
  const [adjustments, setAdjustments] =
    useState<AdjustState>(DEFAULT_ADJUSTMENTS);
  const [imageReady, setImageReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [isApplying, setIsApplying] = useState(false);
  const [isInteracting, setIsInteracting] = useState(false);

  const resetAll = useCallback(() => {
    setTransform(DEFAULT_TRANSFORM);
    setAdjustments(DEFAULT_ADJUSTMENTS);
    setSubmitError('');
  }, []);

  // Load selected File/Blob into a capped working canvas
  useEffect(() => {
    if (!isOpen || !imageSource) return;

    let cancelled = false;
    setActiveTab('crop');
    setTransform(DEFAULT_TRANSFORM);
    setAdjustments(DEFAULT_ADJUSTMENTS);
    setImageReady(false);
    setLoadError('');
    setSubmitError('');
    setIsApplying(false);
    setIsInteracting(false);
    workingCanvasRef.current = null;
    workingSizeRef.current = { w: 0, h: 0 };
    pointersRef.current.clear();
    pinchDistRef.current = null;

    const objectUrl = URL.createObjectURL(imageSource);
    const img = new Image();

    img.onload = () => {
      if (cancelled) return;
      const srcW = img.naturalWidth || img.width;
      const srcH = img.naturalHeight || img.height;
      if (!srcW || !srcH) {
        setLoadError(t('Could not read image dimensions.'));
        return;
      }

      const scaleDown = Math.min(1, MAX_WORKING_SIDE / Math.max(srcW, srcH));
      const workW = Math.max(1, Math.round(srcW * scaleDown));
      const workH = Math.max(1, Math.round(srcH * scaleDown));

      const canvas = document.createElement('canvas');
      canvas.width = workW;
      canvas.height = workH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setLoadError(t('Canvas editing is unavailable in this browser.'));
        return;
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, workW, workH);

      workingCanvasRef.current = canvas;
      workingSizeRef.current = { w: workW, h: workH };
      setImageReady(true);
    };

    img.onerror = () => {
      if (cancelled) return;
      setLoadError(t('Could not open that image. Please try a JPG, PNG, or WebP file.'));
    };

    img.src = objectUrl;

    return () => {
      cancelled = true;
      URL.revokeObjectURL(objectUrl);
    };
  }, [isOpen, imageSource]);

  // Draw live preview canvas whenever state changes
  useEffect(() => {
    if (!isOpen || !imageReady) return;
    const canvas = previewCanvasRef.current;
    const workingCanvas = workingCanvasRef.current;
    if (!canvas || !workingCanvas) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const outW = Math.round(stageW * dpr);
    const outH = Math.round(stageH * dpr);
    if (canvas.width !== outW || canvas.height !== outH) {
      canvas.width = outW;
      canvas.height = outH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    drawComposedCanvas(ctx, workingCanvas, outW, outH, stageW, stageH, transform, adjustments);
    if (isBanner) {
      drawBannerMaskAndGrid(ctx, outW, outH, isInteracting);
    } else {
      drawCircleMaskAndGrid(ctx, outW, isInteracting);
    }
  }, [isOpen, imageReady, transform, adjustments, isInteracting, isBanner, stageW, stageH]);

  // Lock page scrolling and support Escape key
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isApplying) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isApplying, onCancel]);

  // Non-passive wheel listener for smooth zoom without scrolling the modal
  useEffect(() => {
    if (!isOpen) return;
    const el = stageRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { w, h } = workingSizeRef.current;
      if (!w || !h) return;

      const delta = -e.deltaY * 0.0018;
      setTransform((prev) => {
        const nextZoom = Math.max(1, Math.min(3, prev.zoom + delta));
        const clamped = clampPan(
          prev.panX,
          prev.panY,
          w,
          h,
          stageW,
          stageH,
          prev.rotation + prev.straighten,
          nextZoom
        );
        return { ...prev, zoom: nextZoom, ...clamped };
      });
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [isOpen, imageReady, stageW, stageH]);

  const updateTransformClamped = useCallback(
    (updater: (prev: TransformState) => TransformState) => {
      const { w, h } = workingSizeRef.current;
      setTransform((prev) => {
        const next = updater(prev);
        if (!w || !h) return next;
        const clamped = clampPan(
          next.panX,
          next.panY,
          w,
          h,
          stageW,
          stageH,
          next.rotation + next.straighten,
          next.zoom
        );
        return { ...next, ...clamped };
      });
    },
    [stageW, stageH]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!imageReady || isApplying) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setIsInteracting(true);

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      if (pts[0] && pts[1]) {
        pinchDistRef.current = Math.hypot(
          pts[0].x - pts[1].x,
          pts[0].y - pts[1].y
        );
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const prevPt = pointersRef.current.get(e.pointerId);
    if (!prevPt) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const rect = e.currentTarget.getBoundingClientRect();
    const scaleToStage = rect.width > 0 ? stageW / rect.width : 1;

    if (pointersRef.current.size === 1) {
      const dx = (e.clientX - prevPt.x) * scaleToStage;
      const dy = (e.clientY - prevPt.y) * scaleToStage;
      updateTransformClamped((prev) => ({
        ...prev,
        panX: prev.panX + dx,
        panY: prev.panY + dy,
      }));
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      if (!pts[0] || !pts[1]) return;
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (pinchDistRef.current && pinchDistRef.current > 0) {
        const factor = dist / pinchDistRef.current;
        updateTransformClamped((prev) => ({
          ...prev,
          zoom: Math.max(1, Math.min(3, prev.zoom * factor)),
        }));
      }
      pinchDistRef.current = dist;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchDistRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      setIsInteracting(false);
    }
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore release errors
    }
  };

  const handleConfirm = async () => {
    const workingCanvas = workingCanvasRef.current;
    if (!workingCanvas || !imageReady || isApplying) return;

    setSubmitError('');
    setIsApplying(true);

    try {
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = exportW;
      exportCanvas.height = exportH;
      const ctx = exportCanvas.getContext('2d');
      if (!ctx) {
        throw new Error(t('Photo editing is not supported in this browser.'));
      }

      drawComposedCanvas(ctx, workingCanvas, exportW, exportH, stageW, stageH, transform, adjustments);

      const dataUrl = exportCanvas.toDataURL('image/jpeg', 0.88);
      const blob = await new Promise<Blob>((resolve, reject) => {
        exportCanvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error(t('Could not export image.')))),
          'image/jpeg',
          0.88
        );
      });

      await onConfirm({ blob, dataUrl });
    } catch (err: any) {
      setSubmitError(
        tError(err) || t('Could not apply this photo. Please try again.')
      );
    } finally {
      setIsApplying(false);
    }
  };

  if (!isOpen) return null;

  const isEdited =
    transform.panX !== 0 ||
    transform.panY !== 0 ||
    transform.zoom !== 1 ||
    transform.rotation !== 0 ||
    transform.straighten !== 0 ||
    transform.flipX ||
    adjustments.brightness !== 0 ||
    adjustments.contrast !== 0 ||
    adjustments.saturation !== 0 ||
    adjustments.warmth !== 0;

  const activePresetId =
    FILTER_PRESETS.find(
      (p) =>
        p.values.brightness === adjustments.brightness &&
        p.values.contrast === adjustments.contrast &&
        p.values.saturation === adjustments.saturation &&
        p.values.warmth === adjustments.warmth
    )?.id ?? null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
      onClick={() => {
        if (!isApplying) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('Edit profile photo')}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-3xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#16171A] p-5 sm:p-6 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-black/10 dark:border-white/10 pb-3">
          <div>
            <h2 className="text-base font-black text-[#101310] dark:text-[#F7F8F4]">
              {title || t('Edit Profile Photo')}
            </h2>
            <p className="text-[11px] text-black/50 dark:text-[#F7F8F4]/60">
              {subtitle ||
                (isBanner
                  ? t('Drag to reposition, scroll or pinch to zoom your banner.')
                  : t('Drag to reposition, scroll or pinch to zoom inside the circle.'))}
            </p>
          </div>
          <button
            type="button"
            disabled={isApplying}
            onClick={onCancel}
            aria-label={t('Close photo editor')}
            className="rounded-full p-1.5 text-black/50 hover:bg-black/5 hover:text-black dark:text-white/60 dark:hover:bg-white/10 dark:hover:text-white disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </div>

        {/* Crop Stage */}
        <div className="mt-4 flex flex-col items-center">
          <div
            ref={stageRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ aspectRatio: isBanner ? `${stageW} / ${stageH}` : '1 / 1' }}
            className={`relative w-full ${
              isBanner ? 'max-w-[384px]' : 'max-w-[300px]'
            } overflow-hidden rounded-2xl border border-black/10 dark:border-white/10 bg-[#0b0b0c] touch-none select-none ${
              imageReady ? 'cursor-grab active:cursor-grabbing' : ''
            }`}
          >
            {loadError ? (
              <div className="flex h-full w-full items-center justify-center p-6 text-center text-xs font-bold text-red-400">
                {tData(loadError)}
              </div>
            ) : !imageReady ? (
              <div className="flex h-full w-full items-center justify-center text-white/70">
                <Loader2 size={24} className="animate-spin" />
              </div>
            ) : (
              <canvas
                ref={previewCanvasRef}
                className="block h-full w-full pointer-events-none"
              />
            )}
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="mt-4 flex rounded-2xl border border-black/10 dark:border-white/10 bg-[#f7f8f4] dark:bg-[#0B0B0C] p-1">
          <button
            type="button"
            onClick={() => setActiveTab('crop')}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition ${
              activeTab === 'crop'
                ? 'bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310] shadow-xs'
                : 'text-black/60 dark:text-[#F7F8F4]/70 hover:text-black dark:hover:text-white'
            }`}
          >
            <ZoomIn size={14} /> {t('Crop & Rotate')}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('adjust')}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition ${
              activeTab === 'adjust'
                ? 'bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310] shadow-xs'
                : 'text-black/60 dark:text-[#F7F8F4]/70 hover:text-black dark:hover:text-white'
            }`}
          >
            <Sliders size={14} /> {t('Filters & Light')}
          </button>
        </div>

        {/* Tab Body */}
        {activeTab === 'crop' ? (
          <div className="mt-4 space-y-4">
            {/* Zoom */}
            <div>
              <div className="flex items-center justify-between text-xs font-bold text-[#101310] dark:text-[#F7F8F4]">
                <span>{t('Zoom')}</span>
                <span className="font-mono text-[11px] text-black/55 dark:text-[#F7F8F4]/65">
                  {transform.zoom.toFixed(2)}×
                </span>
              </div>
              <div className="mt-1.5 flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={!imageReady}
                  onClick={() =>
                    updateTransformClamped((prev) => ({
                      ...prev,
                      zoom: Math.max(1, Number((prev.zoom - 0.15).toFixed(2))),
                    }))
                  }
                  aria-label={t('Zoom out')}
                  className="rounded-lg p-1 text-black/60 hover:bg-black/5 dark:text-white/65 dark:hover:bg-white/10 disabled:opacity-40"
                >
                  <ZoomOut size={15} />
                </button>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.01}
                  disabled={!imageReady}
                  value={transform.zoom}
                  onChange={(e) => {
                    const nextZoom = Number(e.target.value);
                    updateTransformClamped((prev) => ({
                      ...prev,
                      zoom: nextZoom,
                    }));
                  }}
                  className="w-full cursor-pointer accent-[#ff5a36]"
                />
                <button
                  type="button"
                  disabled={!imageReady}
                  onClick={() =>
                    updateTransformClamped((prev) => ({
                      ...prev,
                      zoom: Math.min(3, Number((prev.zoom + 0.15).toFixed(2))),
                    }))
                  }
                  aria-label={t('Zoom in')}
                  className="rounded-lg p-1 text-black/60 hover:bg-black/5 dark:text-white/65 dark:hover:bg-white/10 disabled:opacity-40"
                >
                  <ZoomIn size={15} />
                </button>
              </div>
            </div>

            {/* Straighten */}
            <div>
              <div className="flex items-center justify-between text-xs font-bold text-[#101310] dark:text-[#F7F8F4]">
                <span>{t('Straighten')}</span>
                <button
                  type="button"
                  onClick={() =>
                    updateTransformClamped((prev) => ({
                      ...prev,
                      straighten: 0,
                    }))
                  }
                  title={t('Reset straighten angle')}
                  className="font-mono text-[11px] text-black/55 hover:text-[#ff5a36] dark:text-[#F7F8F4]/65"
                >
                  {transform.straighten > 0
                    ? `+${transform.straighten}°`
                    : `${transform.straighten}°`}
                </button>
              </div>
              <input
                type="range"
                min={-45}
                max={45}
                step={1}
                disabled={!imageReady}
                value={transform.straighten}
                onPointerDown={() => setIsInteracting(true)}
                onPointerUp={() => setIsInteracting(false)}
                onPointerCancel={() => setIsInteracting(false)}
                onChange={(e) => {
                  const nextAngle = Number(e.target.value);
                  updateTransformClamped((prev) => ({
                    ...prev,
                    straighten: nextAngle,
                  }));
                }}
                className="mt-1.5 w-full cursor-pointer accent-[#ff5a36]"
              />
            </div>

            {/* Rotate & Flip Buttons */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={!imageReady}
                onClick={() =>
                  updateTransformClamped((prev) => ({
                    ...prev,
                    rotation: (prev.rotation - 90 + 360) % 360,
                  }))
                }
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-black/15 dark:border-white/15 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-2.5 py-2 text-xs font-extrabold text-[#101310] dark:text-[#F7F8F4] transition hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40"
              >
                <RotateCcw size={14} /> -90°
              </button>
              <button
                type="button"
                disabled={!imageReady}
                onClick={() =>
                  updateTransformClamped((prev) => ({
                    ...prev,
                    rotation: (prev.rotation + 90) % 360,
                  }))
                }
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-black/15 dark:border-white/15 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-2.5 py-2 text-xs font-extrabold text-[#101310] dark:text-[#F7F8F4] transition hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40"
              >
                <RotateCw size={14} /> +90°
              </button>
              <button
                type="button"
                disabled={!imageReady}
                onClick={() =>
                  setTransform((prev) => ({ ...prev, flipX: !prev.flipX }))
                }
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-extrabold transition disabled:opacity-40 ${
                  transform.flipX
                    ? 'border-[#101310] dark:border-[#d8ff3e] bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310]'
                    : 'border-black/15 dark:border-white/15 bg-[#f7f8f4] dark:bg-[#0B0B0C] text-[#101310] dark:text-[#F7F8F4] hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                <FlipHorizontal2 size={14} /> {t('Flip')}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-3.5">
            {/* Presets */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {FILTER_PRESETS.map((preset) => {
                const isActive = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={!imageReady}
                    onClick={() => setAdjustments({ ...preset.values })}
                    className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-black transition disabled:opacity-40 ${
                      isActive
                        ? 'border-[#101310] dark:border-[#d8ff3e] bg-[#101310] dark:bg-[#d8ff3e] text-[#d8ff3e] dark:text-[#101310]'
                        : 'border-black/15 dark:border-white/15 bg-[#f7f8f4] dark:bg-[#0B0B0C] text-black/70 dark:text-[#F7F8F4]/75 hover:border-black/35'
                    }`}
                  >
                    {tData(preset.label)}
                  </button>
                );
              })}
            </div>

            {/* Sliders */}
            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between text-xs font-bold text-[#101310] dark:text-[#F7F8F4]">
                  <span className="inline-flex items-center gap-1.5">
                    <Sun size={13} /> {t('Brightness')}
                  </span>
                  <span className="font-mono text-[11px] text-black/55 dark:text-[#F7F8F4]/65">
                    {adjustments.brightness}
                  </span>
                </div>
                <input
                  type="range"
                  min={-50}
                  max={50}
                  step={1}
                  disabled={!imageReady}
                  value={adjustments.brightness}
                  onChange={(e) =>
                    setAdjustments((prev) => ({
                      ...prev,
                      brightness: Number(e.target.value),
                    }))
                  }
                  className="mt-1 w-full cursor-pointer accent-[#ff5a36]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-bold text-[#101310] dark:text-[#F7F8F4]">
                  <span className="inline-flex items-center gap-1.5">
                    <Contrast size={13} /> {t('Contrast')}
                  </span>
                  <span className="font-mono text-[11px] text-black/55 dark:text-[#F7F8F4]/65">
                    {adjustments.contrast}
                  </span>
                </div>
                <input
                  type="range"
                  min={-50}
                  max={50}
                  step={1}
                  disabled={!imageReady}
                  value={adjustments.contrast}
                  onChange={(e) =>
                    setAdjustments((prev) => ({
                      ...prev,
                      contrast: Number(e.target.value),
                    }))
                  }
                  className="mt-1 w-full cursor-pointer accent-[#ff5a36]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-bold text-[#101310] dark:text-[#F7F8F4]">
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles size={13} /> {t('Saturation')}
                  </span>
                  <span className="font-mono text-[11px] text-black/55 dark:text-[#F7F8F4]/65">
                    {adjustments.saturation}
                  </span>
                </div>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  step={1}
                  disabled={!imageReady}
                  value={adjustments.saturation}
                  onChange={(e) =>
                    setAdjustments((prev) => ({
                      ...prev,
                      saturation: Number(e.target.value),
                    }))
                  }
                  className="mt-1 w-full cursor-pointer accent-[#ff5a36]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-bold text-[#101310] dark:text-[#F7F8F4]">
                  <span>{t('Warmth')}</span>
                  <span className="font-mono text-[11px] text-black/55 dark:text-[#F7F8F4]/65">
                    {adjustments.warmth}
                  </span>
                </div>
                <input
                  type="range"
                  min={-50}
                  max={50}
                  step={1}
                  disabled={!imageReady}
                  value={adjustments.warmth}
                  onChange={(e) =>
                    setAdjustments((prev) => ({
                      ...prev,
                      warmth: Number(e.target.value),
                    }))
                  }
                  className="mt-1 w-full cursor-pointer accent-[#ff5a36]"
                />
              </div>
            </div>
          </div>
        )}

        {submitError && (
          <p className="mt-3 text-xs font-bold text-red-600 dark:text-red-400">
            {tData(submitError)}
          </p>
        )}

        {/* Footer Actions */}
        <div className="mt-5 flex items-center justify-between gap-2 border-t border-black/10 dark:border-white/10 pt-4">
          <button
            type="button"
            disabled={!isEdited || isApplying}
            onClick={resetAll}
            className="text-xs font-bold text-black/55 hover:text-black dark:text-[#F7F8F4]/60 dark:hover:text-white disabled:opacity-35"
          >
            {t('Reset')}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isApplying}
              onClick={onCancel}
              className="rounded-xl border border-black/15 dark:border-white/15 bg-[#f7f8f4] dark:bg-[#0B0B0C] px-4 py-2 text-xs font-extrabold text-[#101310] dark:text-[#F7F8F4] transition hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-50"
            >
              {t('Cancel')}
            </button>
            <button
              type="button"
              disabled={!imageReady || Boolean(loadError) || isApplying}
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#d8ff3e] px-4 py-2 text-xs font-black text-[#101310] border border-black/15 dark:border-transparent transition hover:bg-[#c9f02e] disabled:opacity-50"
            >
              {isApplying ? (
                <>
                  <Loader2 size={14} className="animate-spin" /> {t('Applying...')}
                </>
              ) : (
                <>
                  <Check size={14} /> {confirmLabel || t('Use Photo')}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}