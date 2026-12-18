import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Loader2, Lock, Plus, Trash2 } from 'lucide-react';
import { WorkspaceLayout } from './components/WorkspaceLayout';
import { PosterCanvas, THEME_OPTIONS } from './components/PosterCanvas';
import {
  CLASSIC_REFERENCE_STATEMENTS,
  MAX_BREATHING_CUE_LENGTH,
  MAX_STATEMENTS,
  MAX_STATEMENT_LENGTH,
  MAX_SUBTITLE_LENGTH,
  MAX_TITLE_LENGTH,
  MIN_STATEMENTS,
  STATEMENT_PRESETS,
  type StatementPreset,
} from './data/presets';
import type {
  FrameStyle,
  HostContext,
  HostTier,
  PaperSize,
  ThemeId,
  ToastNotice,
} from './types/print';
import {
  DEFAULT_HOST_CONTEXT,
  EXPORT_FALLBACK_TIMEOUT_MS,
  PAPER_CONFIGS,
  createExportRequestId,
  exportSvgStream,
  formatBytes,
  hasReceivedHostInit,
  isStandaloneWindow,
  subscribeExportComplete,
  subscribeHostInit,
} from './utils/printBridge';
import { buildStorageKey, usePersistedFormState } from './utils/formStorage';

const TOOL_SLUG = 'anxiety-coping-statements-poster-maker';
const FORM_STORAGE_KEY = buildStorageKey(TOOL_SLUG, 1);
const SHEET_PAGE_COUNT = 1;

interface PosterFormState extends Record<string, unknown> {
  title: string;
  subtitle: string;
  statements: string[];
  paperSize: PaperSize;
  themeId: ThemeId;
  frameStyle: FrameStyle;
  showBreathingCue: boolean;
  breathingCueText: string;
}

const DEFAULT_FORM_STATE: PosterFormState = {
  title: 'ANXIETY COPING',
  subtitle: 'statements',
  statements: [...CLASSIC_REFERENCE_STATEMENTS],
  paperSize: 'letter',
  themeId: 'ink-saver',
  frameStyle: 'none',
  showBreathingCue: false,
  breathingCueText: 'INHALE 4S  ·  HOLD 4S  ·  EXHALE 6S',
};

const VALID_THEME_IDS = new Set<ThemeId>(THEME_OPTIONS.map((option) => option.id));
const VALID_FRAME_STYLES = new Set<FrameStyle>(['none', 'hairline', 'double']);

const FRAME_STYLE_OPTIONS: { id: FrameStyle; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'hairline', label: 'Hairline' },
  { id: 'double', label: 'Double' },
];

function sanitizeFormState(
  raw: Record<string, unknown>,
  defaults: PosterFormState
): PosterFormState {
  const title =
    typeof raw.title === 'string'
      ? raw.title.slice(0, MAX_TITLE_LENGTH)
      : defaults.title;
  const subtitle =
    typeof raw.subtitle === 'string'
      ? raw.subtitle.slice(0, MAX_SUBTITLE_LENGTH)
      : defaults.subtitle;

  let statements = defaults.statements;
  if (Array.isArray(raw.statements)) {
    const cleaned = raw.statements
      .filter((item): item is string => typeof item === 'string')
      .slice(0, MAX_STATEMENTS)
      .map((item) => item.slice(0, MAX_STATEMENT_LENGTH));
    if (cleaned.length >= MIN_STATEMENTS) {
      statements = cleaned;
    }
  }

  const paperSize: PaperSize =
    raw.paperSize === 'letter' || raw.paperSize === 'a4'
      ? raw.paperSize
      : defaults.paperSize;

  const themeId: ThemeId =
    typeof raw.themeId === 'string' && VALID_THEME_IDS.has(raw.themeId as ThemeId)
      ? (raw.themeId as ThemeId)
      : defaults.themeId;

  const frameStyle: FrameStyle =
    typeof raw.frameStyle === 'string' &&
    VALID_FRAME_STYLES.has(raw.frameStyle as FrameStyle)
      ? (raw.frameStyle as FrameStyle)
      : defaults.frameStyle;

  const showBreathingCue =
    typeof raw.showBreathingCue === 'boolean'
      ? raw.showBreathingCue
      : defaults.showBreathingCue;

  const breathingCueText =
    typeof raw.breathingCueText === 'string'
      ? raw.breathingCueText.slice(0, MAX_BREATHING_CUE_LENGTH)
      : defaults.breathingCueText;

  return {
    title,
    subtitle,
    statements,
    paperSize,
    themeId,
    frameStyle,
    showBreathingCue,
    breathingCueText,
  };
}

