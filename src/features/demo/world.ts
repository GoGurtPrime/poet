import type { Ending, Entity, StoryVariable } from '@/core/types';
import { end, entity, va } from './kit';

/**
 * The demo project: "The Bell of Nine Tides".
 *
 * An original setting written to show what a full project looks like. The
 * player is an unnamed traveller, the Wayfarer, who reaches the fen town of
 * Saltreach on the night a bell that sank three hundred years ago begins to
 * toll again under the marsh. Four powers want the bell; each ending hands
 * it to one of them.
 *
 * This file holds everything the other demo files refer to by key:
 * entities, endings, variables and the ids of the main story beats.
 */

export const PROJECT_NAME = 'The Bell of Nine Tides';
export const PROJECT_AUTHOR = 'Poet demo';

/* ----------------------------- endings ---------------------------- */

export const ENDINGS: Ending[] = [
  { id: end('silence'), name: 'The Bell Silenced', color: '#5d7389', summary: 'With the Ember Concord, the Wayfarer unmakes the bell. The dead rest and the fen loses its old magic for good.' },
  { id: end('reeve'), name: "The Reeve's Peace", color: '#b0554b', summary: 'The bell goes to House Varr. Harrowmere is safe and ordered, and no longer free.' },
  { id: end('tide'), name: 'The Tide Returns', color: '#7d5a78', summary: 'The Wayfarer rings the ninth tide for the Hollow Choir. The sea takes back the march.' },
  { id: end('warden'), name: 'Warden of the Fen', color: '#6e8262', summary: 'The Wayfarer takes the lantern and keeps the bell with the Fenwardens, and does not leave Harrowmere again.' },
];

/* ----------------------------- variables -------------------------- */

export const VARIABLES: StoryVariable[] = [
  { id: va('concord_trust'), name: 'concord_trust', type: 'number', initial: 0, description: 'How far the Ember Concord trusts the Wayfarer. 2 or more opens the unmaking.' },
  { id: va('fen_trust'), name: 'fen_trust', type: 'number', initial: 0, description: 'Standing with the Fenwardens. 2 or more and Ysolde offers the lantern.' },
  { id: va('varr_oath'), name: 'varr_oath', type: 'flag', initial: false, description: 'The Wayfarer swore service to the Reeve at Varrhold.' },
  { id: va('has_clapper'), name: 'has_clapper', type: 'flag', initial: false, description: "The Wayfarer carries the Clapper of Aldric. The bell cannot be rung, or unmade, without it." },
  { id: va('spared_ilse'), name: 'spared_ilse', type: 'flag', initial: false, description: 'Ilse was found out and let go rather than handed to the Magister.' },
  { id: va('heard_the_choir'), name: 'heard_the_choir', type: 'flag', initial: false, description: 'The Wayfarer stayed for the whole of the hymn in the Drowned Chapel.' },
];

/* ----------------------------- story beats ------------------------ */

/**
 * Keys of the main story nodes (use nd(key) for the id). The story file must
 * define every one of these; boards and texts link to them. It may add more.
 */
export const BEATS = {
  arrival: 'arrival', // start. Blackwater Ferry at dusk; the bell tolls.
  gildedEel: 'gilded_eel', // the inn; rumours; first sight of each faction
  ferrymanTale: 'ferryman_tale', // side: Bran tells of the Sinking
  summons: 'summons', // all lanes: the Reeve's hall at Varrhold; the task is set
  oath: 'oath', // decision: swear to House Varr or keep free
  calderSpire: 'calder_spire', // the Concord; Magister Ashdell's theory
  ilseSecret: 'ilse_secret', // side: catching Ilse with the tidewrit
  marrowsHollow: 'marrows_hollow', // the Fenwardens; Ysolde
  nightOfLanterns: 'night_of_lanterns', // shared event on several lanes
  drownedChapel: 'drowned_chapel', // the Choir; Mother Neth's hymn
  causeway: 'causeway', // all remaining lanes: crossing the Sunken Causeway
  kingAldric: 'king_aldric', // the Drowned King; the clapper
  theThroat: 'the_throat', // final decision at the bell
  endSilence: 'end_silence',
  endReeve: 'end_reeve',
  endTide: 'end_tide',
  endWarden: 'end_warden',
} as const;

/* ----------------------------- entities --------------------------- */

