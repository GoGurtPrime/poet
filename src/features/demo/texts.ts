import type { Id, Page, RichMark, RichNode } from '@/core/types';
import { demoMedia } from './art';
import {
  b,
  br,
  columns,
  doc,
  fn,
  h,
  hl,
  i,
  image,
  md,
  ol,
  p,
  pa,
  page,
  pageBreak,
  quote,
  ref as r,
  rule,
  sc,
  style,
  ul,
  type DemoMedia,
  type Inline,
} from './kit';

/**
 * The pages of the demo project: a short guide, in-world books and letters
 * the player can find, a codex, and the writer's own working notes.
 *
 * Every name from world.ts is written as an entity reference, never as plain
 * text, so renaming an entity renames it here too.
 */

/* ----------------------------- local helpers ---------------------- */

/**
 * Apply a mark to text and to entity references alike (the kit's own mark
 * helpers leave references unmarked), so a name can be bold or struck out.
 */
const marked = (mark: RichMark, parts: Inline[]): RichNode[] =>
  parts
    .filter((x) => x !== '')
    .map((x) => (typeof x === 'string' ? { type: 'text', text: x, marks: [mark] } : x.type === 'text' || x.type === 'entityRef' ? { ...x, marks: [...(x.marks ?? []), mark] } : x));
const st = (...parts: Inline[]) => marked({ type: 'strike' }, parts);
const B = (...parts: Inline[]) => marked({ type: 'bold' }, parts);
const I = (...parts: Inline[]) => marked({ type: 'italic' }, parts);
const HL = (color: string, ...parts: Inline[]) => marked({ type: 'highlight', attrs: { color } }, parts);

const YELLOW = '#f6e7a8';
const ROSE = '#f2d5cd';
const GREEN = '#dbe7cd';

/** A centred line of small print under a title. */
const byline = (...parts: Inline[]) => pa({ textAlign: 'center', firstLine: 'none', spaceAfterPt: 10 }, ...i(...parts));

/** A centred stanza of verse, lines joined by hard breaks. */
function stanza(...lines: Inline[][]): RichNode {
  const parts: Inline[] = [];
  lines.forEach((l, k) => {
    if (k) parts.push(br());
    parts.push(...l);
  });
  return pa({ textAlign: 'center', firstLine: 'none', lineHeight: 1.9, spaceAfterPt: 14 }, ...parts);
}

/** A glossary entry: the term in bold, then its meaning. */
const term = (t: Inline[], ...rest: Inline[]) => pa({ firstLine: 'none', spaceAfterPt: 6 }, ...b(...t), ' ', ...rest);

/* ----------------------------- start ------------------------------ */

function startHere(): Page {
  return page(
    'start',
    'Start here',
    0,
    doc(
      h(1, 'Start here'),
      p(
        'This is the sample project that comes with Poet. It is a short branching story, ',
        ...i('The Bell of Nine Tides'),
        ', together with the kind of material a writer builds up around a story like this: books and letters the player can find, a codex, three thought boards and some working notes.',
      ),
      p(
        'It is a sample. Change anything, delete anything. If you remove the demo from the recent projects list and open it again from the start screen, you get a fresh copy.',
      ),
      h(2, 'Where to look'),
      ul(
        [p(...b('The story map.'), ' The Story tool draws one lane per ending. A node that spans several lanes is a moment those paths share; small nodes beside a lane are optional side scenes. Edges can lock endings out.')],
        [p(...b('A node’s script.'), ' Open any node to read its script: lines of dialogue with speakers, narration, stage directions, and choices with conditions and effects on the story’s variables. Some nodes embed a page from this project, such as ', r('halvard', 'short'), '’s letter.')],
        [p(...b('Play through.'), ' Play the story from the start to read it as a player would, with the variables changing as you choose.')],
        [
          p(
            ...b('Entities.'),
            ' Every character, place, item, group, event and term is an entity. The names in these pages are references to them, not plain text. Rename one (try ',
            r('sigrun'),
            ') and every page, script line and board card that mentions her changes with it.',
          ),
        ],
        [p(...b('The texts.'), ' The pages in the outline. The ', ...i('Books of Harrowmere'), ' are each set differently: footnotes, verse, columns, a different font or page margin, images.')],
        [p(...b('The boards.'), ' A plot wall, a web of who wants the bell, and a board of loose ideas. Cards on a board can link to pages, entities and story nodes.')],
        [p(...b('Export.'), ' The pages can be exported as a book, and the story as a game script (JSON) for an engine. The pages under ', ...i('Writer’s notes'), ' are marked to be left out of exports.')],
      ),
      p('The setting is original and was written for this sample. Its names and history live in the entities, so it can be renamed or rewritten from there.'),
    ),
  );
}

/* ----------------------------- books ------------------------------ */

function booksIntro(): Page {
  return page(
    'books',
    'Books of Harrowmere',
    0,
    doc(
      h(1, 'Books of Harrowmere'),
      p('Books, pamphlets and loose sheets the ', r('wayfarer'), ' can find. Each is written by someone with an interest in the bell, and each leaves something out. Read together they come close to the truth; none of them reaches it alone.'),
      ul(
        [p(...i('The Sinking: A Plain Account'), ' — on the reading desk in the library at ', r('spire'), '. ', r('bran', 'nick'), ' will contradict it, if asked.')],
        [p(...i('Tidewrit, Canto the Eighth'), ' — in ', r('ilse', 'first'), '’s satchel, in her hand.')],
        [p(...i('On Fenfire'), ' — bound with other lectures in the Fellows’ room at ', r('spire', 'short'), '.')],
        [p(...i('The Lantern-Keeper’s Rule'), ' — nailed inside the door at ', r('hollow'), '.')],
        [p(...i('A Traveller’s Guide to Saltreach'), ' — for sale behind the bar at ', r('eel'), ', three winters out of date.')],
      ),
    ),
  );
}

