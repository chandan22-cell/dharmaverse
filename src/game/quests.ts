import type { QuestDefinition, RealmId } from './types';

export const REALM_QUESTS: Record<RealmId, QuestDefinition[]> = {
  ramayan: [
    {
      id: 'ram_kishkindha',
      realm: 'ramayan',
      landmarkName: 'Kishkindha Stone Arch',
      title: 'Alliance of Kishkindha',
      prompt:
        'Vanara elders await your word beneath the carved stone arch before crossing the strait toward Lanka. How do you unite the host?',
      x: -24,
      z: 24,
      choices: [
        {
          id: 'blessing',
          label: 'Share the Sacred Blessing',
          tone: 'dharma',
          description: '+150 Dharma · +25% Astra regen · +2 Vanara allies join your squad',
          effect: 'vanara_blessing',
          dharmaReward: 150,
        },
        {
          id: 'charge',
          label: 'Sound the Vanguard Charge',
          tone: 'valor',
          description: '+110 Dharma · +30% Ally attack power · +1 Vanara champion joins',
          effect: 'vanara_charge',
          dharmaReward: 110,
        },
      ],
    },
    {
      id: 'ram_panchavati',
      realm: 'ramayan',
      landmarkName: 'Panchavati Hermitage Grove',
      title: 'Vow of Panchavati',
      prompt:
        'Golden lamps glow inside the serene Panchavati shrine overlooking the sea. Choose the blessing you carry onto Ram Setu.',
      x: 24,
      z: 24,
      choices: [
        {
          id: 'fortify',
          label: 'Fortify the Hermitage',
          tone: 'dharma',
          description: '+180 Dharma · Full Prana restore · Raises Cedar & Gold sanctuary walls',
          effect: 'panchavati_fortify',
          dharmaReward: 180,
        },
        {
          id: 'agni_oath',
          label: 'Invoke Agni’s Oath',
          tone: 'valor',
          description: '+140 Dharma · +25% Astra damage · Calls a radiant sky-beam strike',
          effect: 'panchavati_agni',
          dharmaReward: 140,
        },
      ],
    },
  ],
  mahabharat: [
    {
      id: 'mah_banyan',
      realm: 'mahabharat',
      landmarkName: 'Sacred Banyan Shrine',
      title: 'Wisdom at the Banyan',
      prompt:
        'As dawn breaks over Kurukshetra, the conch echoes across endless ranks. What resolve steadies your chariot?',
      x: -22,
      z: 22,
      choices: [
        {
          id: 'sattva',
          label: 'Uphold Duty With Serenity',
          tone: 'dharma',
          description: '+180 Dharma · Full Prana & Energy · +20% Dharma damage shield',
          effect: 'gita_sattva',
          dharmaReward: 180,
        },
        {
          id: 'rajas',
          label: 'Embrace Chariot Fury',
          tone: 'valor',
          description: '+130 Dharma · +30% Astra damage · Faster Royal Chariot speed',
          effect: 'gita_rajas',
          dharmaReward: 130,
        },
      ],
    },
    {
      id: 'mah_indraprastha',
      realm: 'mahabharat',
      landmarkName: 'Indraprastha Lotus Sanctuary',
      title: 'Banner of Indraprastha',
      prompt:
        'Pandava standard-bearers gather at the golden lotus pavilion before the rotating Chakravyuh rings.',
      x: 22,
      z: 20,
      choices: [
        {
          id: 'phalanx',
          label: 'Rally the Shield Phalanx',
          tone: 'dharma',
          description: '+150 Dharma · +2 Pandava shield allies · Heals the squad',
          effect: 'indraprastha_phalanx',
          dharmaReward: 150,
        },
        {
          id: 'astra',
          label: 'Awaken Cosmic Astra',
          tone: 'valor',
          description: '+140 Dharma · Full Energy · +25% Astra regen · Sky-beam pulse',
          effect: 'indraprastha_astra',
          dharmaReward: 140,
        },
      ],
    },
  ],
};