const RED = '#b0554b';
const SLATE = '#5d7389';
const SAGE = '#6e8262';
const PLUM = '#7d5a78';
const OCHRE = '#b98b3f';
const TEAL = '#4f8a8b';
const RUST = '#a8683a';

export const ENTITIES: Entity[] = [
  /* ---- characters ---- */
  entity('wayfarer', 'character', 'the Wayfarer', {
    aliases: { title: ['Title given later', 'Warden-Errant'], fen: ['What the fen folk say', 'Lantern-bearer'] },
    color: OCHRE,
    summary: 'The player. A traveller with no name in Harrowmere and no stake in it, which is why everyone wants them to carry the errand.',
    fields: [
      ['Role', 'Player character'],
      ['Voice', 'Never voiced. Choices are written short and plain so they read in any temper.'],
    ],
    notes: 'Keep the Wayfarer unnamed in all narration. Other characters use the title that fits their faction.',
  }),
  entity('halvard', 'character', 'Reeve Halvard Varr', {
    aliases: { short: ['Short form', 'the Reeve'], first: ['First name', 'Halvard'] },
    color: RED,
    summary: 'Lord of Harrowmere in all but title. Old, tired, and sure that only a hard hand kept the march from drowning a second time.',
    fields: [
      ['Age', '61'],
      ['Seat', 'Varrhold'],
      ['Wants', 'The bell under lock in his own vault'],
      ['Fears', 'That his line ends with him as a failure'],
    ],
    notes: 'Never shouts. The threat is in how reasonable he sounds.',
  }),
  entity('sigrun', 'character', 'Sigrun Varr', {
    aliases: { rank: ['Rank', 'Captain Varr'], first: ['First name', 'Sigrun'] },
    color: RED,
    summary: "The Reeve's daughter and captain of the hold guard. Loyal to the march before her father, though she has not yet had to choose.",
    fields: [
      ['Age', '29'],
      ['Carries', "Her mother's bearded axe, never drawn in the hall"],
    ],
    notes: 'She escorts the Wayfarer on the Varr path and can be turned at the Causeway if fen_trust is high.',
  }),
  entity('ashdell', 'character', 'Magister Corvane Ashdell', {
    aliases: { short: ['Short form', 'the Magister'], family: ['Family name', 'Ashdell'] },
    color: SLATE,
    summary: 'Senior of the Ember Concord at Calder Spire. Believes the bell is a wound in the world and that wounds are closed, not kept.',
    fields: [
      ['Age', '54'],
      ['Discipline', 'Unbinding'],
      ['Tell', 'Corrects grammar when frightened'],
    ],
  }),
  entity('ilse', 'character', 'Ilse Tarn', {
    aliases: { first: ['First name', 'Ilse'], role: ['Role', "the Magister's apprentice"] },
    color: PLUM,
    summary: "Ashdell's apprentice, fen-born. She has been copying tidewrit for the Hollow Choir since her brother drowned and answered her from the water.",
    fields: [
      ['Age', '19'],
      ['Secret', 'Initiate of the Hollow Choir'],
    ],
    notes: 'Sympathetic. If spared she opens the chapel door later; if exposed, the Concord path gains trust but the Choir is warned.',
  }),
  entity('ysolde', 'character', 'Ysolde Marrow', {
    aliases: { title: ['Title', 'Elder Marrow'], first: ['First name', 'Ysolde'] },
    color: SAGE,
    summary: 'Eldest of the Fenwardens. Her family has kept a lantern lit over the Sunken Causeway every night since the Sinking.',
    fields: [
      ['Age', '70, by her count'],
      ['Seat', "Marrow's Hollow"],
      ['Wants', 'A keeper to follow her'],
    ],
    notes: 'Speaks in short sentences and does not repeat herself.',
  }),
  entity('bran', 'character', 'Brannoch Reed', {
    aliases: { nick: ['Nickname', 'Bran'], trade: ['Trade', 'the ferryman'] },
    color: TEAL,
    summary: 'Ferryman at Blackwater. Talks to fill the quiet, and knows more of the old songs than the Concord has written down.',
    fields: [['Age', '47']],
  }),
  entity('neth', 'character', 'Mother Neth', {
    aliases: { plain: ['Plain form', 'Neth'], title: ['Title', 'the Voice of the Choir'] },
    color: PLUM,
    summary: 'Prophet of the Hollow Choir. Blind, gentle, and wholly certain that the drowned are waiting to be let home.',
    fields: [
      ['Age', 'Unknown'],
      ['Seat', 'The Drowned Chapel'],
    ],
    notes: 'Never lies. Everything she promises about the tide is true; she leaves out what it costs.',
  }),
  entity('aldric', 'character', 'King Aldric the Drowned', {
    aliases: { short: ['Short form', 'the Drowned King'], first: ['First name', 'Aldric'] },
    color: SLATE,
    summary: 'Last king of old Harrowmere, who rang the bell to turn a fleet and sank his own kingdom. He has held the clapper in his hands for three hundred years.',
    fields: [['State', 'Dead, and aware of it']],
  }),
  entity('tovin', 'character', 'Tovin Hale', {
    aliases: { first: ['First name', 'Tovin'], trade: ['Trade', 'the innkeeper'] },
    color: RUST,
    summary: 'Keeps the Gilded Eel. Sells ale to all four factions and opinions to none.',
  }),
  entity('dessa', 'character', 'Quartermaster Dessa Vane', {
    aliases: { first: ['First name', 'Dessa'], rank: ['Rank', 'the Quartermaster'] },
    color: RED,
    summary: "Keeps the Reeve's stores and ledgers. Has already drawn up the list of who is to be arrested once the bell is in the vault.",
  }),

  /* ---- locations ---- */
  entity('harrowmere', 'location', 'Harrowmere', {
    aliases: { old: ['Old name', 'the Drowned March'] },
    color: SAGE,
    summary: 'A cold province of fen, salt meadow and low hills on the northern edge of the Aurelian Dominion. Half of it lies under water since the Sinking.',
    fields: [
      ['Climate', 'Fog nine days in ten'],
      ['Trade', 'Salt, eels, peat, amber'],
    ],
  }),
  entity('saltreach', 'location', 'Saltreach', {
    color: OCHRE,
    summary: 'The one true town of Harrowmere, built on stilts and causeways where the Blackwater meets the sea.',
    fields: [['People', 'About two thousand, fewer each winter']],
  }),
  entity('blackwater', 'location', 'Blackwater Ferry', {
    aliases: { short: ['Short form', 'the ferry'] },
    color: TEAL,
    summary: 'A rope ferry across the Blackwater, and the only dry way into Saltreach from the south.',
  }),
  entity('eel', 'location', 'the Gilded Eel', {
    aliases: { short: ['Short form', 'the Eel'] },
    color: RUST,
    summary: 'Inn on the Saltreach quay. Neutral ground by long custom: weapons are hung on the eel-hooks by the door.',
  }),
  entity('varrhold', 'location', 'Varrhold', {
    color: RED,
    summary: 'The stone hall of House Varr on the only hill in sight of Saltreach. Its vault was cut for the bell two generations ago and has stood empty.',
  }),
  entity('spire', 'location', 'Calder Spire', {
    aliases: { short: ['Short form', 'the Spire'] },
    color: SLATE,
    summary: 'A lighthouse the Ember Concord took for a college. Its lamp burns blue and has not guided a ship in a century.',
  }),
  entity('hollow', 'location', "Marrow's Hollow", {
    aliases: { short: ['Short form', 'the Hollow'] },
    color: SAGE,
    summary: 'A Fenwarden steading on a raised island of alder roots, reached by paths that move with the season.',
  }),
  entity('causeway', 'location', 'the Sunken Causeway', {
    aliases: { short: ['Short form', 'the Causeway'] },
    color: SAGE,
    summary: 'The royal road of old Harrowmere, now a hand under the water. It can be walked at the lowest tide by those who know the lantern marks.',
  }),
  entity('chapel', 'location', 'the Drowned Chapel', {
    aliases: { short: ['Short form', 'the Chapel'] },
    color: PLUM,
    summary: 'A chapel of the old faith, flooded to the sills. The Hollow Choir sings there standing in the water.',
  }),
  entity('throat', 'location', "Oth-Maruun's Throat", {
    aliases: { short: ['Short form', 'the Throat'] },
    color: PLUM,
    summary: 'The sinkhole at the heart of the drowned city where the bell lies. The water in it does not move with the tide.',
  }),

  /* ---- items ---- */
  entity('bell', 'item', 'the Bell of Nine Tides', {
    aliases: { short: ['Short form', 'the Bell'], fen: ['Fen name', 'the Old Tongue'] },
    color: OCHRE,
    summary: 'Cast to command the sea. Each toll calls a tide; the ninth does not go out again. It has rung eight times.',
    fields: [
      ['Made of', 'Bronze, amber, and something the Concord cannot name'],
      ['Tolls so far', 'Eight'],
    ],
    notes: 'The bell tolling by itself at the start is the eighth tide settling, not a new toll. This is the twist the Magister works out.',
  }),
  entity('clapper', 'item', 'the Clapper of Aldric', {
    aliases: { short: ['Short form', 'the Clapper'] },
    color: OCHRE,
    summary: "The bell's tongue, taken out by the king as he drowned so it could not be rung again. Whoever carries it decides the ending.",
  }),
  entity('lantern', 'item', "the Warden's Lantern", {
    aliases: { short: ['Short form', 'the Lantern'] },
    color: SAGE,
    summary: 'A horn lantern that burns fenfire. Its light shows the Causeway, and the dead keep clear of it.',
  }),
  entity('tidewrit_book', 'item', 'the Tidewrit', {
    color: PLUM,
    summary: 'The hymnal of the old sea-faith, in nine cantos. Eight are sung. The Concord keeps the only whole copy under seal.',
  }),

  /* ---- groups ---- */
  entity('concord', 'group', 'the Ember Concord', {
    aliases: { short: ['Short form', 'the Concord'] },
    color: SLATE,
    summary: 'A college of mage-scholars chartered by the Dominion. They study the bell in order to end it.',
    fields: [
      ['Seat', 'Calder Spire'],
      ['Ending', 'The Bell Silenced'],
    ],
  }),
  entity('housevarr', 'group', 'House Varr', {
    color: RED,
    summary: 'Reeves of Harrowmere for six generations. They hold that the bell is a weapon and that weapons belong to whoever is responsible for the peace.',
    fields: [
      ['Seat', 'Varrhold'],
      ['Ending', "The Reeve's Peace"],
    ],
  }),
  entity('fenwardens', 'group', 'the Fenwardens', {
    aliases: { short: ['Short form', 'the Wardens'] },
    color: SAGE,
    summary: 'Marsh folk who keep the lanterns and the paths. They do not want the bell used or destroyed, only watched.',
    fields: [
      ['Seat', "Marrow's Hollow"],
      ['Ending', 'Warden of the Fen'],
    ],
  }),
  entity('choir', 'group', 'the Hollow Choir', {
    aliases: { short: ['Short form', 'the Choir'] },
    color: PLUM,
    summary: 'Those who have heard their drowned answer from the water. They mean to ring the ninth tide and bring the sea, and the dead, home.',
    fields: [
      ['Seat', 'The Drowned Chapel'],
      ['Ending', 'The Tide Returns'],
    ],
  }),

  /* ---- events ---- */
  entity('sinking', 'event', 'the Sinking', {
    color: SLATE,
    summary: 'Three hundred years ago King Aldric rang the eighth tide against an invading fleet. The fleet was lost, and so was the lower half of his kingdom.',
    fields: [['When', 'Year 412 of the old count']],
  }),
  entity('tolling', 'event', 'the Tolling', {
    color: OCHRE,
    summary: 'The night the bell is heard again under the fen. The story opens on it.',
  }),
  entity('lanterns', 'event', 'the Night of Lanterns', {
    color: SAGE,
    summary: "Midwinter vigil. Every house in Harrowmere sets a light on the water for its drowned. All four factions are in one place, unarmed, for the only time in the story.",
  }),

  /* ---- terms ---- */
  entity('fenfire', 'term', 'fenfire', {
    color: SAGE,
    summary: 'The pale flame that rises from the marsh. The Wardens burn it in their lanterns; the Concord says it is the bell leaking.',
  }),
  entity('tidewrit', 'term', 'tidewrit', {
    color: PLUM,
    summary: 'The script, and the hymns written in it, of the old sea-faith. Reading it aloud near water is unwise.',
  }),
  entity('ninth', 'term', 'the Ninth Tide', {
    color: PLUM,
    summary: 'The last toll of the bell: the tide that comes in and stays.',
  }),
  entity('othmaruun', 'term', 'Oth-Maruun', {
    aliases: { common: ['Common name', 'the Tidefather'] },
    color: PLUM,
    summary: 'The drowned god of the old faith. Whether he exists is left open; the Choir hears something.',
  }),
];