function sinking(): Page {
  return page(
    'sinking',
    'The Sinking: A Plain Account',
    1,
    doc(
      h(1, 'The Sinking', 'center'),
      byline('A plain account, set down for the use of students at ', r('spire'), ' by a Fellow of ', r('concord')),
      rule(),
      p(
        ...sc('In the year 412 of the old count'),
        ', King ',
        r('aldric', 'first'),
        ' of ',
        r('harrowmere'),
        ' rang ',
        r('bell'),
        ' for the eighth time, and the sea came in and did not entirely go out again. That is the whole of the matter, and a great deal of nonsense has been hung upon it since. This account sets down what can be shown and leaves the rest to the ballad-sellers.',
      ),
      p(
        'The bell was old when ',
        r('aldric', 'first'),
        ' came to it. Its founders are unknown;',
        fn('The Tidewrit names them as “the nine who went down singing”. This is a hymn, not a record, and it is quoted here only so that students will recognise it when the fen folk quote it at them.'),
        ' the metal is bronze, amber and a third substance which ',
        r('concord', 'short'),
        ' has not named and will not guess at. Seven tolls are recorded before his, spread over perhaps four hundred years, each rung to call a tide: to float a grounded fleet, to drown a fire in the salt-stores, to flood the fen in a famine year and bring the eels in with it. Each tide came. Each, until the eighth, went out.',
      ),
      h(2, 'The fleet'),
      p(
        'In the spring of 412 a fleet of some sixty ships anchored off the royal city, whose flag the chroniclers cannot agree upon.',
        fn('Sixty-one ships by the Spire’s reckoning, fifty by the Dominion’s. The difference is the subject of a long correspondence which the author does not intend to revive.'),
        ' The city then stood on dry ground, a morning’s ride north of where ',
        r('saltreach'),
        ' is now, joined to the uplands by the royal road we call ',
        r('causeway'),
        '. The bell hung in a tower in the lower city. The king rang it himself. Witnesses agree on this, and on very little else.',
      ),
      p('The most useful testimony is that of a fisherwoman of the lower city, taken down some forty years afterwards by a Concord clerk:'),
      quote(
        p('The water did not come like a wave. It came like a floor rising. We stood on the roof of the salt-house and watched it come up the stairs inside, quiet, one step and then the next, and the bell going all the while. When the bell stopped, the water stopped. It did not go back.'),
        p('He stopped it. I will say that to anyone. The king stopped it, or there would be no ', r('saltreach'), ' for you to sit in and write this down.'),
      ),
      p(
        'The clerk notes that she wept at this point and could not be moved from it. That the ringing stopped is not disputed at ',
        r('spire', 'short'),
        '. Whether it was stopped, or simply ended, is a question for sentiment rather than scholarship.',
        fn('Fen accounts hold that the king tore the clapper out of the bell with his own hands, to save what was left of the march, and that he holds it still. It is a fine story. It requires a drowning man to remove some two hundredweight of bronze from a bell under water, and the reader may weigh it accordingly.'),
      ),
      h(2, 'What was lost'),
      p('The lower half of the march lies now between one and twenty fathoms down. The soundings taken from ', r('spire', 'short'), ', which are the only ones worth the name, give the following:'),
      ul(
        [p('The royal city and its harbour, whose centre is now the sinkhole the fen folk call ', r('throat'), '. Water in it does not rise or fall with the tide.')],
        [p(r('causeway', 'short'), ', which may still be walked at the lowest tides by those who know where to put their feet, and by some who do not.')],
        [p(r('chapel'), ' of the old sea-faith, which stood beside the road and stands there still, flooded to the sills.')],
        [p('Eleven villages, the greater part of the salt meadows, and the fleet entire.')],
      ),
      p(
        'Of the king nothing was found. The fen folk call him ',
        r('aldric', 'short'),
        ' and say he is down there yet, and aware of it. We record that they say it.',
        fn('The author has been told this story by a ferryman, an innkeeper and two separate children, each of whom expected to be paid for it.'),
      ),
      pageBreak(),
      h(2, 'The present tolling'),
      p(
        'This account was revised in the present winter, after the bell was heard beneath the fen on the night now called ',
        r('tolling'),
        '. Students should not be alarmed by it. The bell cannot be rung again without its clapper, and its clapper is lost. What was heard is most likely a settling of the old structure under the weight of silt, as a house creaks in a frost.',
        fn('Magister Ashdell has asked that this paragraph be marked as the author’s opinion and not the Magister’s. It is so marked.'),
      ),
      h(2, 'A note on the ninth tide'),
      p(
        r('tidewrit_book'),
        ' holds that a ninth toll would call a tide which “comes in and stays”. Readers who have come this far will observe that the eighth did much the same. The position of ',
        r('concord', 'short'),
        ' is simply stated: an object that can do this should not exist, and the purpose of study at ',
        r('spire', 'short'),
        ' is to arrange that it does not.',
      ),
      p(
        'Nothing in this account should be taken as sympathy for ',
        r('choir'),
        ', which reads the same facts and concludes that the drowned are owed a door. Nor for ',
        r('housevarr'),
        ', which reads them and concludes that a door is a thing to which one keeps the key.',
      ),
    ),
  );
}

