import type { Condition, StoryEdge, StoryGraph, StoryNode } from '@/core/types';
import { add, atLeast, choice, direct, edge, embed, flag, line, narr, node, opt, set, va } from './kit';
import { BEATS, ENDINGS, VARIABLES } from './world';

/**
 * The branching story of the demo project.
 *
 * Shape, top to bottom:
 *
 *   Act I    rows 0-3   one trunk on all four lanes: the ferry, the inn, the
 *                       Reeve's hall, the oath.
 *   Act II   rows 4-8   the lanes part. Each power has its own thread; the
 *                       Night of Lanterns (row 7) gathers them once.
 *   Act III  rows 9-12  the Causeway, the Drowned King, the Throat, and the
 *                       four endings.
 *
 * Lock-outs are carried twice: on the edge (so the map can show a lane
 * closing) and in the variables (so a play-through cannot reach an ending it
 * has closed).
 */

const ALL = ['silence', 'reeve', 'tide', 'warden'];

const all = (...of: Condition[]): Condition => ({ op: 'all', of });
const any = (...of: Condition[]): Condition => ({ op: 'any', of });
const below = (key: string, value: number): Condition => ({ op: '<', variableId: va(key), value });
const no = (key: string): Condition => flag(key, false);

/** A voice with no entity behind it. */
const voice = (label: string, text: string, direction?: string) => line(null, text, { label, ...(direction ? { direction } : {}) });

/* What each ending asks for at the Throat. One of the Reeve's or the Wardens' is always met. */
const CAN_SILENCE = all(atLeast('concord_trust', 2), flag('has_clapper'), no('heard_the_choir'));
const CAN_REEVE = any(flag('varr_oath'), below('fen_trust', 2));
const CAN_TIDE = all(flag('heard_the_choir'), flag('has_clapper'));
const CAN_WARDEN = all(atLeast('fen_trust', 2), no('varr_oath'));

/* ------------------------------------------------------------------ */
/* Act I: the trunk                                                   */
/* ------------------------------------------------------------------ */

function actOne(): StoryNode[] {
  return [
    node(BEATS.arrival, 'start', 'Blackwater Ferry', {
      lanes: ALL,
      row: 0,
      location: 'blackwater',
      entities: ['wayfarer', 'bran', 'tolling', 'bell', 'saltreach'],
      summary: 'Dusk on the rope ferry into Saltreach. Halfway across, a bell that sank three hundred years ago sounds under the marsh, and the ferryman stops pulling.',
      script: [
        direct('Open on fog and the creak of the ferry rope. No music until the toll.'),
        narr('The ferry is a raft with a rail and a rope. The ferryman hauls it across hand over hand and talks the whole way, mostly to the rope.'),
        line('bran', "Saltreach in winter. You've lost a bet or you're selling something. Don't tell me which. I like to guess."),
        narr('Halfway over, the water shivers. Then you hear it: one stroke of a bell, low and a long way down, from no direction you could point to.'),
        direct("The toll should be felt in the controller before it is heard. Hold on the ferryman's hands: he has stopped pulling."),
        line('bran', "That'll be the Old Tongue. It's been under the fen since before my grandmother's grandmother and never said a word. I'd take the next ferry back, if there was one. There isn't. I'm it.", { direction: 'after a while' }),
        narr('On the far bank lamps are being lit in Saltreach, one after another, faster than a lamplighter walks.'),
        choice(
          'The ferryman has not started pulling again.',
          opt('"What is the Old Tongue?"', 'arrival_tale'),
          opt('Take the rope and pull.', 'arrival_eel'),
        ),
      ],
    }),

    node(BEATS.ferrymanTale, 'scene', "The Ferryman's Tale", {
      lanes: ['warden'],
      row: 0,
      side: true,
      location: 'blackwater',
      entities: ['bran', 'sinking', 'aldric', 'bell', 'ninth'],
      summary: 'Bran tells the Sinking the way the fen tells it: eight tides rung, and a ninth that no song explains.',
      script: [
        line('bran', 'A bell. The bell. King Aldric had it cast to give the sea its orders. One stroke, one tide, in or out as he pleased.'),
        line('bran', 'Seven times it rang and seven times the sea did as it was told. Then a fleet came up out of the south, more sails than gulls, and he rang the eighth.'),
        narr('He is pulling again as he talks, slowly, as if the rope were listening.'),
        line('bran', "The song says the sea came in over that fleet like a hand over a candle. It doesn't dwell on the hand not stopping. Half the kingdom's down there. The good half, my mother said, but she said that about everything she'd lost."),
        line('bran', "The Concord will tell you it's more complicated. They've got it written down. I've only got it right.", { direction: 'wry' }),
        line('bran', "Nine tides in the old hymn, mind, and eight rung. Nobody sings what the ninth is for. That's the bit I'd want written down."),
      ],
    }),

    node(BEATS.gildedEel, 'scene', 'The Gilded Eel', {
      lanes: ALL,
      row: 1,
      location: 'eel',
      entities: ['tovin', 'ilse', 'sigrun', 'fenwardens', 'concord', 'choir', 'housevarr', 'lantern'],
      summary: "Neutral ground on the quay. Every power in Harrowmere has someone in the room, and the Reeve's daughter comes in with a letter for the only stranger in town.",
      script: [
        narr('The Gilded Eel is loud the way a room is loud when nobody wants to be the first to stop talking. By the door a row of iron eel-hooks holds two axes, a billhook, a dozen knives and a brass-shod rod.'),
        line('tovin', "Hang what you're carrying. House rule, and it's older than the house. Ale's a penny, stew's two, and what I think about that bell isn't for sale."),
        narr('Two marsh folk in reed cloaks sit at the hearth with a horn lantern on the table between them, lit, though the room is bright. A girl with ink on her cuffs is counting out coins for lamp oil. By the window a woman is humming eight bars of something, and stops when people look, and starts again.'),
        line('ilse', 'Six flasks. The Magister says the lamp is not to go out tonight, whatever it costs.', { direction: 'to the innkeeper' }),
        line('tovin', 'Then it costs double. Night like this, everyone wants a light.'),
        direct('Let the player look at each table before the door opens. Each is a first sight of a faction: Wardens at the hearth, the Concord at the counter, the Choir at the window. House Varr comes in last.'),
        narr('The door lets in the cold. A captain in a red cloak hangs a bearded axe on the last free hook without looking, as if the hook were hers.'),
        line('sigrun', "I want whoever came over on the last ferry. Reed says he couldn't get a name out of you. Good. My father has work for someone like that."),
        embed('reeve_letter'),
        line('sigrun', "Noon, up the hill. He's asked the Spire and the fen as well, so wear something you can stand about in. Finish your drink. It's the last quiet hour any of us will get."),
        choice(
          'An hour to spend, and a room to spend it in.',
          opt("Carry the apprentice's oil out to her cart.", 'eel_summons', { effects: [add('concord_trust')] }),
          opt('Sit down by the lantern at the hearth.', 'eel_summons', { effects: [add('fen_trust')] }),
          opt('Drink alone, and listen.', 'eel_summons'),
        ),
      ],
    }),

    node(BEATS.summons, 'event', 'The Summons', {
      lanes: ALL,
      row: 2,
      location: 'varrhold',
      entities: ['halvard', 'sigrun', 'ashdell', 'ysolde', 'causeway', 'lanterns', 'bell', 'clapper'],
      summary: "The Reeve's hall at Varrhold. The Reeve, the Magister and Elder Marrow agree on one thing only: the Causeway must be walked by someone the dead cannot name.",
      script: [
        direct("Wide shot of the hall from the door: one long table, three parties, nobody sitting but the Reeve. Sigrun takes her place behind her father's chair."),
        narr('Varrhold is stone on the only hill for miles, and the hall is cold. A man in slate-grey robes and an old woman with a horn lantern stand as far from each other as the table allows.'),
        line('halvard', "Thank you for coming up. I'm told you have no people here and no business here. Today that is worth more to me than a company of spears, and I'd like you to know I know it."),
        line('ashdell', 'What the Reeve means is that the drowned call the living by name. It is how they take them. Every soul born in Harrowmere has a name the water knows.'),
        line('ysolde', "Yours it doesn't."),
        line('halvard', 'Three nights from now is the Night of Lanterns. The night after, the tide goes out further than on any other of the year, and the Sunken Causeway can be walked to the old city. The bell lies there. Its clapper lies there, somewhere apart. I want both found before that sound brings the sea back.'),
        line('ashdell', "'Brings the sea back.' It is doing nothing of the kind, yet, and I would thank you not to say so in front of people who will repeat it.", { direction: 'sharply' }),
        line('ysolde', 'It should be left. Watched and left. We have done it three hundred years.'),
        line('halvard', "And last night it rang, Elder. I don't raise my voice in this hall. I am only asking whether 'left' is still a thing we can afford."),
        narr('Nobody answers him. All three of them are looking at you.'),
      ],
    }),

    node(BEATS.oath, 'decision', 'The Oath', {
      lanes: ALL,
      row: 3,
      location: 'varrhold',
      entities: ['halvard', 'sigrun', 'ashdell', 'ysolde', 'housevarr'],
      summary: "The Reeve offers stores, an escort and a title in return for an oath. Swearing shuts the Choir's door for good; refusing means finding another road to the water.",
      script: [
        narr('The Reeve has a dish of salt brought and set on the table between you. It is grey fen salt, coarse, with the dent of a thumb already in it.'),
        line('halvard', "House Varr keeps an old commission for a sword hired from outside the march. Warden-Errant. It carries my stores, my daughter's escort and my protection, which is the only kind in Harrowmere that is written down."),
        line('halvard', "In return, what you bring back from the Causeway comes up this hill and nowhere else. I'd sooner have that said aloud than assumed."),
        line('sigrun', 'He means it kindly. He means all of it kindly. Remember that when you decide.', { direction: 'low, as she passes you' }),
        line('ashdell', "Before you put your thumb in anybody's salt, come and learn what the thing is. An hour at the Spire. I ask nothing else."),
        line('ysolde', 'Or come and see it kept. The path is lit from the Saltreach quay at dusk.'),
        direct('Swearing is the first lock-out: the Choir will not admit anyone with Varr salt on their hand. Hold on the dish a beat longer than is comfortable.'),
        choice(
          'The salt is on the table.',
          opt('Press your thumb into the salt. Swear.', 'oath_swear'),
          opt('"Not yet. I\'ll hear the Magister first."', 'oath_spire'),
          opt('"Neither. Not today."', 'oath_alone'),
        ),
      ],
    }),
  ];
}

