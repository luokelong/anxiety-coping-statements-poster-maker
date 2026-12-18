export interface StatementPreset {
  id: string;
  label: string;
  description: string;
  title: string;
  subtitle: string;
  breathingCueText: string;
  statements: string[];
}

export const CLASSIC_REFERENCE_STATEMENTS: string[] = [
  'I AM SAFE AND I WILL BE OK',
  'NOT ALL THOUGHTS ARE FACTS',
  'I HAVE SURVIVED THIS BEFORE',
  "MY ANXIETY DOESN'T DEFINE ME",
  'I CHOOSE TO SLOW DOWN AND BREATHE',
  'I CAN COPE. I AM BRAVE',
  'I AM STRONGER THAN I BELIEVE',
  'I WILL FOCUS ON THE PRESENT',
  'MY FEELINGS ARE ALLOWED TO BE HERE',
];

export const STATEMENT_PRESETS: StatementPreset[] = [
  {
    id: 'classic-calm',
    label: 'Classic Calm',
    description: '9 timeless grounding affirmations',
    title: 'ANXIETY COPING',
    subtitle: 'statements',
    breathingCueText: 'INHALE 4S  ·  HOLD 4S  ·  EXHALE 6S',
    statements: CLASSIC_REFERENCE_STATEMENTS,
  },
  {
    id: 'kids-classroom',
    label: 'Kids & Classroom',
    description: 'Gentle SEL reminders for calm corners',
    title: 'CALM DOWN',
    subtitle: 'affirmations',
    breathingCueText: 'SMELL THE FLOWER  ·  BLOW OUT THE CANDLE',
    statements: [
      'I AM SAFE RIGHT HERE',
      'BIG FEELINGS WILL PASS',
      'I CAN TAKE THREE DEEP BREATHS',
      'IT IS OKAY TO ASK FOR HELP',
      'MY BODY CAN SLOW DOWN',
      'I CAN TRY AGAIN WHEN I AM READY',
      'MISTAKES HELP MY BRAIN GROW',
      'I AM KIND TO MYSELF',
    ],
  },
  {
    id: 'therapy-grounding',
    label: 'Therapy & CBT',
    description: 'Cognitive reframing for counseling spaces',
    title: 'GROUNDING',
    subtitle: 'coping statements',
    breathingCueText: '5 SEE · 4 FEEL · 3 HEAR · 2 SMELL · 1 TASTE',
    statements: [
      'A THOUGHT IS NOT AN EMERGENCY',
      'DISCOMFORT IS NOT DANGER',
      'I CAN RIDE THIS WAVE UNTIL IT PASSES',
      'I ONLY NEED TO HANDLE THIS MOMENT',
      'MY NERVOUS SYSTEM IS PROTECTING ME',
      'I CAN CHOOSE MY NEXT SMALL STEP',
      'UNCERTAINTY IS ALLOWED TO EXIST',
      'PROGRESS MATTERS MORE THAN PERFECTION',
      'I AM GROUNDED IN THE HERE AND NOW',
    ],
  },
  {
    id: 'work-daily-stress',
    label: 'Work & Daily Calm',
    description: 'Steady focus for desks and home offices',
    title: 'DAILY CALM',
    subtitle: 'coping statements',
    breathingCueText: 'DROP YOUR SHOULDERS  ·  UNCLENCH YOUR JAW',
    statements: [
      'ONE TASK AT A TIME IS ENOUGH',
      'I DO NOT HAVE TO RUSH TO BE EFFECTIVE',
      'REST SUPPORTS MY BEST THINKING',
      'I CAN SET HEALTHY BOUNDARIES',
      'DONE WELL IS BETTER THAN PERFECT',
      'I WILL FOCUS ON WHAT I CAN CONTROL',
      'A SHORT PAUSE RESTORES CLARITY',
      'MY WORTH IS NOT MEASURED BY BUSYNESS',
    ],
  },
];

export const MIN_STATEMENTS = 1;
export const MAX_STATEMENTS = 12;
export const MAX_TITLE_LENGTH = 42;
export const MAX_SUBTITLE_LENGTH = 36;
export const MAX_STATEMENT_LENGTH = 64;
export const MAX_BREATHING_CUE_LENGTH = 60;