function tidewritCanto(): Page {
  return page(
    'tidewrit_canto',
    'Tidewrit, Canto the Eighth',
    1,
    doc(
      h(2, 'Canto the Eighth', 'center'),
      byline('from ', r('tidewrit_book'), ', put into the common tongue'),
      rule(),
      stanza(['Eight times the tongue has struck the bronze,', fn('Translator’s note. “Tongue” renders a word that means both the clapper of a bell and a speaking tongue. The pun is in the original, and I have kept it.')], ['eight times the grey sea answered, ', ...i('Here'), '.'], ['Seven times it went back down the stair'], ['and left its salt upon the step.']),
      stanza(['Then ', r('aldric', 'first'), ' rang, and would not cease,'], ['for ships were black upon the bay;'], ['the water climbed the chapel stair'], ['and knelt, and would not go away.']),
      stanza(['O you who sleep beneath the fen'], ['with salt for bread and weed for hair,'], ['we hear you counting in the dark:'], [...i('eight'), ', and ', ...i('eight'), ', and one more stair.', fn('Translator’s note. The fen folk sing this line on the Night of Lanterns without knowing where it comes from. I have heard children use it as a counting rhyme.')]),
      stanza([r('othmaruun', 'common'), ' keeps an open hand;'], ['what goes into it is not lost.'], ['He drinks the sea into ', r('throat', 'short')], ['and keeps a tally of the cost.']),
      stanza(['Ring once more and the tongue is still.'], ['Ring once more and the door is wide.'], ['The ninth will come and will not leave,'], ['and all our drowned will come inside.']),
      rule(),
      pa({ textAlign: 'center', firstLine: 'none' }, ...i('Here the eighth canto ends. The ninth is not sung.'), fn('Translator’s note. The canto stops here in every copy I have found. The ninth is said to survive in one sealed copy at Calder Spire. I have not seen it. I have been asked whether I could.')),
      pa(
        { textAlign: 'center', firstLine: 'none', spaceBeforePt: 18 },
        ...style({ fontSizePt: 9, color: '#8c7968' }, 'Found folded in the satchel of ', r('ilse'), '. The margins are full of the number eight, written over and over, and once, very small, the number nine.'),
      ),
    ),
    { layout: { fontFamily: 'crimson-pro', fontSizePt: 12, lineHeight: 1.8, justify: false, firstLineIndentEm: 0 } },
  );
}

function onFenfire(): Page {
  return page(
    'on_fenfire',
    'On Fenfire',
    1,
    doc(
      h(1, 'On Fenfire'),
      byline('Propositions, with commentary. Read before the Fellows at ', r('spire'), ' by ', r('ashdell')),
      image(md('bell'), {
        alt: 'An engraved plate of the bell, its nine bands and its clapper drawn apart.',
        caption: 'Plate III. The bell as reconstructed from the Spire soundings.',
        widthPct: 46,
        align: 'float-right',
      }),
      p(
        'The fen folk say that ',
        r('fenfire'),
        ' is the breath of the drowned, and burn it in their lanterns as a courtesy to them. I propose that it is nothing of the kind: that it is the bell itself, leaking. If I am right, it follows that the light in the marsh will go out on the day the bell is unmade, and that this is a price worth paying. I set out the reasons below in order, so that any Fellow who disagrees may say at which step.',
      ),
      h(2, 'Propositions'),
      ol(
        [p(...b('Fenfire is not a burning.'), ' It gives light without heat. It burns on standing water and is not put out by rain. A Fellow who held his hand in it for a count of sixty reported cold, then nothing, and has since had to be excused from writing.')],
        [p(...b('It is brightest nearest the bell.'), ' Readings taken from the gallery of ', r('spire', 'short'), ' across eleven nights show the light strongest over the old city and weakest at the hill of ', r('varrhold'), ', in exact proportion to the distance from ', r('throat'), '.')],
        [p(...b('It grows after a tolling.'), ' Since ', r('tolling'), ' the light over the fen has nearly doubled. Nothing else in the marsh has changed.')],
        [p(...b('It follows the old road.'), ' Kept in a lantern, fenfire shows the line of ', r('causeway'), ' under the water. ', r('fenwardens'), ' take this for a kindness. I take it for a current: the road leads to the bell, and so does the light.')],
        [p(...b('Therefore it is the bell’s work escaping,'), ' as heat escapes a kiln, and it will stop when the bell stops.')],
        [p(...b('The drowned keep clear of a fenfire lantern.'), ' So ', r('fenwardens', 'short'), ' report, and I record the report.', fn('I record also that the Wardens make this claim with great confidence, and that none of them has offered to walk the Causeway without a lantern to test it. Neither, I confess, have I.'))],
      ),
      h(2, 'Commentary'),
      p('The objection I hear most often is that the light is beautiful and old and does no harm. It is certainly old. I have set the two sets of observations side by side, so that the Fellows can judge the harm for themselves.'),
      columns(
        [
          h(3, 'At Marrow’s Hollow'),
          p('Lanterns lit at dusk by ', r('ysolde', 'title'), ' and her people, one to each marker post. The flame leans towards the sea, whatever the wind. Nobody speaks while lighting. Asked why, one said: “So we hear them.”'),
          p('Children of ', r('hollow', 'short'), ' are not taught to swim. Asked why, the same Warden said that the water is not for swimming in.'),
        ],
        [
          h(3, 'At Calder Spire'),
          p('Our own lamp, which has burned blue since ', r('concord', 'short'), ' took the tower, brightened on the night of ', r('tolling'), ' until the glass cracked. Three apprentices reported hearing singing from the water. Two were mistaken.'),
          p('The third was ', r('ilse', 'role'), ', who is fen-born and has excellent hearing. She has since asked to be excused the night watch, and I have allowed it.', fn('This was written before the Magister knew what he was allowing. The lecture was not revised.')),
        ],
      ),
      p(
        'I do not claim to know what ',
        r('othmaruun'),
        ' was, or whether the people who sang to him were heard. I claim only that an instrument which can call the sea, and which bleeds light into a whole province while it waits to be rung, is not a relic. It is a wound. ',
        r('concord'),
        ' was chartered to close wounds of this kind, and the discipline of unbinding exists for nothing else.',
      ),
      p('I am asked, finally, what the fen will be without its fire. Darker. Ordinary. Safe. I do not think ', r('fenwardens', 'short'), ' will forgive us, and I do not think we should wait for them to.'),
    ),
  );
}