/* ------------------------------------------------------------------ */
/* Act II: the threads                                                */
/* ------------------------------------------------------------------ */

function actTwo(): StoryNode[] {
  return [
    /* ---- House Varr ---- */
    node('varr_stores', 'scene', "The Quartermaster's Stores", {
      lanes: ['reeve'],
      row: 4,
      location: 'varrhold',
      entities: ['dessa', 'sigrun', 'housevarr'],
      summary: 'Sworn in, the Wayfarer is outfitted by Quartermaster Vane, who writes down everything that leaves her hand and leaves one ledger open on her desk.',
      script: [
        narr('The stores are under the hall, dry and well swept. The Quartermaster issues you a coil of tarred rope, a week of hard bread, a bag of salt and a copy of an old survey chart, and writes each one down as it leaves her hand.'),
        line('dessa', "Sign for the rope. Make a mark if you've no name and I'll write 'Warden-Errant' beside it. The chart is a copy. I want it back all the same."),
        line('dessa', 'The Captain walks you to the Spire for the Magister\'s answer, which the Reeve has paid for, and then to the water. You are not to pay for anything else. If anyone offers you a thing for nothing, tell me who.'),
        narr('A boy calls her up to the yard over a short count of lamp oil. She goes, and takes her keys, and leaves the long ledger open on the desk.'),
        line('sigrun', "Ready? She'll be a quarter of an hour. She always is, over oil.", { direction: 'from the stair' }),
        choice(
          'The ledger lies open at a page headed with the date of the lowest tide.',
          opt('Read the page.', 'stores_ledger'),
          opt('Go up to the Spire with the Captain.', 'stores_spire'),
          opt('"I\'ve heard enough scholars. Take me down to the water."', 'stores_road'),
        ),
      ],
    }),

    node('dessa_ledger', 'scene', 'The Long Ledger', {
      lanes: ['reeve'],
      row: 4,
      side: true,
      location: 'varrhold',
      entities: ['dessa', 'halvard', 'ysolde', 'ilse', 'tovin', 'fenwardens'],
      summary: "The Quartermaster's list of who is to be held on the morning the vault is closed. Putting it back keeps the Reeve's road; cutting it out leads to the fen.",
      script: [
        narr("It is a list of names in the Quartermaster's square hand, under the heading 'To be held, the morning the vault is closed.' Beside each is a ruled column: where they sleep, who is to fetch them, what it will cost to feed them."),
        narr("Every lantern-keeper of the Fenwardens, by steading. 'Tarn, I., apprentice, Calder Spire.' 'Hale, T., innkeeper, for questioning only.' Near the foot, added in a different ink: 'Marrow, Y. Gently. She is old.'"),
        direct('Let the player scroll the whole list. It should be long enough to be tedious. The tedium is the point.'),
        voice('Note in the margin', 'Not before the bell is in. Not one hour before. H.V.'),
        choice(
          'Footsteps on the yard stair.',
          opt('Close the ledger as you found it.', 'ledger_spire'),
          opt("Cut the page out and take it to Marrow's Hollow.", 'ledger_hollow', { effects: [add('fen_trust')] }),
        ),
      ],
    }),

    node('sigrun_road', 'scene', 'The Dyke Road', {
      lanes: ['reeve'],
      row: 6,
      location: 'harrowmere',
      entities: ['sigrun', 'halvard', 'varrhold', 'housevarr'],
      summary: 'On the road down from the hill, Sigrun Varr talks about the vault her great-grandfather cut and the father who means to fill it. She has never had to choose between him and the march.',
      script: [
        narr('The road runs along a dyke with the fen on both sides. The Captain walks on the seaward edge, from habit, and sets a pace that takes for granted you can keep it.'),
        line('sigrun', "My great-grandfather cut the vault. It's stood empty since, behind a door a hand thick. When I was small I thought it was where they'd put me if I was bad."),
        line('sigrun', "My father isn't a cruel man. He counts. Every winter he counts who's left, and every winter it's fewer, and he thinks that if he held the one thing that matters he could make the number stop."),
        narr('She touches the axe at her belt: not the edge, the worn place on the haft.'),
        line('sigrun', "My mother's. She held the Saltreach dyke the winter it went, with this and forty eel-fishers. She used to say the march is the people standing on it. He says the march is whatever is still here in the morning. I've never had to pick."),
        choice(
          'She is waiting to see what sort of company you are.',
          opt('"The Wardens have kept it three hundred years without a door."', 'road_night', { effects: [add('fen_trust')] }),
          opt('"He\'s right. Somebody has to hold it."', 'road_night'),
          opt('Say nothing. Keep her pace.', 'road_night'),
        ),
      ],
    }),

    /* ---- the quay: between the Choir and the Wardens ---- */
    node('low_water', 'scene', 'Low Water', {
      lanes: ['tide', 'warden'],
      row: 4,
      location: 'saltreach',
      entities: ['choir', 'fenwardens', 'lantern', 'ysolde'],
      summary: 'Having sworn to no one, the Wayfarer comes down to the Saltreach quay at dusk and stands between a woman singing in the water and a lantern on the boards.',
      script: [
        narr('Nobody stops you leaving Varrhold. By dusk you are on the Saltreach quay with the tide out and the mud shining, and nowhere you have promised to be.'),
        narr('The woman from the inn window is standing in the channel up to her knees, skirts floating, humming the same eight bars. Further along the boards a boy in a reed cloak is hanging a horn lantern on a post, and watching her the way you watch a dog you do not know.'),
        voice('Woman in the water', "You hear it too, then. Most pretend. Come down. It isn't cold once you stop minding."),
        voice('Woman in the water', "Everyone has someone out there. You came a long way so as not to hear yours. They don't mind. They're patient. It's all they are now."),
        voice('Warden boy', "Don't answer her. — Elder said if I saw you I was to say the Hollow has a fire, and the path's lit till the tide turns. That's all she said. It's a lot, for her."),
        direct("Two lights: the lantern on the boards, warm and steady; and the water's own faint shine around the woman. The player walks towards one of them."),
        choice(
          'The mud ticks as the water leaves it.',
          opt('Go down into the water.', 'low_chapel'),
          opt('Follow the lantern.', 'low_hollow'),
        ),
      ],
    }),

    /* ---- the Ember Concord ---- */
    node(BEATS.calderSpire, 'scene', 'Calder Spire', {
      lanes: ['silence'],
      row: 5,
      location: 'spire',
      entities: ['ashdell', 'ilse', 'sigrun', 'concord', 'bell', 'clapper', 'tolling', 'ninth'],
      summary: 'In the lamp room of the old lighthouse, Magister Ashdell explains what the Tolling really is: not a new stroke but the eighth one ending. He wants the clapper brought to him and no one else.',
      script: [
        narr('Calder Spire was a lighthouse before it was a college, and the stair is still a lighthouse stair. At the top the great lamp burns blue and lights nothing. Below it, every flat surface is paper.'),
        narr('Captain Varr waits on the landing with her arms folded. She has been sent for an answer and means to be given one in a sentence.', flag('varr_oath')),
        line('ashdell', 'Sit. Not on those, those are in order. Ilse, the Sinking tables. And shut the hatch, the lamp dislikes a draught.'),
        line('ashdell', 'Here is the difficulty. A bell with no tongue cannot toll. Aldric took the clapper out with his own hands as the water closed over him; every account agrees on it. Therefore the bell is not tolling.'),
        line('ashdell', 'What you heard is the eighth stroke. Still ending. Three hundred years of one note dying away, and the tide it called has never quite finished coming in. Now it is settling. That sound is the last of it.'),
        line('ilse', "And once it's settled, it can be struck again.", { direction: 'not looking up' }),
        line('ashdell', "It may be struck again. 'Can' is for clocks. Yes. The ninth tide comes in and does not go out, and for the first time since the Sinking nothing stands in its way but one missing piece of bronze."),
        line('ashdell', 'The bell is a wound in the world. One does not lock a wound in a vault, or hang a lantern over it. One closes it. I have the method. But the method wants the whole instrument, and the tongue is part of the instrument. Bring me the clapper. Not the Reeve. Not the fen. Me.'),
        narr('The apprentice gathers up an armful of papers that are not the ones he asked for, and goes down the stair faster than the stair allows.'),
        choice(
          'The Magister is waiting. Somewhere below, a door closes.',
          opt('"You\'ll have the clapper."', 'spire_unbinding', { effects: [add('concord_trust')] }),
          opt('"Show me the method first."', 'spire_unbinding'),
          opt('Go after the apprentice.', 'spire_ilse'),
          opt('"The Reeve has his answer." Go down to the Captain.', 'spire_road'),
        ),
      ],
    }),

    node(BEATS.ilseSecret, 'decision', "Ilse's Secret", {
      lanes: ['silence'],
      row: 5,
      side: true,
      location: 'spire',
      entities: ['ilse', 'ashdell', 'tidewrit_book', 'tidewrit', 'choir', 'neth'],
      summary: 'In the oil store Ilse is copying the sealed ninth canto onto her own arm. What the Wayfarer does about it decides whether the chapel door ever opens.',
      script: [
        narr('You find her in the oil store under the stair, with the sealed hymnal open on a cask and her left sleeve pushed up. She is copying the page onto her forearm in lamp-black, line by line, and her lips are moving.'),
        line('ilse', "Don't call him. Please. He'll have me on the Dominion road by morning and the page burned, and he won't even be angry. He'll be disappointed in my handwriting."),
        line('ilse', "My brother went through the ice off Saltreach two winters back. Joss. Last month I said his name on the quay, only to say it. He answered. He asked if I'd eaten."),
        line('ilse', "The Choir has eight cantos. The ninth is only in this book and this book is only here. I'm not stealing it. I'm taking it home."),
        direct('She does not threaten and she does not run. Play her as someone who has already decided and is only waiting to hear the price.'),
        choice(
          'The lamp-black is drying on her arm.',
          opt('Take her up to the Magister.', 'ilse_exposed', { effects: [add('concord_trust')] }),
          opt('Say nothing. Go back up the stair.', 'ilse_quiet'),
          opt('"Take me where the pages go."', 'ilse_chapel'),
        ),
      ],
    }),

    node('unbinding', 'scene', 'The Unbinding', {
      lanes: ['silence'],
      row: 6,
      location: 'spire',
      entities: ['ashdell', 'ilse', 'concord', 'fenfire'],
      summary: "Ashdell proves his method on a drowned ship's bell, and the Wayfarer learns exactly what unmaking takes away with it.",
      script: [
        narr("The Magister's workroom is the old oil gallery. On the bench, in a ring of chalk, sits a ship's bell the size of a bucket, green with salt."),
        narr('Ilse comes in late with her sleeves buttoned to the wrist, and takes her place at the bench without meeting your eye.', flag('spared_ilse')),
        line('ashdell', 'From the Petrel, lost on the bar in my first winter here. It was rung as she went down. A thing that is rung at a drowning remembers it, a little. Listen.'),
        narr('He flicks the rim with a fingernail. The note is small and clear, and under it, very faintly, there is shouting.'),
        line('ashdell', 'Hold the rim. Both hands, firmly. It is not hot. It will feel as though something were being taken out of your pocket.'),
        narr('He says nine words that you do not keep. The bell does not break or melt. It is simply a bronze bowl, with no note in it at all, and when you try to remember the sound it made a moment ago there is a clean place where the sound was.'),
        line('ashdell', "That is the cost, and I won't dress it. Unmake the great bell and the song goes with it. The marks on the Causeway will be stones. Fenfire will be marsh gas. The dead will answer no one, ever again, because there will be nothing left for them to answer through."),
        line('ashdell', 'The fen will be a fen. I think that a fair price for its not being a sea. Whether I am entitled to think so on behalf of everyone is a question I have decided not to lose sleep over.'),
        choice(
          'The bowl is cold in your hands.',
          opt('"It\'s a fair price."', 'unbinding_night', { effects: [add('concord_trust')] }),
          opt('"And the people who would rather keep the song?"', 'unbinding_night'),
        ),
      ],
    }),

    /* ---- the Fenwardens ---- */
    node(BEATS.marrowsHollow, 'scene', "Marrow's Hollow", {
      lanes: ['warden'],
      row: 5,
      location: 'hollow',
      entities: ['ysolde', 'fenwardens', 'lantern', 'fenfire', 'causeway'],
      summary: 'On an island of alder roots, Ysolde Marrow shows the Wayfarer the lantern her family has kept lit over the Causeway since the Sinking, and says plainly what she is looking for.',
      script: [
        narr('The path to the Hollow is planks, then roots, then a line of stakes you take on trust. The steading sits on an island of alder: low roofs, eel traps drying, a smell of peat.'),
        narr('You put the cut page on her table. She reads it to the foot, finds her own name there, and turns it face down. Then she looks at your right hand. There is still salt in the lines of the thumb.', flag('varr_oath')),
        line('ysolde', 'You wear his salt. Sit anyway.', { condition: flag('varr_oath') }),
        narr('At the water\'s edge a horn lantern hangs from an iron hook. The flame in it is pale and does not flicker. Beyond it, under a hand of black water, a line of old paving runs straight out into the fog.'),
        line('ysolde', "That's the lantern. It isn't much to look at. It has been lit every night since the Sinking. My mother kept it. Hers. Back to the first."),
        line('ysolde', 'Fenfire. The Magister says it is the bell leaking. He may be right. The dead keep clear of it. That is all I need to know about it.'),
        line('ysolde', "The Reeve wants the bell locked up. The Spire wants it gone. The singers want it rung. We want it watched. That is harder than any of theirs. It doesn't end."),
        line('ysolde', 'I am seventy. I have no one to follow me. I am not asking. I am telling you why I look at you the way I do.'),
        choice(
          'The light is going. Somebody has to carry the lantern out to the first mark.',
          opt('"I\'ll carry it."', 'hollow_walk', { effects: [add('fen_trust')] }),
          opt('Watch how she carries it.', 'hollow_walk'),
          opt('Ask about the posts along the bank.', 'hollow_tally'),
        ),
      ],
    }),

    node('tally_posts', 'scene', 'The Tally Posts', {
      lanes: ['warden'],
      row: 5,
      side: true,
      location: 'hollow',
      entities: ['ysolde', 'fenwardens', 'sinking'],
      summary: 'Ninety-odd posts on the bank, one notch for every night the lantern has been lit.',
      script: [
        narr('Along the bank stand rows of grey posts, each as tall as a man, each cut from head to foot with notches no wider than a thumbnail. The oldest have weathered almost smooth.'),
        line('ysolde', 'One cut for each night it was lit. Three hundred to a side. When a post is full we set another.'),
        narr('You stop counting posts at ninety. The newest is a quarter cut. A knife hangs from it on a cord.'),
        line('ysolde', "The Reeve's man asked me once what we had to show for it. I brought him here. He said it was a great many sticks."),
        choice(
          'The knife is worn to the shape of a hand that is not yours.',
          opt("Cut tonight's notch.", 'tally_walk', { effects: [add('fen_trust')] }),
          opt('Leave the knife where it hangs.', 'tally_walk'),
        ),
      ],
    }),

    node('lantern_walk', 'scene', 'The First Mark', {
      lanes: ['warden'],
      row: 6,
      location: 'causeway',
      entities: ['ysolde', 'lantern', 'fenfire', 'wayfarer'],
      summary: 'Ysolde walks the Wayfarer out to the first lantern mark and teaches the one rule of the Causeway. Something in the fog knows her name, and has none for her companion.',
      script: [
        narr('The water over the Causeway is a hand deep and very cold. Under it the old paving is sound. Every forty paces one stone stands a little proud, with a hook cut into it.'),
        line('ysolde', 'Lantern marks. You walk mark to mark. You do not walk to anything else. Not a voice. Not a light. Not a hand.'),
        narr("At the first mark she stops. Outside the lantern's reach there are shapes in the fog, standing at the height people stand."),
        voice('Voice in the fog', "Ysolde. Sol. You've let the fire go out again. Come and see to it.", 'a man, fond, unhurried'),
        line('ysolde', 'My husband. Forty years. He always says the fire.', { direction: 'without turning' }),
        narr('The shapes come no nearer than the light. One of them turns towards you, and waits, and has nothing to call you.'),
        line('ysolde', "There. That is what the Reeve is paying for. Don't be proud of it. It only means nobody here has loved you yet."),
        choice(
          'The lantern is heavy on its pole. The voice calls her again.',
          opt('Hold the light steady until she turns back.', 'walk_night', { effects: [add('fen_trust')] }),
          opt('Ask the shape what it wants.', 'walk_night'),
        ),
      ],
    }),

    /* ---- the Hollow Choir ---- */
    node(BEATS.drownedChapel, 'decision', 'The Drowned Chapel', {
      lanes: ['tide'],
      row: 6,
      location: 'chapel',
      entities: ['neth', 'choir', 'ilse', 'tidewrit_book', 'tidewrit', 'othmaruun'],
      summary: 'The Hollow Choir sings the eight cantos standing in the flooded nave. Mother Neth asks the Wayfarer to stay to the end; whoever hears the whole hymn cannot afterwards be the one to unmake it.',
      script: [
        narr('The chapel is flooded to the window sills. Forty people stand in the nave up to their waists, each with a rushlight, and the water is not as cold as it should be.'),
        narr('Ilse goes in ahead of you without slowing, and the singers make room for her the way a family does at a table.', flag('spared_ilse')),
        line('neth', "A new step. Not fen-born; you put your feet down as if the floor might be elsewhere. You're welcome here. Nobody will ask your name. We know what names are for."),
        narr('She is small and old and blind, and she turns her face a little to one side of you, as to a sound.'),
        line('neth', "I won't tell you anything that isn't so. The drowned are not gone. They are kept, under the eighth tide, where it stopped. When the ninth is rung the sea comes home and they come with it, every one. That is the whole of what we believe, and it is true."),
        embed('tidewrit_canto'),
        direct('The hymn builds a canto at a time over the scene. From the sixth, add voices that are not in the room. Never show where they come from.'),
        narr('By the seventh canto there are more voices than singers. At the east sill someone is kneeling in the water with their forehead against the stone, talking quietly to nobody.'),
        line('neth', "The eighth is long. Those who leave, leave now. If you stay to the end you'll have heard them, and you won't be able to say afterwards that you hadn't. I would like you to stay. I won't say it costs nothing."),
        choice(
          'The eighth canto begins.',
          opt('Stay to the end.', 'chapel_stay'),
          opt('Wade out before it ends.', 'chapel_leave'),
          opt('Go to the one kneeling at the east sill.', 'chapel_voice'),
        ),
      ],
    }),

    node('brothers_voice', 'scene', "A Brother's Voice", {
      lanes: ['tide'],
      row: 6,
      side: true,
      location: 'chapel',
      entities: ['ilse', 'choir', 'wayfarer'],
      summary: "At the east sill Ilse is talking to her drowned brother, and he is answering. He sounds perfectly well.",
      script: [
        narr("It is the Magister's apprentice, the girl with ink on her cuffs. There is writing on her bare forearm, running in the wet. She does not look round."),
        line('ilse', "I had the stew at the Eel. Yes, and Tuesday. Joss, I'm nineteen. I can feed myself."),
        voice('Voice in the water', "You say that. You were thin at midsummer. Who's that with you? They're standing like they owe somebody money.", 'a boy, close, from below the sill'),
        line('ilse', "He can't see you properly. You've no name for him to take hold of. He says you look like a gap.", { direction: 'to you, almost smiling' }),
        voice('Voice in the water', "Tell them it isn't bad. It's only slow. Tell them we can hear the hymn all the way down, and we know when you stop."),
        direct('Keep the brother ordinary. No reverb, no menace. If there is horror in the scene it is that he sounds fine.'),
        choice(
          'Behind you the eighth canto is coming to its last verse.',
          opt('Kneel beside her until it ends.', 'voice_stay'),
          opt('Leave them to it. Wade out.', 'voice_leave'),
        ),
      ],
    }),

    /* ---- all four in one place ---- */
    node(BEATS.nightOfLanterns, 'event', 'The Night of Lanterns', {
      lanes: ALL,
      row: 7,
      location: 'saltreach',
      entities: ['lanterns', 'halvard', 'sigrun', 'ashdell', 'ysolde', 'neth', 'ilse', 'tovin', 'bell'],
      summary: 'Midwinter vigil on the Saltreach quay. Every house sets a light on the water for its drowned, all four powers stand unarmed within earshot of one another, and the Wayfarer chooses whom to stand beside.',
      script: [
        direct("The one scene with every faction in frame and no weapon in reach. Music: the eight bars from the Eel, now carried by the whole town, none of whom would call it a hymn."),
        narr('At dusk all Saltreach comes down to the quay. Each house carries a light for each of its drowned: a rush dipped in tallow, set in a boat of folded reed. Some families carry a tray of them.'),
        line('tovin', "Hot ale, a penny. I've brought the hooks down and hung them on the harbour rail, so mind you use them. Reeve's hung his. Magister's hung his stick. Nobody's too grand for a hook tonight."),
        narr('The Reeve sets a single boat on the water himself, kneeling stiffly, and lets no one help him up. The Magister stands at the sea wall with his hands behind him and no light at all. Elder Marrow has brought the lantern down from the Hollow. Mother Neth is led to the slip, and the people nearest her go quiet.'),
        line('halvard', 'For my wife. Nineteen years. She would tell me to get off my knees and see to the dyke.', { direction: 'to no one' }),
        line('sigrun', "Stay where he can see you tonight. He's counted who came down with whom. He always does.", { condition: flag('varr_oath') }),
        line('ashdell', "You have been in that chapel. Don't trouble to deny it, there is a tide-line on your coat. I shan't ask what you heard. I shall ask whether you still intend to be useful.", { condition: flag('heard_the_choir') }),
        line('neth', 'There you are. You walk differently since the eighth. Lighter on the left.', { condition: flag('heard_the_choir') }),
        line('ysolde', "Lantern-bearer. The pole's by the slip, if your hands are empty.", { condition: atLeast('fen_trust', 2) }),
        narr('Ilse sets one reed boat on the water at the far end of the slip, alone. She has washed her arm. She sees you, nods once, and looks away before the Magister can follow her eyes.', flag('spared_ilse')),
        narr('The innkeeper puts a spare boat into your hand without remark. You set it on the water with no name to say over it, and it goes out with the rest.'),
        narr('The lights leave on the ebb in a long slow crowd. For a little while the harbour is brighter than the town. Then, far out over the fen, the bell sounds once, and every flame on the water leans the same way.'),
        choice(
          'Tomorrow night is the lowest tide of the year. Where do you stand?',
          opt('At the sea wall, with the Magister.', 'night_spire', { effects: [add('concord_trust')] }),
          opt('Where the Reeve can see you.', 'night_reeve'),
          opt('On the slip, in the water, with the Choir.', 'night_choir'),
          opt('With the Elder. Take the lantern pole.', 'night_hollow', { effects: [add('fen_trust')] }),
        ),
      ],
    }),

    /* ---- the eve of the crossing ---- */
    node('blue_lamp', 'scene', 'The Blue Lamp', {
      lanes: ['silence'],
      row: 8,
      location: 'spire',
      entities: ['ashdell', 'ilse', 'concord', 'clapper'],
      summary: "Ashdell lends the Wayfarer a flame from the Spire's own lamp for the crossing, and is more frightened than he will say.",
      script: [
        narr('The Magister has had the great lamp opened. He takes a flame from it on a taper and sets it in a storm-glass no bigger than a fist, where it goes on burning blue with nothing to burn.'),
        line('ashdell', 'It will show you the paving. It will keep nothing off you; I do not deal in that. If the fen offers you their lantern as well, take it. I am not too proud to be supplemented.'),
        line('ashdell', "My apprentice has not slept in her bed, and somebody has resealed the hymnal with the wrong wax. The porter tells me she 'weren't at supper neither'. Wasn't. Either. I corrected him twice before I heard what he was telling me.", { condition: flag('spared_ilse') }),
        line('ashdell', 'I shall be at the rim of the Throat before you, with the chalk laid. You need only put the clapper in my hand. I have rehearsed it so often that I dream the ending.', { condition: atLeast('concord_trust', 2) }),
        line('ashdell', 'I shall be at the rim. Whether you bring it to me is, I gather, still under consideration. Consider quickly.', { condition: below('concord_trust', 2) }),
        line('ashdell', "One thing more. When it is done I shan't remember the note either. Twenty-six years' study of a sound I will not be able to call to mind. I have made my peace with that. Mostly on weekdays."),
        narr('He hands you the glass. His hand is perfectly steady, which you suspect has taken him all afternoon.'),
      ],
    }),

    node('reeve_vigil', 'scene', 'The Empty Vault', {
      lanes: ['reeve'],
      row: 8,
      location: 'varrhold',
      entities: ['halvard', 'sigrun', 'dessa', 'housevarr'],
      summary: 'The Reeve shows the Wayfarer the vault cut for the bell two generations ago, and explains, reasonably, what order will require once it is full.',
      script: [
        narr('The Reeve takes you down himself, with one candle. The vault is a square room cut into the hill, dry, swept and entirely empty. The door is oak and iron, a hand thick. The hinges have been oiled this week.'),
        line('halvard', "My grandfather cut it. My father kept it swept. I have oiled a door onto nothing for thirty years. You'll forgive an old man for wanting to see it used."),
        line('halvard', "You have my salt, so I'll be as plain with you as with my own. Once it is in, some people will have to be kept quiet for a season. The singers. One or two at the Spire. Some of the fen. It will be done decently. Dessa has it in hand.", { condition: flag('varr_oath') }),
        line('halvard', "You wouldn't swear, and I've not held it against you. But my guard walks the Causeway behind you tomorrow whether you carry my salt or not. If nobody has a better claim on you by the time you reach the Throat, the bell comes here. That is not a threat. It is only how the thing will fall out.", { condition: no('varr_oath') }),
        line('halvard', 'The Concord would end it; then what do I hold the next fleet off with? The fen would watch it; they were watching the night it rang. I am the one person in this march who is answerable, and the bell should be with whoever is answerable.'),
        line('sigrun', "Lowest water's an hour after dark tomorrow, Father. I'll have six on the dyke, and I'll walk behind the stranger myself.", { direction: 'from the door' }),
        narr('He nods, and shields the candle with his hand all the way up the stair, though there is no draught.'),
      ],
    }),

    node('ninth_canto', 'scene', 'The Ninth Canto', {
      lanes: ['tide'],
      row: 8,
      location: 'chapel',
      entities: ['neth', 'ilse', 'choir', 'ninth', 'aldric', 'clapper'],
      summary: 'Mother Neth tells the Wayfarer what the ninth canto is: not a verse to be sung but a stroke to be rung. Asked what it costs, she does not lie.',
      script: [
        narr('When the lights are out the Choir walks back through the shallows to the chapel, and you walk with them. Nobody sings. Mother Neth sits on the altar step with the water round her ankles and has you sit by her.'),
        line('neth', "The ninth canto is not for voices. I have known that longer than the Spire has had it under wax. It is the stroke itself: once, with the bell's own tongue. We sing eight so that someone will be standing there to ring the ninth."),
        line('neth', "The king holds the tongue. He has held it so long he has forgotten it can be given. Ask him. He'll hear you. You are the only one who can come near him without a name for the others to pull on."),
        line('ilse', "I'll hold the vestry door on the fen side. If the Captain's people come round by the dyke you'll hear me before you see them.", { condition: flag('spared_ilse') }),
        direct('Neth does not volunteer the cost. Hold the next two lines until the player has looked at the door, the water or her face for a few seconds: she answers the question she can tell is being asked.'),
        line('neth', "You want to know what it drowns. Saltreach. The Hollow. Varrhold to the second step of the hall. Everything that was the sea's before the first tide was rung. I said I wouldn't lie to you."),
        line('neth', 'And everyone in it will be with their own again by morning. I believe that the way I believe in the floor. I notice you checked the floor when you came in.'),
        narr('She finds your hand without searching for it, and puts into it a rushlight that is already lit.'),
      ],
    }),

    node('last_trimming', 'scene', 'The Last Trimming', {
      lanes: ['warden'],
      row: 8,
      location: 'hollow',
      entities: ['ysolde', 'sigrun', 'lantern', 'fenwardens'],
      summary: 'The evening of the lowest tide. Ysolde trims the lantern for the crossing and says what keeping it would mean.',
      script: [
        narr('Ysolde trims the lantern on her knee with a pair of shears older than she is. She does it without looking, and talks without looking at you either.'),
        line('ysolde', "A keeper doesn't leave. Not for a market. Not for a burial. The light is lit at dusk by one pair of hands, and if those hands are in Saltreach it isn't lit."),
        line('ysolde', "I have been to the sea once. I was nine. I didn't think much of it."),
        line('ysolde', "You carry it tonight. I'll walk behind. If you carry it back, we will talk about tomorrow night. And the one after.", { condition: atLeast('fen_trust', 2) }),
        line('ysolde', "I'll carry it tonight. You walk in the light and keep your hands free. I don't know you well enough yet to hand you three hundred years.", { condition: below('fen_trust', 2) }),
        line('ysolde', "The Captain will be on the dyke. She is her mother's girl. If you get the chance to tell her what the vault is for, take it.", { condition: flag('varr_oath') }),
        narr('She closes the horn pane and the flame steadies. Out over the fen the water has begun to draw back from stones nobody has seen since last midwinter.'),
      ],
    }),
  ];
}

