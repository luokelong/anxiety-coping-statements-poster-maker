import type {
  FrameStyle,
  HostTier,
  PaperConfig,
  ThemeId,
  ThemeOption,
} from '../types/print';

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'ink-saver',
    name: 'Ink Saver',
    description: 'Crisp black & white typography for low-ink printing',
    isPro: false,
    swatchClasses: ['bg-[#FFFFFF]', 'bg-[#111111]', 'bg-[#666666]'],
  },
  {
    id: 'soft-pastel-rainbow',
    name: 'Soft Pastel Rainbow',
    description: 'Reference gallery white with muted pastel spectrum',
    isPro: true,
    swatchClasses: ['bg-[#9BB0A2]', 'bg-[#DF9192]', 'bg-[#EAC68F]'],
  },
  {
    id: 'warm-boho',
    name: 'Warm Boho Earth',
    description: 'Warm sand paper with terracotta, sage & ochre tones',
    isPro: true,
    swatchClasses: ['bg-[#FAF5EE]', 'bg-[#C57B57]', 'bg-[#7D8F7B]'],
  },
  {
    id: 'classic-serif',
    name: 'Classic Serif',
    description: 'Deep navy & antique bronze editorial serif styling',
    isPro: true,
    swatchClasses: ['bg-[#FFFFFF]', 'bg-[#1B365D]', 'bg-[#8F7242]'],
  },
];

interface PosterThemePalette {
  pageFill: string;
  titleFill: string;
  subtitleFill: string;
  frameStroke: string;
  innerFrameStroke: string;
  accentRuleStroke: string;
  breathingFill: string;
  statementColors: string[];
  titleFont: string;
  subtitleFont: string;
  subtitleStyle: 'italic' | 'normal';
  statementFont: string;
  statementWeight: number;
  titleLetterSpacing: number;
  statementLetterSpacing: number;
}

const THEME_PALETTES: Record<ThemeId, PosterThemePalette> = {
  'ink-saver': {
    pageFill: '#FFFFFF',
    titleFill: '#111111',
    subtitleFill: '#2C2C2C',
    frameStroke: '#1A1A1A',
    innerFrameStroke: '#7A7A7A',
    accentRuleStroke: '#B8B8B8',
    breathingFill: '#555555',
    statementColors: [
      '#1A1A1A',
      '#3F3F3F',
      '#222222',
      '#4A4A4A',
      '#1A1A1A',
      '#444444',
      '#242424',
      '#4D4D4D',
      '#222222',
    ],
    titleFont: '"Helvetica", Arial, sans-serif',
    subtitleFont: '"Times", Georgia, serif',
    subtitleStyle: 'italic',
    statementFont: '"Helvetica", Arial, sans-serif',
    statementWeight: 700,
    titleLetterSpacing: 1.2,
    statementLetterSpacing: 0.55,
  },
  'soft-pastel-rainbow': {
    pageFill: '#FFFFFF',
    titleFill: '#121212',
    subtitleFill: '#1A1A1A',
    frameStroke: '#C8C2B8',
    innerFrameStroke: '#DFDAD2',
    accentRuleStroke: '#D9D4CC',
    breathingFill: '#7B8794',
    statementColors: [
      '#9BB0A2',
      '#92B4D4',
      '#698CB6',
      '#A97587',
      '#DF9192',
      '#EABBB5',
      '#B96365',
      '#DF8B59',
      '#EAC68F',
    ],
    titleFont: '"Helvetica", Arial, sans-serif',
    subtitleFont: '"Times", Georgia, serif',
    subtitleStyle: 'italic',
    statementFont: '"Helvetica", Arial, sans-serif',
    statementWeight: 700,
    titleLetterSpacing: 1.2,
    statementLetterSpacing: 0.55,
  },
  'warm-boho': {
    pageFill: '#FAF5EE',
    titleFill: '#3A2B24',
    subtitleFill: '#7B5847',
    frameStroke: '#C57B57',
    innerFrameStroke: '#D9B8A6',
    accentRuleStroke: '#D6B7A4',
    breathingFill: '#8B7062',
    statementColors: [
      '#7D8F7B',
      '#B77758',
      '#9C7A54',
      '#8F5E62',
      '#C57B57',
      '#A68B6B',
      '#9F5347',
      '#C98E5B',
      '#78685C',
    ],
    titleFont: '"Helvetica", Arial, sans-serif',
    subtitleFont: '"Times", Georgia, serif',
    subtitleStyle: 'italic',
    statementFont: '"Helvetica", Arial, sans-serif',
    statementWeight: 700,
    titleLetterSpacing: 1.3,
    statementLetterSpacing: 0.55,
  },
  'classic-serif': {
    pageFill: '#FFFFFF',
    titleFill: '#1B365D',
    subtitleFill: '#8F7242',
    frameStroke: '#1B365D',
    innerFrameStroke: '#B89C68',
    accentRuleStroke: '#C8B084',
    breathingFill: '#5B6D87',
    statementColors: [
      '#1B365D',
      '#3B5578',
      '#8F7242',
      '#26436A',
      '#546A85',
      '#7E643B',
      '#1B365D',
      '#445E7F',
      '#8F7242',
    ],
    titleFont: '"Times", Georgia, serif',
    subtitleFont: '"Times", Georgia, serif',
    subtitleStyle: 'italic',
    statementFont: '"Times", Georgia, serif',
    statementWeight: 700,
    titleLetterSpacing: 1.6,
    statementLetterSpacing: 0.75,
  },
};