function keepersRule(): Page {
  return page(
    'keepers_rule',
    'The Lantern-Keeper’s Rule',
    1,
    doc(
      h(1, 'The Lantern-Keeper’s Rule', 'center'),
      byline('As nailed inside the door at ', r('hollow', 'short'), '. Older than the door.'),
      h(3, 'Of the lantern'),
      ul(
        'Light it before dark. Not at dark. Before.',
        'The lantern is not yours. You are the lantern’s.',
        [p('Fenfire does not warm. Do not hold your hands to it.')],
        'If it gutters, stand still. Something is between you and the bell.',
        [p('Never let it go out over ', r('causeway', 'short'), '. Never.')],
      ),
      h(3, 'Of the path'),
      ul(
        'The path moves. Walk it every season or lose it.',
        'Step where the last step held.',
        [p(r('causeway', 'short'), ' is a road. Roads go both ways.')],
        'Count the lantern marks. If there is one too many, go home.',
      ),
      h(3, 'Of the drowned'),
      ul(
        'They are not angry. They are cold.',
        'Do not answer when your name comes up out of the water.',
        'Do not answer if it is your mother’s voice. Then least of all.',
        [p('Set a light for them on ', r('lanterns'), ' and they will keep to their side.')],
        [p(r('bell', 'short'), ' is not ours to ring, or break, or sell. It is ours to watch.', fn('A Concord reader has pencilled beside this line: “Then why do they keep so many lanterns?” Someone at the Hollow has written underneath: “Ask the drowned.”'))],
      ),
      rule(),
      pa({ textAlign: 'right', firstLine: 'none' }, ...i('Copied fair by '), r('ysolde', 'title'), ...i(', who had it from her mother, who had it from hers.')),
    ),
  );
}

function travellersGuide(): Page {
  return page(
    'guide',
    'A Traveller’s Guide to Saltreach',
    1,
    doc(
      h(1, 'A Traveller’s Guide to Saltreach'),
      byline('with notes on the surrounding fen, for the visitor of moderate means and immoderate curiosity'),
      p(
        'There are two reasons to visit ',
        r('saltreach'),
        '. The first is that you have business in salt, amber or eels. The second is that you have heard the stories and wish to see the place where a king drowned his own country. This guide is for the second kind of visitor; the first kind will not need it, and in any case will not buy it.',
      ),
      image(md('map'), {
        alt: 'A hand-drawn map of Harrowmere: the coast, the Blackwater, the fen, and the drowned half under the sea.',
        caption: 'Harrowmere and the drowned march. The dashed line out to sea is the old coast before the Sinking.',
        widthPct: 100,
        align: 'center',
      }),
      h(2, 'Arriving'),
      h(3, 'Blackwater Ferry'),
      p(
        'There is one dry way into town from the south, and it is ',
        r('blackwater'),
        ', a rope ferry kept by ',
        r('bran'),
        '. The crossing takes a quarter of an hour, or an hour and a quarter if he is telling you about ',
        r('sinking'),
        ', which he will. Tip him. His version is better than the one in the library at ',
        r('spire', 'short'),
        ' and has more drowning in it.',
        fn('Prices at the time of writing: two coppers a head, one for a dog, nothing for a goat if the goat is quiet.'),
      ),
      h(3, 'Saltreach'),
      p(
        'The town stands on stilts and causeways where ',
        r('blackwater', 'short'),
        '’s river meets the sea, and it smells of both. About two thousand people live here, fewer each winter. They are courteous to visitors and unhurried with them. Fog lies over the town nine days in ten; on the tenth, climb to the top of the fish-market stair and look north, and you will see the roofs of the drowned city under the water, if the light is right and you are inclined to believe it.',
      ),
      h(3, 'The Gilded Eel'),
      p(
        'The only inn worth the name is ',
        r('eel'),
        ', on the quay. By long custom it is neutral ground: weapons are hung on the eel-hooks by the door, and the landlord, ',
        r('tovin'),
        ', will sell ale to anyone and an opinion to no one. On a busy night you may see a Fellow of the Concord, a Varr guardsman and a Warden at three separate tables, studiously not looking at each other. It is the best entertainment in town and it costs nothing.',
      ),
      h(3, 'Varrhold'),
      p(
        'The stone hall of ',
        r('housevarr'),
        ' sits on the only hill in sight, which tells you most of what you need to know about the family. ',
        r('halvard'),
        ' does not receive visitors. His daughter, ',
        r('sigrun', 'rank'),
        ', commands the hold guard and has been known to receive them rather firmly. The vault under the hall was cut two generations ago for a purpose nobody will name, and has stood empty since. The guide was not shown it.',
      ),
      h(3, 'Calder Spire'),
      p(
        'Once a lighthouse, now a college of ',
        r('concord'),
        '. Its lamp burns blue and has not guided a ship in a century, and the Fellows will tell you this is not what it is for. The library is open to visitors on the first day of each month, by letter. The letter will not be answered.',
      ),
      pageBreak(),
      h(2, 'Into the fen'),
      h(3, 'Marrow’s Hollow'),
      p(
        'The fen folk, who call themselves ',
        r('fenwardens'),
        ', live on raised islands of alder root, and the oldest of these is ',
        r('hollow'),
        '. The paths to it move with the season. Do not attempt them without a guide; do not attempt them with a guide after dark. The eldest of the Wardens, ',
        r('ysolde'),
        ', is said to be seventy by her own count, and is the only person in ',
        r('harrowmere'),
        ' of whom ',
        r('halvard', 'short'),
        ' is said to be afraid.',
      ),
      h(3, 'The Sunken Causeway and the Drowned Chapel'),
      p(
        'At the lowest tides it is possible to walk ',
        r('causeway'),
        ' out from the edge of the fen, a hand’s depth under the water, following the lantern marks. Half a mile out stands ',
        r('chapel'),
        ', flooded to the sills, where on certain nights ',
        r('choir'),
        ' may be heard singing, standing in the sea up to their waists. It is a remarkable sight.',
        fn('The author did not attempt the walk. The author’s guide, a Warden, declined to take him, and then declined to say why.'),
      ),
      p(
        'Beyond the chapel the road goes on into deeper water towards ',
        r('throat'),
        ', where, it is said, ',
        r('bell', 'short'),
        ' lies. Visitors are strongly advised not to go so far, and the author is told that few who do so come back to complain about the advice.',
      ),
      h(2, 'When to come'),
      p(
        'Come for ',
        r('lanterns'),
        ', at midwinter, when every house in the march sets a light on the water for its drowned. The sight of the whole fen lit from end to end is one of the wonders of the northern Dominion, and the inns are full but not, for that one night, dangerous.',
      ),
    ),
  );
}

/* ----------------------------- letters ---------------------------- */