function toSafeFilename(rawTitle: string, rawSubtitle: string): string {
  const combined = `${rawTitle.trim()} ${rawSubtitle.trim()}`.trim();
  const slug = combined
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${slug || TOOL_SLUG}.pdf`;
}

export default function App() {
  const [formState, setFormState] = usePersistedFormState(
    FORM_STORAGE_KEY,
    DEFAULT_FORM_STATE,
    sanitizeFormState
  );
  const {
    title,
    subtitle,
    statements,
    paperSize,
    themeId,
    frameStyle,
    showBreathingCue,
    breathingCueText,
  } = formState;
  const pageCount = SHEET_PAGE_COUNT;

  const updateFormField = useCallback(
    <K extends keyof PosterFormState>(field: K, value: PosterFormState[K]) => {
      setFormState((prev) =>
        prev[field] === value ? prev : { ...prev, [field]: value }
      );
    },
    [setFormState]
  );

  const [hostContext, setHostContext] = useState<HostContext>(DEFAULT_HOST_CONTEXT);
  const showDevTierToggle = useMemo(
    () => import.meta.env.DEV && isStandaloneWindow(),
    []
  );
  const [devTierOverride, setDevTierOverride] = useState<HostTier | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const svgRefs = useRef<(SVGSVGElement | null)[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const isExportingRef = useRef(false);
  const activeExportRef = useRef<{
    requestId: string;
    filename: string;
    pageCount: number;
    paperLabel: string;
  } | null>(null);
  const exportTimerRef = useRef<number | null>(null);
  const exportRafRef = useRef<number | null>(null);
  const afterPrintCleanupRef = useRef<(() => void) | null>(null);

  const clearExportPending = useCallback(() => {
    if (exportTimerRef.current !== null) {
      window.clearTimeout(exportTimerRef.current);
      exportTimerRef.current = null;
    }
    if (exportRafRef.current !== null) {
      window.cancelAnimationFrame(exportRafRef.current);
      exportRafRef.current = null;
    }
    if (afterPrintCleanupRef.current) {
      afterPrintCleanupRef.current();
      afterPrintCleanupRef.current = null;
    }
  }, []);

  useEffect(() => {
    return subscribeHostInit((incoming) => {
      setHostContext(incoming);
    });
  }, []);

  useEffect(() => {
    svgRefs.current.length = pageCount;
  }, [pageCount]);

  useEffect(() => {
    return () => {
      clearExportPending();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [clearExportPending]);

  const showToast = useCallback((notice: Omit<ToastNotice, 'id'>) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), ...notice });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 5500);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const finishExport = useCallback(
    (notice?: Omit<ToastNotice, 'id'>) => {
      clearExportPending();
      activeExportRef.current = null;
      isExportingRef.current = false;
      setIsExporting(false);
      if (notice) {
        showToast(notice);
      }
    },
    [clearExportPending, showToast]
  );

  useEffect(() => {
    return subscribeExportComplete((event) => {
      if (!isExportingRef.current) {
        return;
      }
      const active = activeExportRef.current;
      if (event.requestId && active?.requestId && event.requestId !== active.requestId) {
        return;
      }

      if (event.status === 'error') {
        finishExport({
          tone: 'error',
          title: 'PDF export failed',
          detail:
            event.message ?? 'Unable to generate your vector PDF. Please try again.',
        });
        return;
      }

      if (event.status === 'cancelled') {
        finishExport(
          event.message
            ? {
                tone: 'info',
                title: 'Export cancelled',
                detail: event.message,
              }
            : undefined
        );
        return;
      }

      const pageWord = active?.pageCount === 1 ? 'page' : 'pages';
      finishExport({
        tone: 'success',
        title: 'Vector PDF downloaded',
        detail:
          event.message ??
          (active
            ? `${active.filename} · ${active.pageCount} ${pageWord} · ${active.paperLabel}`
            : 'Your vector PDF is ready.'),
      });
    });
  }, [finishExport]);

  const handleRegisterSvg = useCallback((pageIndex: number, el: SVGSVGElement | null) => {
    svgRefs.current[pageIndex] = el;
  }, []);

  const handleApplyPreset = useCallback(
    (preset: StatementPreset) => {
      setFormState((prev) => ({
        ...prev,
        title: preset.title,
        subtitle: preset.subtitle,
        breathingCueText: preset.breathingCueText,
        statements: [...preset.statements],
      }));
      showToast({
        tone: 'info',
        title: `${preset.label} preset loaded`,
        detail: `Loaded ${preset.statements.length} curated coping statements. You can edit any line below.`,
      });
    },
    [setFormState, showToast]
  );

  const handleUpdateStatement = useCallback(
    (index: number, nextValue: string) => {
      const clamped = nextValue.slice(0, MAX_STATEMENT_LENGTH);
      setFormState((prev) => {
        if (prev.statements[index] === clamped) {
          return prev;
        }
        const nextStatements = [...prev.statements];
        nextStatements[index] = clamped;
        return { ...prev, statements: nextStatements };
      });
    },
    [setFormState]
  );

  const handleAddStatement = useCallback(() => {
    setFormState((prev) => {
      if (prev.statements.length >= MAX_STATEMENTS) {
        return prev;
      }
      return {
        ...prev,
        statements: [...prev.statements, 'I TAKE ONE CALM BREATH AT A TIME'],
      };
    });
  }, [setFormState]);

  const handleRemoveStatement = useCallback(
    (index: number) => {
      setFormState((prev) => {
        if (prev.statements.length <= MIN_STATEMENTS) {
          return prev;
        }
        return {
          ...prev,
          statements: prev.statements.filter((_, idx) => idx !== index),
        };
      });
    },
    [setFormState]
  );

  const handleReset = useCallback(() => {
    setFormState({
      ...DEFAULT_FORM_STATE,
      statements: [...CLASSIC_REFERENCE_STATEMENTS],
    });
    showToast({
      tone: 'info',
      title: 'Poster reset',
      detail:
        'Restored the 9 classic anxiety coping statements, US Letter paper, and Ink Saver theme.',
    });
  }, [setFormState, showToast]);

  const activePresetId = useMemo(() => {
    const matched = STATEMENT_PRESETS.find(
      (preset) =>
        preset.title === title &&
        preset.subtitle === subtitle &&
        preset.statements.length === statements.length &&
        preset.statements.every((line, idx) => line === statements[idx])
    );
    return matched?.id ?? null;
  }, [title, subtitle, statements]);

  const paper = PAPER_CONFIGS[paperSize];
  const activeTheme =
    THEME_OPTIONS.find((option) => option.id === themeId) ?? THEME_OPTIONS[0];
  const effectiveTier: HostTier =
    showDevTierToggle && devTierOverride !== null ? devTierOverride : hostContext.tier;
  const showProLock = activeTheme.isPro && effectiveTier === 'free';

  const handleExport = () => {
    if (isExportingRef.current) {
      return;
    }

    const requestId = createExportRequestId();
    const filename = toSafeFilename(title, subtitle);
    const activePaper = paper;
    const isProTheme = activeTheme.isPro;

    isExportingRef.current = true;
    setIsExporting(true);
    activeExportRef.current = {
      requestId,
      filename,
      pageCount,
      paperLabel: activePaper.shortLabel,
    };

    exportRafRef.current = window.requestAnimationFrame(() => {
      exportRafRef.current = window.requestAnimationFrame(() => {
        exportRafRef.current = null;
        if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
          return;
        }

        let result;
        try {
          const activeRefs = svgRefs.current.slice(0, pageCount);
          result = exportSvgStream(activeRefs, {
            pageSize: activePaper.id,
            widthPt: activePaper.widthPt,
            heightPt: activePaper.heightPt,
            filename,
            isProTheme,
            requestId,
          });
        } catch {
          finishExport({
            tone: 'error',
            title: 'PDF export failed',
            detail: 'Unable to serialize vector poster for export. Please try again.',
          });
          return;
        }

        if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
          return;
        }

        if (result.pageCount === 0) {
          finishExport({
            tone: 'error',
            title: 'No printable vector poster found',
            detail: 'Unable to serialize SVG stream from the preview stage.',
          });
          return;
        }

        const sizeLabel = formatBytes(result.totalBytes);
        const proFlag = isProTheme ? 'Pro theme' : 'Free theme';
        const pageWord = result.pageCount === 1 ? 'page' : 'pages';

        const shouldUseDevPdfDownload =
          import.meta.env.DEV &&
          (result.mode === 'standalone' ||
            (result.mode === 'iframe' && !hasReceivedHostInit()));

        if (import.meta.env.DEV && shouldUseDevPdfDownload) {
          void (async () => {
            try {
              const { exportDevVectorPdf } = await import('./utils/devPdfExport');
              const pdfResult = await exportDevVectorPdf(result.payload);
              if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
                return;
              }
              finishExport({
                tone: 'success',
                title: 'Vector PDF downloaded',
                detail: `${pdfResult.filename} · ${pdfResult.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${formatBytes(pdfResult.pdfBytes)}`,
              });
            } catch {
              if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
                return;
              }
              finishExport({
                tone: 'error',
                title: 'PDF export failed',
                detail: 'Unable to compile your vector PDF in dev mode. Please try again.',
              });
            }
          })();
          return;
        }

        if (result.mode === 'standalone') {
          const completeStandalone = () => {
            finishExport({
              tone: 'success',
              title: 'Vector SVG stream generated',
              detail: `${result.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${proFlag} · ${sizeLabel}`,
            });
          };

          const handleAfterPrint = () => {
            completeStandalone();
          };
          window.addEventListener('afterprint', handleAfterPrint, { once: true });
          afterPrintCleanupRef.current = () => {
            window.removeEventListener('afterprint', handleAfterPrint);
          };

          if (typeof window.print === 'function') {
            window.print();
          }

          exportTimerRef.current = window.setTimeout(() => {
            completeStandalone();
          }, 500);
          return;
        }

        const bridgeTitle =
          result.mode === 'iframe'
            ? 'Sent to PrintReady host'
            : result.mode === 'android'
              ? 'Sent to Android print bridge'
              : 'Sent to iOS print bridge';

        exportTimerRef.current = window.setTimeout(() => {
          finishExport({
            tone: 'info',
            title: bridgeTitle,
            detail: `${result.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${sizeLabel}`,
          });
        }, EXPORT_FALLBACK_TIMEOUT_MS);
      });
    });
  };

  const headerActions = (
    <>
      <span className="text-xs font-medium text-slate-500 sm:hidden">Paper Size</span>

      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {showDevTierToggle ? (
          <div
            role="group"
            aria-label="Simulate host tier"
            className="inline-flex items-center gap-0.5 p-1 bg-slate-200/70 sm:bg-slate-100 border border-slate-200/90 sm:border-slate-200/80 rounded-xl shrink-0"
          >
            {(['free', 'pro'] as const).map((tierValue) => {
              const active = effectiveTier === tierValue;
              return (
                <button
                  key={tierValue}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDevTierOverride(tierValue)}
                  className={`min-h-[28px] sm:min-h-[30px] px-2.5 py-1 rounded-lg text-xs font-medium capitalize transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    active
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tierValue}
                </button>
              );
            })}
          </div>
        ) : null}

        {/* Paper Size Selector (top bar across desktop & mobile) */}
        <div
          role="group"
          aria-label="Paper size"
          className="inline-flex items-center gap-0.5 p-1 bg-slate-200/70 sm:bg-slate-100 border border-slate-200/90 sm:border-slate-200/80 rounded-xl shrink-0"
        >
          {(['letter', 'a4'] as PaperSize[]).map((sizeKey) => {
            const cfg = PAPER_CONFIGS[sizeKey];
            const isSelected = paperSize === sizeKey;
            return (
              <button
                key={sizeKey}
                type="button"
                aria-pressed={isSelected}
                onClick={() => updateFormField('paperSize', sizeKey)}
                className={`min-h-[28px] sm:min-h-[30px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isSelected
                    ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cfg.shortLabel}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );

  const primaryAction = (
    <button
      type="button"
      onClick={handleExport}
      disabled={isExporting}
      aria-busy={isExporting}
      className="w-full lg:w-auto lg:min-w-[204px] min-h-[42px] lg:min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 active:bg-slate-950 disabled:bg-slate-900/75 disabled:text-white/90 disabled:hover:bg-slate-900/75 disabled:cursor-not-allowed shadow-xs transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap touch-manipulation cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
    >
      {isExporting ? (
        <Loader2 className="w-4 h-4 text-slate-200 shrink-0 animate-spin" aria-hidden="true" />
      ) : showProLock ? (
        <Lock className="w-4 h-4 text-slate-300 shrink-0" aria-hidden="true" />
      ) : (
        <Download className="w-4 h-4 text-slate-200 shrink-0" aria-hidden="true" />
      )}
      <span className="truncate">
        {isExporting ? 'Generating PDF...' : 'Download Vector PDF'}
      </span>
    </button>
  );

  const controls = (
    <>
      {/* 1. Poster Header & Presets */}
      <section aria-labelledby="section-header" className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-header" className="text-xs font-semibold text-slate-900">
            1. Poster Header &amp; Presets
          </h2>
          <button
            type="button"
            onClick={handleReset}
            className="text-xs font-medium text-slate-400 hover:text-slate-900 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 rounded px-1 py-0.5"
          >
            Reset
          </button>
        </div>

        {/* Preset Packs */}
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-slate-700 block">
            Statement Presets
          </span>
          <div
            role="group"
            aria-label="Statement preset packs"
            className="grid grid-cols-2 gap-2"
          >
            {STATEMENT_PRESETS.map((preset) => {
              const isSelected = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleApplyPreset(preset)}
                  className={`px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    isSelected
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-slate-50/70 text-slate-800 hover:border-slate-300 hover:bg-slate-100/70'
                  }`}
                >
                  <span className="text-xs font-semibold block truncate">
                    {preset.label}
                  </span>
                  <span
                    className={`text-[11px] block truncate mt-0.5 ${
                      isSelected ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {preset.description}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="poster-title" className="text-xs font-medium text-slate-700">
              Poster Title
            </label>
            <span className="text-[11px] text-slate-400 font-mono font-tabular">
              {title.length}/{MAX_TITLE_LENGTH}
            </span>
          </div>
          <input
            id="poster-title"
            type="text"
            value={title}
            maxLength={MAX_TITLE_LENGTH}
            onChange={(e) => updateFormField('title', e.target.value)}
            placeholder="ANXIETY COPING"
            className="w-full min-h-[40px] px-3 py-2 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="poster-subtitle" className="text-xs font-medium text-slate-700">
              Accent Subtitle
            </label>
            <span className="text-[11px] text-slate-400 font-mono font-tabular">
              {subtitle.length}/{MAX_SUBTITLE_LENGTH}
            </span>
          </div>
          <input
            id="poster-subtitle"
            type="text"
            value={subtitle}
            maxLength={MAX_SUBTITLE_LENGTH}
            onChange={(e) => updateFormField('subtitle', e.target.value)}
            placeholder="statements"
            className="w-full min-h-[40px] px-3 py-2 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
          />
        </div>
      </section>

      <div className="border-t border-slate-100" />

      {/* 2. Coping Statements */}
      <section aria-labelledby="section-statements" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-statements" className="text-xs font-semibold text-slate-900">
            2. Coping Statements
          </h2>
          <span className="text-[11px] text-slate-500 font-mono font-tabular">
            {statements.length}/{MAX_STATEMENTS}
          </span>
        </div>

        <div className="space-y-2">
          {statements.map((line, index) => (
            <div key={index} className="flex items-center gap-1.5">
              <span
                className="w-5 text-[11px] font-mono font-tabular text-slate-400 text-right shrink-0 select-none"
                aria-hidden="true"
              >
                {index + 1}.
              </span>
              <input
                type="text"
                value={line}
                maxLength={MAX_STATEMENT_LENGTH}
                aria-label={`Coping statement ${index + 1}`}
                onChange={(e) => handleUpdateStatement(index, e.target.value)}
                placeholder="Enter a calming affirmation..."
                className="flex-1 min-w-0 min-h-[38px] px-3 py-1.5 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
              />
              <button
                type="button"
                onClick={() => handleRemoveStatement(index)}
                disabled={statements.length <= MIN_STATEMENTS}
                aria-label={`Remove statement ${index + 1}`}
                className="w-9 h-9 rounded-xl border border-slate-200 bg-white text-slate-400 hover:text-red-600 hover:border-red-200 hover:bg-red-50/50 disabled:opacity-35 disabled:hover:text-slate-400 disabled:hover:border-slate-200 disabled:hover:bg-white disabled:cursor-not-allowed inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={handleAddStatement}
          disabled={statements.length >= MAX_STATEMENTS}
          className="w-full min-h-[38px] px-3 py-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 text-xs font-semibold text-slate-700 hover:border-slate-900 hover:text-slate-900 hover:bg-slate-100/60 disabled:opacity-45 disabled:hover:border-slate-300 disabled:hover:text-slate-700 disabled:hover:bg-slate-50/60 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>
            {statements.length >= MAX_STATEMENTS
              ? `Maximum ${MAX_STATEMENTS} Statements Reached`
              : 'Add Statement'}
          </span>
        </button>
      </section>

      <div className="border-t border-slate-100" />

      {/* 3. Poster Layout */}
      <section aria-labelledby="section-layout" className="space-y-3.5">
        <h2 id="section-layout" className="text-xs font-semibold text-slate-900">
          3. Poster Layout
        </h2>

        <div className="space-y-1.5">
          <span className="text-xs font-medium text-slate-700 block">
            Border Frame
          </span>
          <div
            role="group"
            aria-label="Border frame style"
            className="grid grid-cols-3 gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl"
          >
            {FRAME_STYLE_OPTIONS.map((option) => {
              const isSelected = frameStyle === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => updateFormField('frameStyle', option.id)}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    isSelected
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <label
                htmlFor="breathing-cue-toggle"
                className="text-xs font-medium text-slate-700 block"
              >
                Breathing Cue Footer
              </label>
              <p className="text-[11px] text-slate-500 leading-snug">
                Add a gentle grounding prompt at the bottom
              </p>
            </div>
            <button
              id="breathing-cue-toggle"
              type="button"
              role="switch"
              aria-checked={showBreathingCue}
              onClick={() => updateFormField('showBreathingCue', !showBreathingCue)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                showBreathingCue ? 'bg-slate-900' : 'bg-slate-200'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                  showBreathingCue ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {showBreathingCue ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="breathing-cue-text"
                  className="text-xs font-medium text-slate-700"
                >
                  Footer Cue Text
                </label>
                <span className="text-[11px] text-slate-400 font-mono font-tabular">
                  {breathingCueText.length}/{MAX_BREATHING_CUE_LENGTH}
                </span>
              </div>
              <input
                id="breathing-cue-text"
                type="text"
                value={breathingCueText}
                maxLength={MAX_BREATHING_CUE_LENGTH}
                onChange={(e) => updateFormField('breathingCueText', e.target.value)}
                placeholder="INHALE 4S · HOLD 4S · EXHALE 6S"
                className="w-full min-h-[40px] px-3 py-2 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
              />
            </div>
          ) : null}
        </div>
      </section>

      <div className="border-t border-slate-100" />

      {/* 4. Print Themes */}
      <section aria-labelledby="section-theme" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-theme" className="text-xs font-semibold text-slate-900">
            4. Print Themes
          </h2>
          <span className="text-[11px] text-slate-500 whitespace-nowrap">
            Live preview
          </span>
        </div>

        <div role="radiogroup" aria-label="Print theme" className="space-y-2.5">
          {THEME_OPTIONS.map((option) => {
            const isSelected = themeId === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => updateFormField('themeId', option.id)}
                className={`w-full p-3 rounded-xl border-2 text-left transition-colors flex items-center gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isSelected
                    ? 'border-slate-900 bg-slate-50/90 shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                }`}
              >
                {/* Left Swatch Preview Tile */}
                <div
                  className="w-10 h-10 rounded-lg border border-slate-200 bg-white flex items-center justify-center shrink-0"
                  aria-hidden="true"
                >
                  <div className="flex items-center gap-1">
                    {option.swatchClasses.map((bgClass, idx) => (
                      <span
                        key={idx}
                        className={`w-2 h-5 rounded-xs border border-slate-900/10 block ${bgClass}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-900 whitespace-nowrap">
                      {option.name}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span
                      className={`text-[11px] font-medium whitespace-nowrap ${
                        option.isPro ? 'text-slate-700' : 'text-slate-500'
                      }`}
                    >
                      {option.isPro ? 'Pro' : 'Free'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">
                    {option.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </>
  );

  const proNotice = showProLock ? (
    <div className="bg-amber-50/90 border-b border-amber-200/90 px-4 sm:px-6 py-2 flex items-center gap-2 text-xs text-amber-950">
      <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
      <p className="leading-snug min-w-0">
        <span className="font-semibold">Pro Theme</span>
        <span aria-hidden="true" className="mx-1.5 text-amber-400">
          ·
        </span>
        <span>Free to preview, Pro required to download.</span>
      </p>
    </div>
  ) : undefined;

  const printGuide = (
    <section
      aria-labelledby="print-guide-heading"
      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 text-xs text-slate-600"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
        <h2 id="print-guide-heading" className="text-sm font-semibold text-slate-900">
          Print &amp; Framing Guide
        </h2>
        <span className="text-[11px] text-slate-500 font-tabular">
          Recommended · 65–100 lb (176–270 gsm) matte cardstock
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 leading-relaxed">
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            1. Print at 100% / Actual Size
          </strong>
          Disable &ldquo;Fit to Page&rdquo; or &ldquo;Shrink to Fit&rdquo; so poster typography and
          borders align cleanly with standard US Letter or A4 frames.
        </div>
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            2. Frame-Safe 36 pt Margins
          </strong>
          Every poster preserves a 0.5 in (12.7 mm) inner margin on all sides so picture frame
          edges and classroom laminating pouches never clip your text.
        </div>
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            3. Choose Matte Art Paper
          </strong>
          Printing on heavyweight matte paper eliminates overhead glare in therapy offices,
          bedrooms, and calm-down corners while keeping pastel tones soft and legible.
        </div>
      </div>
    </section>
  );

  return (
    <WorkspaceLayout
      toolTitle="Anxiety Coping Statements Poster Maker"
      toolSubtitle="Custom mental health affirmation wall art"
      paper={paper}
      pageCount={pageCount}
      controls={controls}
      headerActions={headerActions}
      primaryAction={primaryAction}
      proNotice={proNotice}
      printGuide={printGuide}
      toast={toast}
      onDismissToast={dismissToast}
      renderPreview={(sheetWidthClass) => (
        <PosterCanvas
          title={title}
          subtitle={subtitle}
          statements={statements}
          paper={paper}
          themeId={themeId}
          frameStyle={frameStyle}
          showBreathingCue={showBreathingCue}
          breathingCueText={breathingCueText}
          hostTier={effectiveTier}
          sheetWidthClass={sheetWidthClass}
          onRegisterSvg={handleRegisterSvg}
        />
      )}
    />
  );
}