/* ------------------------------------------------------------------ */
/* Act III: the crossing                                              */
/* ------------------------------------------------------------------ */

function actThree(): StoryNode[] {
  return [
    node(BEATS.causeway, 'scene', 'The Sunken Causeway', {
      lanes: ALL,
      row: 9,
      location: 'causeway',
      entities: ['sigrun', 'lantern', 'choir', 'sinking', 'wayfarer'],
      summary: 'The lowest tide of the year. The Wayfarer walks the royal road of old Harrowmere mark by mark, past the drowned, who call every name they know and have none for this one.',
      script: [
        direct('Night, the ebb at its lowest. For once the paving is dry. Sound: no wind, no water, footsteps on stone. What lights the road depends on state; see the conditional lines.'),
        narr('The sea has gone out past anything you would have called a shore. The Causeway lies bare, a road of pale stone twelve paces wide, running straight into the dark between walls of standing fog.'),
        narr("The Warden's lantern rides on its pole above your shoulder, pale and unflickering. Where its light falls the fog draws back like a tide of its own.", atLeast('fen_trust', 2)),
        narr("Without the Wardens' lantern your light shows you the paving and nothing else. Whatever stands in the fog stands as close as it likes.", below('fen_trust', 2)),
        narr('Forty paces behind you the Choir comes on in a line with rushlights, singing the eight cantos under their breath. They do not need the marks.', flag('heard_the_choir')),
        line('sigrun', "Six behind me on the dyke, and I've the chart. Mark to mark, it says. It doesn't say what the marks are for. I've stopped wanting to know.", { condition: flag('varr_oath') }),
        narr('In the fog on either side people are standing. They stand in rows, as at a roadside when someone of importance goes by. Now and then one of them says a name, hopefully, in the voice you would use to wake somebody.'),
        voice('Voices in the fog', 'Marrow. Varr. Tarn. Reed. Hale.'),
        narr('None of the names is yours. You walk down the middle of three hundred years of the drowned, the one thing on the road they cannot ask for.'),
        narr('Ahead the paving climbs a little. Roofs come up out of the fog: a street, a square, a gate with its doors rusted open.'),
        choice(
          'The old city is ahead. The tide will not stay out long.',
          opt('Keep to the marks.', 'causeway_king'),
          opt('Stop. Tell the Captain what the vault is for.', 'causeway_turn'),
        ),
      ],
    }),

    node('sigrun_turn', 'decision', "The Captain's Choice", {
      lanes: ['warden'],
      row: 9,
      side: true,
      location: 'causeway',
      entities: ['sigrun', 'halvard', 'dessa', 'housevarr', 'fenwardens'],
      summary: 'On the Causeway the Wayfarer tells Sigrun what follows the closing of the vault. She offers to hold the dyke against her own house, if the oath is unsaid.',
      script: [
        narr('You tell her what the vault is for besides the bell: the quiet that comes after it, and who is to be fetched from their beds to keep it. She hears it standing still, which you have not seen her do before.'),
        line('sigrun', "Dessa's long ledger. I've watched her carry it up to him. I told myself it was lamp oil."),
        line('sigrun', "He'll have said 'decently'. He'd mean it. He would hold the Elder's arm on the stair himself."),
        narr("Far back on the dyke six lanterns wait in a row. In the fog a woman's voice says 'Sigrun', once, without urgency, and the Captain's hand goes to the worn place on the axe haft."),
        line('sigrun', "My mother. Every winter I've stood a watch near water. I have never answered. — You swore to him. I only got born to him. Unsay yours, and I'll turn the six round and hold the dyke against my own house until you're back. If you won't, we walk on, and I never heard any of this."),
        direct('Breaking the oath is the last lock-out. If it is broken, the hold guard never reaches the Throat.'),
        choice(
          'She has not drawn the axe. She is holding it the way you hold a hand.',
          opt('Scrub the salt from your thumb. Break the oath.', 'turn_break'),
          opt('"An oath is an oath." Walk on.', 'turn_keep'),
        ),
      ],
    }),

    node(BEATS.kingAldric, 'scene', 'The Drowned King', {
      lanes: ALL,
      row: 10,
      location: 'harrowmere',
      entities: ['aldric', 'clapper', 'bell', 'sinking', 'lantern'],
      summary: "In the roofless hall of the drowned city the last king of Harrowmere sits where he has sat for three hundred years, with the bell's tongue across his knees. He will not choose for anyone again.",
      script: [
        direct('No combat. The King never rises. Light him from below, from the water still standing in the hall.'),
        narr('The hall has no roof. The king is on the dais, in a chair that rotted long ago and has been replaced by coral in the same shape. He is not bones. He is a drowned man, grey and whole and very patient, with a bar of bronze as long as his forearm across his knees.'),
        line('aldric', "You walked the whole road and nothing called you. I watched. Do you know how long it is since anything arrived here that I didn't already have a name for?"),
        line('aldric', "I am dead. I say so because the others out there are not sure, and it makes them poor company. I rang a bell to drown a fleet and I drowned the fleet. The rest was arithmetic I had not done."),
        line('aldric', 'I took the tongue out myself. It was the one sensible act of my reign and I performed it under water. Since then I have sat here holding it, because I could think of no one I would trust with it, and I include myself.'),
        line('aldric', "There is salt on your hand. A reeve's. I had reeves. They were good at lists.", { condition: flag('varr_oath') }),
        line('aldric', 'And you have heard my choir. They were a chapel of twelve in my day, and flat. They have improved. Grief is good for the voice.', { condition: flag('heard_the_choir') }),
        line('aldric', 'That lantern. Someone has lit it every night. I can see it from here, at the end of the road. Some nights it is the only way I know that it is night.', { condition: atLeast('fen_trust', 2) }),
        line('aldric', "Everyone who sent you wants this. I cannot tell you which of them is right; I was wrong at the only moment it counted. So I shall do what I should have done then, and let someone else decide. Take it, or leave it where it is. I can hold it another three hundred years. It is what I'm for."),
        choice(
          'The King holds out the Clapper across both palms.',
          opt('Take the Clapper.', 'king_throat', { effects: [set('has_clapper')] }),
          opt('Leave it in his hands.', 'king_throat', { effects: [add('fen_trust')] }),
        ),
      ],
    }),

    node(BEATS.theThroat, 'decision', "Oth-Maruun's Throat", {
      lanes: ALL,
      row: 11,
      location: 'throat',
      entities: ['bell', 'clapper', 'ashdell', 'sigrun', 'neth', 'ysolde', 'lantern', 'ninth', 'othmaruun'],
      summary: 'At the sinkhole where the bell lies, all four powers are waiting. What the Wayfarer has done on the way decides which of them can be answered.',
      script: [
        direct('The final decision. Every option is gated on state. Show the closed ones greyed, with the reason, so the player can see what the other roads would have asked.'),
        narr('Beyond the hall the city simply stops. There is a hole a bowshot across, and the water in it is black and level and does not move, though the tide is out on every side of it. A hand under the surface, wider than a threshing floor, is the green curve of the bell.'),
        narr('The Clapper grows heavier with every step you take towards the edge, as though it knew the way.', flag('has_clapper')),
        narr('Your hands are empty. In the hall behind you the King has not moved. Whatever is decided here will be decided without the tongue of the bell.', no('has_clapper')),
        line('ashdell', 'The ring is drawn and checked. Put the tongue in my hand, and by morning this is a hole with a bronze bowl in it. Nobody need ever be this frightened again.', { condition: flag('has_clapper') }),
        line('ashdell', "You left it with him. With him. 'With whom did you leave it', I suppose I should say. It doesn't matter. Nothing I have drawn here matters without it.", { condition: no('has_clapper') }),
        line('sigrun', "Six with ropes and a sledge, and the tide's given us an hour. Say the word and it goes up the hill. He has had the door open since dusk.", { condition: flag('varr_oath') }),
        narr('Red cloaks file in through the rusted gate behind you: the Captain and six of the hold guard, with ropes and a sledge. Nobody stopped them. Nobody was standing with you to do it.', all(no('varr_oath'), below('fen_trust', 2))),
        narr('No red cloaks have come through the gate. Somewhere back along the Causeway the hold guard has been stopped at the lantern marks, and the road behind you is held.', all(no('varr_oath'), atLeast('fen_trust', 2))),
        line('neth', "They are all here. All round the edge, where you can't look straight at them. You have only to strike once. I'll say it again, because it is true: they come home.", { condition: flag('heard_the_choir') }),
        line('ysolde', "Here is the pole. There is the hook. It would hang over the water. Somebody would have to walk out to it every dusk. I've said what I have to say.", { condition: CAN_WARDEN }),
        narr('The bell sounds by itself, very softly: the end of the eighth stroke, almost gone. After this there will be silence, and then whatever you do.'),
        choice(
          'The Throat.',
          opt('Give the Clapper to the Magister. Unmake the bell.', 'throat_silence'),
          opt('Stand aside for the hold guard.', 'throat_reeve'),
          opt('Strike the ninth tide.', 'throat_tide'),
          opt('Take the lantern from the Elder.', 'throat_warden'),
        ),
      ],
    }),

    /* ---- endings ---- */
    node(BEATS.endSilence, 'ending', 'The Bell Silenced', {
      lanes: ['silence'],
      row: 12,
      ending: 'silence',
      location: 'throat',
      entities: ['ashdell', 'ilse', 'ysolde', 'bran', 'bell', 'concord'],
      summary: 'The bell is unmade. The dead go quiet, the fen becomes only a fen, and nobody can quite remember the tune.',
      script: [
        narr('The Magister says nine words. You have heard them before and still cannot keep them. The Clapper goes cold in his hands, then dull, and then it is a bar of bronze.'),
        narr('In the Throat the water moves for the first time in three hundred years: one ripple, edge to edge. Under it lies a great green bowl, and no bell.'),
        line('ashdell', "There. It is — I had a word for it. I had a great many words for it.", { direction: 'after a long silence' }),
        narr("The fog along the Causeway is only fog, and nobody stands in it. On the walk back Elder Marrow's lantern burns yellow, like any lamp. She looks at it for some time, and then blows it out, because it is nearly morning."),
        line('ilse', "I said his name at the quay this morning. Three times. It's only a name now.", { direction: 'weeks later, on the Saltreach quay', condition: flag('spared_ilse') }),
        narr("In spring the Dominion's surveyors come and find that the fen is a fen. They mark the old city on their chart as a hazard to shipping. You leave by the Blackwater ferry. The ferryman starts to hum something as he pulls, and loses the tune, and talks about the weather instead."),
        direct('End card: The Bell Silenced. No music under the card. The absence is the score.'),
      ],
    }),

    node(BEATS.endReeve, 'ending', "The Reeve's Peace", {
      lanes: ['reeve'],
      row: 12,
      ending: 'reeve',
      location: 'varrhold',
      entities: ['halvard', 'sigrun', 'dessa', 'ysolde', 'bell', 'clapper', 'housevarr'],
      summary: 'The bell goes up the hill on ropes and the vault door closes on it. Harrowmere is safe, and orderly, and quiet.',
      script: [
        narr('It takes the six of them, the sledge and most of the hour. The bell comes out of the Throat streaming, green and enormous and mute, and goes up the Causeway on ropes ahead of the returning sea.'),
        narr('The Captain holds out her hand for the Clapper without a word. You give it to her. She wraps it in her cloak and carries it apart from the bell, in the crook of her arm, the way you carry something asleep.', flag('has_clapper')),
        narr('The tongue stays in the drowned hall with the King. The Reeve, when he is told, says that a bell which cannot be rung cannot be rung by anyone else either, and is content.', no('has_clapper')),
        line('halvard', "Thank you. I mean that more than you'll credit. Dessa will see that you are paid. I would be glad if you stayed in Harrowmere. I'd understand if you did not care to."),
        narr("The vault door closes at dawn. By noon the Quartermaster's ledger is open on the hall table, and the hold guard are going down the hill in pairs."),
        line('sigrun', "The Elder walked down on her own feet. She wouldn't take his arm. — It's quiet, isn't it. He always said it would be.", { direction: 'at the gate, not looking at you' }),
        narr('That winter no dyke breaks and nobody is lost on the fen. The lamps of Saltreach are lit at the hour the Reeve appoints and put out at the hour he appoints. From the ferry, looking back, it is the most orderly town you have ever left.'),
        direct("End card: The Reeve's Peace. Hold on the lamps going out together."),
      ],
    }),

    node(BEATS.endTide, 'ending', 'The Tide Returns', {
      lanes: ['tide'],
      row: 12,
      ending: 'tide',
      location: 'throat',
      entities: ['neth', 'ilse', 'halvard', 'choir', 'bell', 'ninth', 'othmaruun'],
      summary: 'The ninth tide is rung. The sea comes home over Harrowmere and brings the drowned with it, exactly as promised.',
      script: [
        narr('You kneel at the edge, reach down through water that is not cold, and strike the bell once with its own tongue.'),
        direct('The ninth toll is the only time the bell is heard at full voice. Cut every other sound for its length. Then bring in water, from all sides, slowly.'),
        narr('The note goes out across Harrowmere like a held breath let go. Far off in the dark, the sea turns round.'),
        line('neth', 'There. Oh, there they are. I said it was true.', { direction: 'face lifted, as to rain' }),
        narr('They come in with the tide: the drowned of three hundred years, walking up the Causeway beside the water as it rises, saying names. Every name is answered. On the Saltreach quay people wade out to meet them.'),
        narr('Ilse is waist-deep at the vestry door with her arms round a boy of about fifteen, who is telling her she is too thin.', flag('spared_ilse')),
        narr("By morning there is no quay. There is no Saltreach, no Hollow, no road. Varrhold stands on its hill with the sea at the second step of the hall, and at the top of the steps an old man is listening to a woman's voice tell him to see to the dyke."),
        narr('Nothing in the water has a name for you. You walk south along the new shore until the singing is behind you, and for some time after that.'),
        direct('End card: The Tide Returns. The eight bars, at last resolved by a ninth.'),
      ],
    }),

    node(BEATS.endWarden, 'ending', 'Warden of the Fen', {
      lanes: ['warden'],
      row: 12,
      ending: 'warden',
      location: 'causeway',
      entities: ['wayfarer', 'ysolde', 'aldric', 'lantern', 'bell', 'clapper', 'fenwardens'],
      summary: 'The Wayfarer hangs the lantern over the Throat and stays to keep it. The bell is neither used nor ended, only watched, and at last something in the fen has a name for its keeper.',
      script: [
        narr('You take the pole. It is lighter than it was on the first night, or you are more used to it. You hang the lantern on the old iron hook at the lip of the Throat, and its pale light lies on the black water, and under it the bell is a green shape and nothing more.'),
        narr('The Clapper you carry back to the drowned hall and lay across the knees of the King. He closes his hands on it the way a man does on a tool he knows.', flag('has_clapper')),
        line('aldric', 'So. You decided as I did. That is either a comfort or a warning. I have never known which.', { condition: flag('has_clapper') }),
        line('ysolde', 'Dusk. Every dusk. Wet your thumb before you trim it. Cut the notch after, not before. Before is boasting.'),
        narr('The sea comes back over the Causeway behind you, a hand deep, as always. The Magister goes home to write a letter of protest. The Reeve oils the door of an empty vault. The Choir sings eight cantos and stops.'),
        narr("Ysolde lives four more winters. After the first she does not walk out to the mark with you. After the last you bury her on the alder island, cut the night's notch, and go out with the lantern, because it is dusk."),
        voice('Voice in the fog', 'Lantern-bearer.', 'an old woman, short with you, fond'),
        narr('It is the first time anything out there has had a name for you. You keep to the marks.'),
        direct('End card: Warden of the Fen. One light, seen from a long way off.'),
      ],
    }),
  ];
}