function lettersIntro(): Page {
  return page(
    'letters',
    'Letters and papers',
    0,
    doc(
      h(1, 'Letters and papers'),
      p('Documents that belong to particular characters. They are found, handed over or stolen in the course of the story; each reads differently depending on what the player already knows.'),
      ul(
        [p(...i('The Reeve’s Summons'), ' — delivered by ', r('sigrun', 'rank'), ' at ', r('eel', 'short'), '. Embedded in the summons scene.')],
        [p(...i('Ilse’s Unsent Letter'), ' — in ', r('ilse', 'first'), '’s room at ', r('spire', 'short'), '. Only found if the player goes looking.')],
        [p(...i('Quartermaster’s Ledger'), ' — a leaf that has worked loose from ', r('dessa'), '’s day-book.')],
      ),
    ),
  );
}

function reeveLetter(): Page {
  return page(
    'reeve_letter',
    'The Reeve’s Summons',
    1,
    doc(
      pa({ textAlign: 'right', firstLine: 'none' }, r('varrhold'), ', in ', r('harrowmere'), br(), 'The eleventh day before midwinter'),
      pa({ firstLine: 'none', spaceBeforePt: 18 }, 'To the traveller lately come over ', r('blackwater'), ', and now lodging at ', r('eel'), '.'),
      p(
        'You will forgive a letter from a stranger. You are a stranger yourself, and I think you will understand that this is the reason I am writing to you and not to someone I know.',
      ),
      p(
        'You will have heard the bell. Everyone in the march heard it. I have had ',
        r('concord', 'short'),
        ' at my door, telling me it is nothing; the fen folk at my gate, telling me it is everything; and a blind woman singing under my windows that it is the end of the world and that I should be glad. All of them want the same thing from me, which is my permission, and none of them shall have it.',
      ),
      p(
        r('bell'),
        ' is a weapon. It has been used as one before, and it drowned half of this country. Weapons are not left lying in the water for whoever is willing to wade out for them. They are held by those who answer for the peace, and in ',
        r('harrowmere'),
        ' that has been ',
        r('housevarr'),
        ' for six generations. I do not say this with pride. I say it as a man says that the roof needs mending.',
      ),
      p(
        'I need someone to bring it to me. My own people are known on the fen, and the fen does not love them. ',
        r('concord', 'short'),
        ' would not let it reach me, and ',
        r('fenwardens', 'short'),
        ' would not let it leave the water. You have no friends here and no debts. That is worth a great deal to me, and I am prepared to pay for it accordingly.',
      ),
      p('Come to the hall tomorrow at noon. ', r('sigrun', 'first'), ' will bring you, if you will come; and I would take it kindly if you came without being brought.'),
      pa({ textAlign: 'right', firstLine: 'none', spaceBeforePt: 24 }, 'With respect,', br(), br(), ...I(...style({ fontSizePt: 15, letterSpacingEm: 0.02 }, r('halvard'))), br(), 'for ', r('housevarr'), ', at ', r('varrhold')),
      rule(),
      pa({ firstLine: 'none' }, ...style({ fontSizePt: 9, color: '#8c7968' }, ...sc('Written at the dictation of '), r('halvard', 'short'), ' by ', r('dessa'), '. Sealed with the seal of ', r('housevarr'), ', an axe over a wave, pressed hard enough to crack the wax.')),
    ),
    { layout: { fontFamily: 'lora', fontSizePt: 11, marginMm: { top: 30, right: 28, bottom: 30, left: 28 }, firstLineIndentEm: 0, paragraphSpacingPt: 8, justify: false } },
  );
}

function ilseLetter(): Page {
  return page(
    'ilse_letter',
    'Ilse’s Unsent Letter',
    1,
    doc(
      pa({ firstLine: 'none' }, ...i('To my brother, who is under the water.')),
      p(
        'I heard you again last night. The ',
        r('ashdell', 'short'),
        ' says the lamp cracked from the cold. It did not crack from the cold. It cracked because everyone in the tower was listening to the sea at the same time, and the sea was singing, and you were in it.',
      ),
      p(
        'I am still copying for ',
        r('neth', 'plain'),
        '. Eight cantos now, all fair. She cannot read them, of course, but she likes to hold the pages and she says they are warm. She asked me again about the ninth. I said I had not seen it. That is true. I know where it is kept, and that is also true, and I did not say so.',
      ),
      p(
        'You used to say I should have been born a Warden, because I never could leave a light alone. I think ',
        r('ysolde', 'first'),
        ' would have taken me if I had asked. I did not ask. I went to ',
        r('spire', 'short'),
        ' because it was dry and they had books, and because I thought if I learned enough I could find out what you were saying.',
      ),
      p('I know what you are saying. You are saying ', ...i('come down'), ', or ', ...i('let us up'), '. I cannot tell which. I am not sure there is a difference, under the water.'),
      p(
        'The ',
        r('ashdell', 'short'),
        ' means to unmake the bell. If he does, the fen goes dark and you go quiet. He thinks that is mercy. I sat with him while he wrote the lecture about it and corrected his commas, and I did not say anything.',
      ),
      p('I will light you a lantern at midwinter, the same as every year. I do not know yet what else I will do.'),
      pa({ textAlign: 'right', firstLine: 'none' }, ...i('— I.')),
    ),
  );
}