/**
 * Deterministic horizontal width estimator (in em units) for PDF-safe Helvetica/Times
 * so titles, subtitles, and custom affirmations fit cleanly within the 36 pt safe margin.
 */
function estimateTextWidthEm(text: string, isSerif: boolean): number {
  let units = 0;
  for (const ch of text) {
    if (ch === ' ') {
      units += 0.34;
    } else if ("'’.,:;!|Iil1".includes(ch)) {
      units += 0.36;
    } else if ('JTFELrftj()[]-/·'.includes(ch)) {
      units += 0.56;
    } else if ('MWQGOmw@'.includes(ch)) {
      units += isSerif ? 0.86 : 0.88;
    } else if (ch >= 'A' && ch <= 'Z') {
      units += isSerif ? 0.72 : 0.74;
    } else {
      units += isSerif ? 0.52 : 0.56;
    }
  }
  return Math.max(1, units);
}

function fitFontSize(
  text: string,
  maxWidthPt: number,
  preferredPt: number,
  minPt: number,
  letterSpacingPt: number,
  isSerif: boolean
): number {
  if (!text) {
    return preferredPt;
  }
  const widthEm = estimateTextWidthEm(text, isSerif);
  const trackingPt = Math.max(0, text.length - 1) * letterSpacingPt;
  const availableForGlyphs = Math.max(40, maxWidthPt - trackingPt);
  const maxFitPt = availableForGlyphs / widthEm;
  return Number(Math.max(minPt, Math.min(preferredPt, maxFitPt)).toFixed(2));
}

export interface PosterCanvasProps {
  title: string;
  subtitle: string;
  statements: string[];
  paper: PaperConfig;
  themeId: ThemeId;
  frameStyle: FrameStyle;
  showBreathingCue: boolean;
  breathingCueText: string;
  hostTier?: HostTier;
  sheetWidthClass?: string;
  onRegisterSvg: (pageIndex: number, el: SVGSVGElement | null) => void;
}

