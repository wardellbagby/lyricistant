import { LyricsNotebook } from '@lyricistant/common-platform/files/LyricsNotebook';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

export const SCREENSHOT_LYRICS_NAME = 'Helpless';

interface SampleLyrics {
  name?: string;
  lyrics: string[];
  age: number;
}

const samples: SampleLyrics[] = [
  {
    name: SCREENSHOT_LYRICS_NAME,
    lyrics: [
      "I've been helpless to your loving.",
      'Got me restless for your touch.',
      "And it's been you since",
    ],
    age: 12 * MINUTE,
  },
  {
    name: 'Bury Me Loose',
    lyrics: [
      'Bury me loose.',
      "I ain't ever been about the views;",
      "Tell 'em bury me loose.",
      "And don't let 'em give you no excuse.",
      "Just tell 'em, tell 'em bury me loose.",
    ],
    age: 2 * DAY,
  },
  {
    lyrics: ['Got me restless for your touch.', 'Before I knew, I knew.'],
    age: 5 * DAY,
  },
  {
    name: 'No Excuse',
    lyrics: [
      "And don't let 'em give you no excuse.",
      "I ain't ever been about the views;",
    ],
    age: 11 * DAY,
  },
  {
    name: 'Before I Knew',
    lyrics: ['Before I knew, I knew.', "And it's been you since"],
    age: 23 * DAY,
  },
];

export const fillSampleNotebook = async (notebook: LyricsNotebook) => {
  const now = Date.now();
  for (const { name, lyrics, age } of samples) {
    await notebook.import('', { name, lyrics: lyrics.join('\n') }, now - age);
  }
};