function ledger(): Page {
  return page(
    'ledger',
    'Quartermaster’s Ledger, Loose Leaf',
    1,
    doc(
      pa({ firstLine: 'none' }, ...b('STORES, VARRHOLD. LOOSE LEAF, NOT FOR THE DAY-BOOK.')),
      pa({ firstLine: 'none' }, 'Drawn up at the Reeve’s order, against the day ', r('bell', 'short'), ' is in the vault.'),
      h(3, 'Provision'),
      ul('Rope, forty fathom, tarred. Two coils.', [p('Lamp oil, six casks. (NOT ', r('fenfire'), '. Reeve’s order.)')], [p('Irons, twelve pair. Twenty if ', r('choir', 'short'), ' resists.')], 'Oak for the vault door, to be cut to the old measure.'),
      h(3, 'To be taken up'),
      ol(
        [p(r('neth'), ' and those who sing with her. Gently. She is blind.')],
        [p(r('bran'), '. Talks to everyone. ', ...hl(YELLOW, 'Ask what he has told the stranger.'))],
        [p(...st(r('tovin'), '. Sells to all four.'), ' ', ...HL(GREEN, 'No. ', r('eel', 'short'), ' stays open. We need somewhere they all come to.'))],
        [p(r('ilse'), ', apprentice at ', r('spire', 'short'), '. ', ...HL(ROSE, 'Copying for ', r('choir', 'short'), ': seen at ', r('chapel', 'short'), ' twice.'), ' Hold until ', r('ashdell', 'short'), ' is told.')],
        [p(...st(r('ashdell'), '.'), ' Dominion charter. Cannot be touched. Ask ', r('halvard', 'short'), '.')],
        [p(r('ysolde'), '. ', ...b('Not'), ' to be taken. To be watched. Every Warden on the fen would come for her.')],
        [p(r('wayfarer'), '. ', ...hl(YELLOW, '?'), ' Depends.')],
      ),
      rule(),
      pa({ firstLine: 'none' }, ...i('In another hand, at the foot of the leaf: '), r('sigrun', 'first'), ' has seen this. ', ...hl(ROSE, 'She is not to see the next one.'), ' — ', r('dessa', 'first'), '.'),
    ),
    { layout: { fontFamily: 'courier-prime', fontSizePt: 10, lineHeight: 1.45, justify: false, hyphenate: false, firstLineIndentEm: 0, paragraphSpacingPt: 6 } },
  );
}

/* ----------------------------- codex ------------------------------ */

function codexIntro(): Page {
  return page(
    'codex',
    'Codex',
    0,
    doc(
      h(1, 'Codex'),
      p('Reference pages for the writer and, in a lighter form, for the in-game codex. These are written plainly and may say things the characters do not know. Where they do, it is marked.'),
      p('The entities hold the short facts (ages, seats, what each person wants). These pages hold what does not fit in a field.'),
    ),
  );
}

function factions(): Page {
  const faction = (key: string, wants: Inline[], offers: Inline[], leader: Inline[], ending: string, colour: string): RichNode[] => [
    { type: 'heading', attrs: { level: 2, textAlign: null }, content: [r(key)] },
    ul([p(...b('Wants: '), ...wants)], [p(...b('Offers '), r('wayfarer'), ...b(': '), ...offers)], [p(...b('Led by: '), ...leader)], [p(...b('Ending: '), ...style({ color: colour }, ...i(ending)))]),
  ];
  return page(
    'factions',
    'Factions',
    1,
    doc(
      h(1, 'Factions'),
      p('Four powers want ', r('bell'), '. None of them is wrong about it, which is the point: each ending should feel like a reasonable thing a decent person might choose, and each should cost something the player can name.'),
      image(md('sigils'), { alt: 'The four sigils side by side: a flame in a ring, an axe over a wave, a lantern among reeds, nine arcs.', caption: 'The four sigils, as they appear on banners, seals and doors.', widthPct: 100, align: 'center' }),
      ...faction(
        'concord',
        ['to unmake the bell, and with it the old magic of the fen. They believe it is a wound in the world.'],
        ['knowledge: where the bell is, what the tolling means, and the discipline to end it. Trust is earned by honesty and by bringing evidence.'],
        [r('ashdell'), ', at ', r('spire'), '.'],
        'The Bell Silenced',
        '#5d7389',
      ),
      ...faction(
        'housevarr',
        ['the bell locked in the vault at ', r('varrhold'), ', where nobody can ring it but ', r('halvard', 'short'), '.'],
        ['protection, money, a place. An oath is asked early and is hard to take back.'],
        [r('halvard'), '; the guard is commanded by ', r('sigrun'), '.'],
        'The Reeve’s Peace',
        '#b0554b',
      ),
      ...faction(
        'fenwardens',
        ['nothing done. The bell watched, the lanterns lit, the paths kept. They want a keeper more than they want a victory.'],
        [r('lantern'), ', the safe way over ', r('causeway', 'short'), ', and a home, if the Wayfarer will stay.'],
        [r('ysolde'), ', at ', r('hollow'), '.'],
        'Warden of the Fen',
        '#6e8262',
      ),
      ...faction(
        'choir',
        ['the ninth tide rung, so that the sea, and the drowned with it, come home.'],
        ['the hymn, a door into ', r('chapel', 'short'), ', and the one thing nobody else can offer: an answer from the dead.'],
        [r('neth'), ', at ', r('chapel'), '.'],
        'The Tide Returns',
        '#7d5a78',
      ),
      h(2, 'Between them'),
      p(
        r('eel'),
        ' is the one place all four meet, and ',
        r('lanterns'),
        ' the one night they meet unarmed. Most of the faction scenes are written to happen in one or the other, so that the player sees each power in front of the others, not only on its own ground.',
      ),
    ),
  );
}