/* ------------------------------------------------------------------ */
/* Edges                                                              */
/* ------------------------------------------------------------------ */

function edges(): StoryEdge[] {
  return [
    /* Act I */
    edge('arrival_tale', BEATS.arrival, BEATS.ferrymanTale, { label: 'asks about the bell' }),
    edge('arrival_eel', BEATS.arrival, BEATS.gildedEel),
    edge('tale_eel', BEATS.ferrymanTale, BEATS.gildedEel),
    edge('eel_summons', BEATS.gildedEel, BEATS.summons),
    edge('summons_oath', BEATS.summons, BEATS.oath),
    edge('oath_swear', BEATS.oath, 'varr_stores', { label: 'swears to House Varr', effects: [set('varr_oath')], lockOut: ['tide'] }),
    edge('oath_spire', BEATS.oath, BEATS.calderSpire, { label: 'hears the Magister' }),
    edge('oath_alone', BEATS.oath, 'low_water', { label: 'swears to no one' }),

    /* House Varr */
    edge('stores_ledger', 'varr_stores', 'dessa_ledger', { label: 'reads the ledger' }),
    edge('stores_spire', 'varr_stores', BEATS.calderSpire, { label: 'to the Spire' }),
    edge('stores_road', 'varr_stores', 'sigrun_road'),
    edge('ledger_spire', 'dessa_ledger', BEATS.calderSpire),
    edge('ledger_hollow', 'dessa_ledger', BEATS.marrowsHollow, { label: 'warns the Wardens' }),
    edge('road_night', 'sigrun_road', BEATS.nightOfLanterns),

    /* the quay */
    edge('low_chapel', 'low_water', BEATS.drownedChapel, { label: 'into the water' }),
    edge('low_hollow', 'low_water', BEATS.marrowsHollow, { label: 'follows the lantern' }),

    /* the Ember Concord */
    edge('spire_unbinding', BEATS.calderSpire, 'unbinding'),
    edge('spire_ilse', BEATS.calderSpire, BEATS.ilseSecret),
    edge('spire_road', BEATS.calderSpire, 'sigrun_road', { label: 'sworn', condition: flag('varr_oath') }),
    edge('ilse_exposed', BEATS.ilseSecret, 'unbinding', { label: 'hands her over', lockOut: ['tide'] }),
    edge('ilse_quiet', BEATS.ilseSecret, 'unbinding', { effects: [set('spared_ilse')] }),
    edge('ilse_chapel', BEATS.ilseSecret, BEATS.drownedChapel, { condition: no('varr_oath'), effects: [set('spared_ilse')] }),
    edge('unbinding_night', 'unbinding', BEATS.nightOfLanterns),

    /* the Fenwardens */
    edge('hollow_walk', BEATS.marrowsHollow, 'lantern_walk'),
    edge('hollow_tally', BEATS.marrowsHollow, 'tally_posts'),
    edge('tally_walk', 'tally_posts', 'lantern_walk'),
    edge('walk_night', 'lantern_walk', BEATS.nightOfLanterns),

    /* the Hollow Choir */
    edge('chapel_stay', BEATS.drownedChapel, BEATS.nightOfLanterns, { label: 'hears the whole hymn', effects: [set('heard_the_choir')], lockOut: ['silence'] }),
    edge('chapel_leave', BEATS.drownedChapel, BEATS.nightOfLanterns),
    edge('chapel_voice', BEATS.drownedChapel, 'brothers_voice'),
    edge('voice_stay', 'brothers_voice', BEATS.nightOfLanterns, { label: 'stays to the end', effects: [set('heard_the_choir')], lockOut: ['silence'] }),
    edge('voice_leave', 'brothers_voice', BEATS.nightOfLanterns),

    /* the Night of Lanterns and the eve of the crossing */
    edge('night_spire', BEATS.nightOfLanterns, 'blue_lamp', { label: 'with the Magister' }),
    edge('night_reeve', BEATS.nightOfLanterns, 'reeve_vigil', { label: 'with the Reeve' }),
    edge('night_choir', BEATS.nightOfLanterns, 'ninth_canto', { label: 'with the Choir', condition: flag('heard_the_choir') }),
    edge('night_hollow', BEATS.nightOfLanterns, 'last_trimming', { label: 'with the Elder' }),
    edge('lamp_causeway', 'blue_lamp', BEATS.causeway),
    edge('vigil_causeway', 'reeve_vigil', BEATS.causeway),
    edge('canto_causeway', 'ninth_canto', BEATS.causeway),
    edge('trimming_causeway', 'last_trimming', BEATS.causeway),

    /* Act III */
    edge('causeway_king', BEATS.causeway, BEATS.kingAldric),
    edge('causeway_turn', BEATS.causeway, 'sigrun_turn', { label: 'sworn, and trusted by the fen', condition: all(flag('varr_oath'), atLeast('fen_trust', 2)) }),
    edge('turn_break', 'sigrun_turn', BEATS.kingAldric, { label: 'breaks the oath', effects: [set('varr_oath', false)], lockOut: ['reeve'] }),
    edge('turn_keep', 'sigrun_turn', BEATS.kingAldric),
    edge('king_throat', BEATS.kingAldric, BEATS.theThroat),
    edge('throat_silence', BEATS.theThroat, BEATS.endSilence, { label: 'unmakes the bell', condition: CAN_SILENCE }),
    edge('throat_reeve', BEATS.theThroat, BEATS.endReeve, { label: 'lets the guard take it', condition: CAN_REEVE }),
    edge('throat_tide', BEATS.theThroat, BEATS.endTide, { label: 'rings the ninth tide', condition: CAN_TIDE }),
    edge('throat_warden', BEATS.theThroat, BEATS.endWarden, { label: 'takes the lantern', condition: CAN_WARDEN }),
  ];
}

export function buildStory(): StoryGraph {
  return {
    endings: ENDINGS,
    variables: VARIABLES,
    nodes: [...actOne(), ...actTwo(), ...actThree()],
    edges: edges(),
  };
}