export function PosterCanvas({
  title,
  subtitle,
  statements,
  paper,
  themeId,
  frameStyle,
  showBreathingCue,
  breathingCueText,
  hostTier = 'free',
  sheetWidthClass = 'sheet-fit-letter',
  onRegisterSvg,
}: PosterCanvasProps) {
  const palette = THEME_PALETTES[themeId];
  const activeTheme =
    THEME_OPTIONS.find((option) => option.id === themeId) ?? THEME_OPTIONS[0];
  const showFreeWatermark = hostTier !== 'pro' && !activeTheme.isPro;

  const { widthPt, heightPt, marginPt } = paper;
  const innerX = marginPt;
  const innerY = marginPt;
  const innerW = widthPt - marginPt * 2;
  const innerH = heightPt - marginPt * 2;
  const centerX = widthPt / 2;

  const isTitleSerif = palette.titleFont.includes('Times');
  const isStatementSerif = palette.statementFont.includes('Times');

  const safeTextW = innerW - (frameStyle === 'none' ? 24 : 52);

  const displayTitle = (title.trim() || 'ANXIETY COPING').toUpperCase();
  const displaySubtitle = subtitle.trim();
  const displayBreathingCue = breathingCueText.trim();
  const activeStatements = statements
    .map((line) => line.trim().toUpperCase())
    .filter((line) => line.length > 0);
  const renderedStatements =
    activeStatements.length > 0 ? activeStatements : ['I AM SAFE AND I WILL BE OK'];

  // Title & subtitle vertical metrics scaled proportionally for US Letter (792pt) & A4 (841.89pt)
  const titleFontSize = fitFontSize(
    displayTitle,
    safeTextW,
    widthPt >= 605 ? 43 : 41,
    22,
    palette.titleLetterSpacing,
    isTitleSerif
  );
  const titleY = innerY + (frameStyle === 'none' ? 76 : 84);

  const subtitleFontSize = displaySubtitle
    ? fitFontSize(displaySubtitle, safeTextW * 0.85, 31, 16, 0.5, true)
    : 0;
  const subtitleY = titleY + Math.max(32, titleFontSize * 0.88);

  // Subtle divider bar for Classic Serif only (minimalist editorial accent)
  const showClassicAccentRule = themeId === 'classic-serif';
  const headerBottomY = displaySubtitle
    ? subtitleY + (showClassicAccentRule ? 26 : 18)
    : titleY + (showClassicAccentRule ? 26 : 18);

  // Bottom safe zone reserved for optional breathing cue
  const hasBreathingFooter = showBreathingCue && displayBreathingCue.length > 0;
  const breathingY = innerY + innerH - (frameStyle === 'none' ? 14 : 22);
  const breathingFontSize = hasBreathingFooter
    ? fitFontSize(displayBreathingCue, safeTextW * 0.9, 9.5, 7.5, 1.1, isStatementSerif)
    : 9.5;

  const listTopBound = headerBottomY + (heightPt > 810 ? 34 : 28);
  const listBottomBound = hasBreathingFooter
    ? breathingY - 40
    : innerY + innerH - (frameStyle === 'none' ? 26 : 36);
  const availableListH = Math.max(160, listBottomBound - listTopBound);

  const lineCount = renderedStatements.length;

  // Determine a harmonious base statement font size that respects both vertical count and typical line width
  const sortedLengths = [...renderedStatements].sort((a, b) => b.length - a.length);
  // Use the 2nd longest line (or longest if <= 2 items) to pick base size so one outlier line doesn't shrink the whole poster
  const referenceLine =
    sortedLengths.length >= 3 ? sortedLengths[1] : sortedLengths[0];
  const preferredSizeByCount =
    lineCount <= 7 ? 22 : lineCount <= 9 ? 20.5 : lineCount <= 10 ? 19 : 17.5;
  const verticalCapSize =
    lineCount > 1 ? Math.min(24, (availableListH / lineCount) * 0.48) : 24;
  const baseStatementFontSize = fitFontSize(
    referenceLine,
    safeTextW,
    Math.min(preferredSizeByCount, verticalCapSize),
    12.5,
    palette.statementLetterSpacing,
    isStatementSerif
  );

  // Even vertical distribution with a graceful max step so short lists (3-6 statements) stay centered and cohesive
  const maxStepPt = heightPt > 810 ? 74 : 68;
  const naturalStepPt =
    lineCount > 1 ? Math.min(maxStepPt, availableListH / (lineCount - 1)) : 0;
  const blockHeightPt = naturalStepPt * Math.max(0, lineCount - 1);
  const firstLineY = listTopBound + (availableListH - blockHeightPt) / 2;

  const aspectClass =
    paper.id === 'a4' ? 'aspect-[595.28/841.89]' : 'aspect-[612/792]';

  // Watermark sits gently centered below the 36pt safe margin so it never collides with optional breathing cue
  const watermarkY = heightPt - 15;

  return (
    <div
      key={paper.id}
      className={`print-sheet-frame mx-auto shrink-0 overflow-hidden ${aspectClass} ${sheetWidthClass} bg-white shadow-[0_12px_32px_rgba(15,23,42,0.12),0_2px_6px_rgba(15,23,42,0.06)] ring-1 ring-slate-900/8`}
    >
      <svg
        ref={(el) => onRegisterSvg(0, el)}
        xmlns="http://www.w3.org/2000/svg"
        width={widthPt}
        height={heightPt}
        viewBox={`0 0 ${widthPt} ${heightPt}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-auto block"
        role="img"
        aria-label={`${displayTitle} ${displaySubtitle} printable poster`}
      >
        {/* Full-bleed flat paper background */}
        <rect x={0} y={0} width={widthPt} height={heightPt} fill={palette.pageFill} />

        {/* Optional minimalist print-safe border frame */}
        {frameStyle === 'hairline' ? (
          <rect
            x={innerX}
            y={innerY}
            width={innerW}
            height={innerH}
            fill="none"
            stroke={palette.frameStroke}
            strokeWidth={0.9}
          />
        ) : null}

        {frameStyle === 'double' ? (
          <g>
            <rect
              x={innerX}
              y={innerY}
              width={innerW}
              height={innerH}
              fill="none"
              stroke={palette.frameStroke}
              strokeWidth={1.25}
            />
            <rect
              x={innerX + 5}
              y={innerY + 5}
              width={innerW - 10}
              height={innerH - 10}
              fill="none"
              stroke={palette.innerFrameStroke}
              strokeWidth={0.6}
            />
          </g>
        ) : null}

        {/* Poster Header Block */}
        <g>
          <text
            x={centerX}
            y={titleY}
            fill={palette.titleFill}
            fontFamily={palette.titleFont}
            fontSize={titleFontSize}
            fontWeight={700}
            letterSpacing={palette.titleLetterSpacing}
            textAnchor="middle"
            dominantBaseline="alphabetic"
          >
            {displayTitle}
          </text>

          {displaySubtitle ? (
            <text
              x={centerX}
              y={subtitleY}
              fill={palette.subtitleFill}
              fontFamily={palette.subtitleFont}
              fontSize={subtitleFontSize}
              fontWeight={400}
              fontStyle={palette.subtitleStyle}
              letterSpacing={0.5}
              textAnchor="middle"
              dominantBaseline="alphabetic"
            >
              {displaySubtitle}
            </text>
          ) : null}

          {showClassicAccentRule ? (
            <line
              x1={centerX - 38}
              y1={headerBottomY - 6}
              x2={centerX + 38}
              y2={headerBottomY - 6}
              stroke={palette.accentRuleStroke}
              strokeWidth={0.9}
            />
          ) : null}
        </g>

        {/* Centered Anxiety Coping Statements Stack */}
        <g>
          {renderedStatements.map((statement, index) => {
            const lineY = Number((firstLineY + index * naturalStepPt).toFixed(2));
            const lineFill =
              palette.statementColors[index % palette.statementColors.length];
            const lineFontSize = fitFontSize(
              statement,
              safeTextW,
              baseStatementFontSize,
              11,
              palette.statementLetterSpacing,
              isStatementSerif
            );

            return (
              <text
                key={`${index}-${statement.slice(0, 12)}`}
                x={centerX}
                y={lineY}
                fill={lineFill}
                fontFamily={palette.statementFont}
                fontSize={lineFontSize}
                fontWeight={palette.statementWeight}
                letterSpacing={palette.statementLetterSpacing}
                textAnchor="middle"
                dominantBaseline="central"
              >
                {statement}
              </text>
            );
          })}
        </g>

        {/* Optional Grounding / Breathing Cue Footer */}
        {hasBreathingFooter ? (
          <g>
            <line
              x1={centerX - 24}
              y1={breathingY - 16}
              x2={centerX + 24}
              y2={breathingY - 16}
              stroke={palette.accentRuleStroke}
              strokeWidth={0.7}
            />
            <text
              x={centerX}
              y={breathingY}
              fill={palette.breathingFill}
              fontFamily={palette.titleFont}
              fontSize={breathingFontSize}
              fontWeight={400}
              letterSpacing={1.1}
              textAnchor="middle"
              dominantBaseline="alphabetic"
            >
              {displayBreathingCue}
            </text>
          </g>
        ) : null}

        {/* Conditional Free-Tier Centered Footer Watermark (Never on Pro themes or Pro tier) */}
        {showFreeWatermark ? (
          <text
            x={centerX}
            y={watermarkY}
            fill="#9A9A9A"
            fontFamily={palette.titleFont}
            fontSize={7.5}
            fontWeight={400}
            letterSpacing={0.45}
            textAnchor="middle"
            dominantBaseline="alphabetic"
          >
            PrintReadyTool.com
          </text>
        ) : null}
      </svg>
    </div>
  );
}