function bellAndTides(): Page {
  return page(
    'bell_tides',
    'The Bell and its Tides',
    1,
    doc(
      h(1, 'The Bell and its Tides'),
      p(
        r('bell'),
        ' was cast to command the sea. Each toll calls a tide; each tide, until the eighth, went out again. The fen calls it ',
        r('bell', 'fen'),
        ', and speaks of it ringing as of someone speaking. It cannot be rung without ',
        r('clapper'),
        ', which ',
        r('aldric', 'short'),
        ' took out as he drowned.',
      ),
      h(2, 'The eight tolls'),
      ol(
        [p(...b('The founders’ toll.'), ' Rung once at the casting. ', r('tidewrit_book'), ' says the nine founders walked into the tide it called, singing, and went out with it.')],
        [p(...b('The grounded fleet.'), ' To float the old royal fleet off a sandbar at the harbour mouth. The tide stood a day and a night.')],
        [p(...b('The salt-store fire.'), ' To drown a fire in the royal salt-stores. The fire went out. So did a year’s salt.')],
        [p(...b('The eel famine.'), ' The fen flooded in a hungry spring and the eels came in with it. The fen folk still count years from it.')],
        [p(...b('The dry year.'), ' To fill the meres in a drought. Remembered fondly; nobody died.')],
        [p(...b('The claimant’s toll.'), ' Rung in anger by a pretender to the throne. The tide went out and took him with it.')],
        [p(...b('The harbour toll.'), ' To scour the silt from the harbour mouth. The last ordinary toll.')],
        [p(...b('The eighth.'), ' Rung by ', r('aldric', 'first'), ' against the fleet in the year 412. The tide came in and stayed. This is ', r('sinking'), '.')],
      ),
      h(2, 'The Tolling'),
      p(
        'The story opens on ',
        r('tolling'),
        ': the bell heard under the fen for the first time in three hundred years. Every faction reads it as a sign that the ninth is near.',
      ),
      quote(
        p(
          ...b('Writers only. '),
          'Nobody rang it. The sound is the eighth tide settling at last, the sea finishing what it began in 412. ',
          r('ashdell', 'short'),
          ' works this out at ',
          r('spire'),
          ', and it changes the argument: the bell is not waking up. The danger is not that someone else will ring it. The danger is only ever whoever carries the clapper.',
        ),
      ),
      h(2, 'The ninth'),
      p(
        r('ninth'),
        ' is the tide that comes in and stays. The bell’s ninth band was left blank by its founders. The ninth canto of ',
        r('tidewrit_book'),
        ' survives in one sealed copy at ',
        r('spire', 'short'),
        '. ',
        r('choir'),
        ' believes the ninth tide brings the drowned home; ',
        r('concord', 'short'),
        ' believes it drowns the rest of the march. Both are right. That is ',
        ...i('The Tide Returns'),
        ', and the ending should not pretend otherwise.',
      ),
    ),
  );
}

function glossary(): Page {
  return page(
    'glossary',
    'A Short Glossary',
    1,
    doc(
      h(1, 'A Short Glossary'),
      term([r('fenfire')], 'The pale, cold flame that rises from the marsh. ', r('fenwardens'), ' burn it in their lanterns; ', r('concord', 'short'), ' says it is the bell leaking.'),
      term([r('tidewrit')], 'The script of the old sea-faith, and the hymns written in it. Reading it aloud near water is unwise. The hymnal itself is ', r('tidewrit_book'), ', in nine cantos.'),
      term([r('ninth')], 'The last toll of the bell: the tide that comes in and stays.'),
      term([r('othmaruun')], 'The drowned god of the old faith, called ', r('othmaruun', 'common'), ' by the fen. Whether he exists is left open; ', r('choir', 'short'), ' hears something.'),
      term([r('harrowmere', 'old')], 'Old name for ', r('harrowmere'), ', used by the fen and by ', r('choir', 'short'), '. Officials do not use it.'),
      term(['Eel-hooks'], 'The iron hooks by the door of ', r('eel', 'short'), ', where weapons are hung. To come in armed is to leave the custom, and everyone will know.'),
      term(['Lantern marks'], 'Posts along ', r('causeway', 'short'), ' where the Wardens hang their lights. To count one too many is a bad sign.'),
      term(['Unbinding'], 'The discipline of ', r('concord'), ': taking apart what magic has made. ', r('ashdell', 'family'), ' is its senior master.'),
      term(['The old count'], 'Years as reckoned by the kings of the march; ', r('sinking'), ' was in 412. The Dominion uses another reckoning, and nobody in ', r('saltreach'), ' does.'),
      term([r('wayfarer', 'title')], 'What the Wardens call the ', r('wayfarer'), ' once ', r('ysolde', 'first'), ' has offered ', r('lantern', 'short'), '. The fen folk say ', r('wayfarer', 'fen'), '.'),
      term(['Salt meadow'], 'Grazing land the sea floods at the spring tides. Most of the march was salt meadow before the Sinking; most of what remains still is.'),
    ),
  );
}

/* ----------------------------- notes ------------------------------ */

function notesIntro(): Page {
  return page(
    'notes',
    'Writer’s notes',
    0,
    doc(
      h(1, 'Writer’s notes'),
      p('Working notes. Not part of the book: these pages are marked to be left out of every export. They are honest about what is not finished.'),
    ),
    { excludeFromExport: true },
  );
}

function tone(): Page {
  const who = (key: string, ...rest: Inline[]) => pa({ firstLine: 'none', spaceAfterPt: 6 }, ...B(r(key)), ' — ', ...rest);
  return page(
    'tone',
    'Tone and voice',
    1,
    doc(
      h(1, 'Tone and voice'),
      p('Cold, wet, restrained. The fen is not evil and nobody in it is a villain. Every faction has a good argument and a blind spot, and the writing should let the player see both without being told which is which.'),
      h(2, 'How they speak'),
      who('halvard', 'Never raises his voice. Long, reasonable sentences that close like a door. The threat is in how sensible he sounds.'),
      who('sigrun', 'Short and practical. Asks questions she already knows the answer to, to see if you will lie.'),
      who('ashdell', 'Precise, a little pompous, warm underneath. Corrects grammar when frightened. Never swears.'),
      who('ilse', 'Quick, wry, careful. Changes the subject when the sea comes up. Her letters are plainer than her speech.'),
      who('ysolde', 'Short sentences. Does not repeat herself. If the player asks twice, she has already answered.'),
      who('bran', 'Talks to fill the quiet. Old songs, half-remembered. Funny until he is not.'),
      who('neth', 'Gentle and certain. Never lies. Leaves out what things cost.'),
      who('aldric', 'Formal, old-fashioned but not archaic. Tired beyond telling. Speaks of ', r('sinking'), ' as of a decision, not a disaster.'),
      who('tovin', 'Says as little as possible. Talks about the weather to avoid talking about anything else.'),
      h(2, 'Do'),
      ul('Let concrete things carry feeling: salt on a stair, a cracked lamp, wax pressed too hard.', 'Keep choices short and plain, so they read in any temper.', 'Give each faction a moment of real decency, on screen.', 'Use British spelling throughout.'),
      h(2, 'Don’t'),
      ul(
        'No “thee” and “thou”. No “’tis”. Old is not the same as archaic.',
        [p('Don’t name the ', r('wayfarer'), '. Characters use the title that fits their faction.')],
        'Don’t let anyone explain the bell in full. Each knows a part.',
        'No exclamation marks in narration.',
      ),
    ),
    { excludeFromExport: true },
  );
}

