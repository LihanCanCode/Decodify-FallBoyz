import { TEAM_NAME } from './story';

/** The real people behind Team FallBoyz. */
export const TEAM_MEMBERS = [
  'Tahsan Ferdous Lihan',
  'Jehad Alam',
  'Multazam Mahmud',
  'Noor-ul Islam Labib',
] as const;

/** A friend of the team, remembered here. Not part of the game's story. */
export const IN_MEMORY_OF = 'Saibul Haque Jessan';

export type CreditStyle = 'title' | 'heading' | 'name' | 'note' | 'memory' | 'gap';

/** The credits, top to bottom; each line is drawn in its style. */
export const CREDIT_LINES: { text: string; style: CreditStyle }[] = [
  { text: 'DECODIFY', style: 'title' },
  { text: `A game by ${TEAM_NAME}`, style: 'note' },
  { text: 'Decode December 2026', style: 'note' },
  { text: '', style: 'gap' },
  { text: TEAM_NAME.toUpperCase(), style: 'heading' },
  ...TEAM_MEMBERS.map((text) => ({ text, style: 'name' as const })),
  { text: '', style: 'gap' },
  { text: 'Built with Phaser 3, TypeScript and Vite', style: 'note' },
  { text: 'Characters made with AI tools · sound and backdrops made in code', style: 'note' },
  { text: '', style: 'gap' },
  { text: 'In loving memory of our friend', style: 'note' },
  { text: IN_MEMORY_OF, style: 'memory' },
];
