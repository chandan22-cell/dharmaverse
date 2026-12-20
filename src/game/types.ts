export type RealmId = 'ramayan' | 'mahabharat';

export type AstraId = 'agni' | 'vayu' | 'brahmastra' | 'sudarshan';

export type BlockType = 'limestone' | 'cedar' | 'gold';

export type FormationMode = 'follow' | 'charge' | 'shield';

export type GameMode = 'title' | 'playing' | 'quest' | 'victory' | 'defeat';

export type QuestEffectId =
  | 'vanara_blessing'
  | 'vanara_charge'
  | 'panchavati_fortify'
  | 'panchavati_agni'
  | 'gita_sattva'
  | 'gita_rajas'
  | 'indraprastha_phalanx'
  | 'indraprastha_astra';

export interface QuestChoice {
  id: string;
  label: string;
  tone: 'dharma' | 'valor';
  description: string;
  effect: QuestEffectId;
  dharmaReward: number;
}

export interface QuestDefinition {
  id: string;
  realm: RealmId;
  landmarkName: string;
  title: string;
  prompt: string;
  x: number;
  z: number;
  choices: [QuestChoice, QuestChoice];
}

export interface AstraDefinition {
  id: AstraId;
  name: string;
  keyLabel: string;
  color: string;
  emissive: number;
  energyCost: number;
  cooldown: number;
  damage: number;
  speed: number;
  splashRadius: number;
  description: string;
}

export interface BlockDefinition {
  id: BlockType;
  slot: number;
  name: string;
  color: string;
}

export interface RadarEntity {
  x: number;
  z: number;
  kind: 'ally' | 'enemy' | 'boss' | 'chariot' | 'landmark' | 'quest';
}

export interface HudSnapshot {
  mode: GameMode;
  realm: RealmId;
  realmTitle: string;
  realmSubtitle: string;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  dharma: number;
  wave: number;
  enemiesAlive: number;
  alliesAlive: number;
  instancedArmyCount: number;
  blocksPlaced: number;
  mounted: boolean;
  buildMode: boolean;
  selectedBlock: BlockType;
  activeAstra: AstraId;
  astraCooldownRatio: number;
  formation: FormationMode;
  muted: boolean;
  pointerLocked: boolean;
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
  bossActive: boolean;
  nearbyQuest: QuestDefinition | null;
  activeQuest: QuestDefinition | null;
  questsCompleted: number;
  questsTotal: number;
  toastText: string;
  toastVisible: boolean;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  radarEntities: RadarEntity[];
}

export const ASTRA_LIST: AstraDefinition[] = [
  {
    id: 'agni',
    name: 'Agni Astra',
    keyLabel: 'I',
    color: '#ff7033',
    emissive: 0xff5a1f,
    energyCost: 14,
    cooldown: 0.36,
    damage: 34,
    speed: 44,
    splashRadius: 4.5,
    description: 'Blazing solar bolt with fiery blast radius',
  },
  {
    id: 'vayu',
    name: 'Vayu Astra',
    keyLabel: 'II',
    color: '#7ef2ea',
    emissive: 0x3ad2c8,
    energyCost: 12,
    cooldown: 0.32,
    damage: 24,
    speed: 52,
    splashRadius: 6.5,
    description: 'Tempest gale that scatters foes backward',
  },
  {
    id: 'brahmastra',
    name: 'Brahmastra',
    keyLabel: 'III',
    color: '#ffe280',
    emissive: 0xf4c868,
    energyCost: 38,
    cooldown: 1.5,
    damage: 95,
    speed: 36,
    splashRadius: 9.0,
    description: 'Radiant golden beam of immense Dharma power',
  },
  {
    id: 'sudarshan',
    name: 'Sudarshan',
    keyLabel: 'IV',
    color: '#ffcf48',
    emissive: 0xffb328,
    energyCost: 22,
    cooldown: 0.65,
    damage: 52,
    speed: 38,
    splashRadius: 3.5,
    description: 'Spinning homing chakra that seeks the nearest foe',
  },
];

export const BLOCK_LIST: BlockDefinition[] = [
  { id: 'limestone', slot: 1, name: 'Ram-Setu Stone', color: '#cfc4ad' },
  { id: 'cedar', slot: 2, name: 'Sacred Cedar', color: '#8f5932' },
  { id: 'gold', slot: 3, name: 'Gold Pillar', color: '#e5b84b' },
];

export const FORMATION_LABELS: Record<FormationMode, string> = {
  follow: 'Follow Guard',
  charge: 'Wedge Charge',
  shield: 'Chakravyuh Ring',
};