function structure(): Page {
  return page(
    'structure',
    'Structure',
    1,
    doc(
      h(1, 'Structure'),
      p('Three acts, four endings. The map draws one lane per ending; this page is the same thing in words.'),
      h(2, 'Act one: the town'),
      p(
        'Opens at ',
        r('blackwater'),
        ' at dusk, on ',
        r('tolling'),
        '. The ',
        r('wayfarer'),
        ' crosses with ',
        r('bran', 'trade'),
        ' (optional side scene: his telling of ',
        r('sinking'),
        ', to set against the account kept at ',
        r('spire', 'short'),
        '). At ',
        r('eel'),
        ' all four factions are seen once. Every lane then passes through the summons at ',
        r('varrhold'),
        ', where ',
        r('halvard', 'short'),
        ' sets the task.',
      ),
      h(2, 'Act two: the factions'),
      p(
        'The first real decision is the oath. Swearing to ',
        r('housevarr'),
        ' sets ',
        ...i('varr_oath'),
        ' and puts the player on the lane of ',
        r('halvard', 'short'),
        ', with ',
        r('sigrun', 'rank'),
        ' as escort. Staying free opens the other three: ',
        r('spire'),
        ' for ',
        r('concord', 'short'),
        ', ',
        r('hollow'),
        ' for ',
        r('fenwardens', 'short'),
        ', ',
        r('chapel'),
        ' for ',
        r('choir', 'short'),
        '.',
      ),
      ul(
        [p(...b('Concord. '), 'Trust (', ...i('concord_trust'), ') grows by bringing evidence. Catching ', r('ilse', 'first'), ' copying ', r('tidewrit'), ' is the side scene that matters most: handing her over raises trust; sparing her sets ', ...i('spared_ilse'), ' and she opens the chapel door later.')],
        [p(...b('Wardens. '), ...i('fen_trust'), ' at 2 or more and ', r('ysolde', 'first'), ' offers ', r('lantern'), '.')],
        [p(...b('Choir. '), 'Staying for the whole hymn in the chapel sets ', ...i('heard_the_choir'), '. Leaving early is always allowed and always remembered.')],
      ),
      p(
        r('lanterns'),
        ' sits across several lanes: every faction in one place, unarmed. It is where a player on one path sees what the others would have offered.',
      ),
      h(2, 'Act three: the water'),
      p(
        'All remaining lanes meet again on ',
        r('causeway'),
        '. Under the water the ',
        r('wayfarer'),
        ' finds ',
        r('aldric'),
        ', who will give up ',
        r('clapper'),
        ' (',
        ...i('has_clapper'),
        ') if asked. The final decision is at ',
        r('throat'),
        '. The clapper can be taken or left with him, and that choice narrows what follows. Each ending is offered only if its lane is still open:',
      ),
      ol(
        [p(...style({ color: '#5d7389' }, ...b('The Bell Silenced')), ' — needs ', ...i('concord_trust'), ' 2 or more and the clapper, and is closed to anyone who stayed for the whole hymn.')],
        [p(...style({ color: '#b0554b' }, ...b('The Reeve’s Peace')), ' — open to anyone sworn, and to anyone the Wardens do not yet trust. Swearing closes the lane of ', r('choir', 'short'), ' for good; breaking the oath on the causeway closes this one.')],
        [p(...style({ color: '#7d5a78' }, ...b('The Tide Returns')), ' — needs the whole hymn heard and the clapper taken. Handing ', r('ilse', 'first'), ' to ', r('ashdell', 'short'), ' closes it.')],
        [p(...style({ color: '#6e8262' }, ...b('Warden of the Fen')), ' — needs ', ...i('fen_trust'), ' 2 or more and no oath standing.')],
      ),
      p('Check the story map for the exact lock-outs on each edge; the map is the source of truth and this page should be updated when it changes.'),
    ),
    { excludeFromExport: true },
  );
}

function openQuestions(): Page {
  return page(
    'questions',
    'Open questions',
    1,
    doc(
      h(1, 'Open questions'),
      ol(
        [p(...b('Is the oath too early?'), ' The player swears to ', r('housevarr'), ' before meeting anyone else properly. That may be the point (the Reeve moves first) or it may feel like a trap. Playtest both.')],
        [p(...b('Does the twist land?'), ' If the player never visits ', r('spire'), ', they never learn that the tolling is the eighth tide settling. Should ', r('bran', 'nick'), ' be able to guess it?')],
        [p(...B('Is the ending for ', r('choir', 'short'), ' too sympathetic?'), ' ', r('neth'), ', ', r('neth', 'title'), ', never lies. The cost of the ninth tide is a whole province. Is that on screen enough?')],
        [p(...B('What does ', r('sigrun', 'first'), ' do on the other lanes?'), ' At the moment she disappears after the summons unless the player swears. She deserves a scene on the Wardens’ lane.')],
        [p(...b('The ninth canto.'), ' Should the player ever read it? Writing it is a risk. Not writing it is a different risk.')],
        [p(...B(r('ilse', 'first'), '’s brother.'), ' He is Joss in the script now, because he has lines under the water. Was he better without a name?')],
      ),
      rule(),
      pa({ firstLine: 'none' }, ...i('Cut, but kept here in case: a fifth faction of salt merchants who want the bell for the tides. Too many cooks.')),
    ),
    { excludeFromExport: true },
  );
}

/* ----------------------------- build ------------------------------ */

export function buildTexts(): { pages: Page[]; media: DemoMedia[]; coverMediaId: Id } {
  const pages = [
    startHere(),
    booksIntro(),
    sinking(),
    tidewritCanto(),
    onFenfire(),
    keepersRule(),
    travellersGuide(),
    lettersIntro(),
    reeveLetter(),
    ilseLetter(),
    ledger(),
    codexIntro(),
    factions(),
    bellAndTides(),
    glossary(),
    notesIntro(),
    tone(),
    structure(),
    openQuestions(),
  ];
  return { pages, media: demoMedia(), coverMediaId: md('cover') };
}
