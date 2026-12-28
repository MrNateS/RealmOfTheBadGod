// How AI players talk: no outside service, just personalities, a memory of the last
// conversation, and answers built from the game's own data.
import { ENEMIES, DUNGEONS, BIOMES, E } from '../shared/enemies.js';
import { CLASSES } from '../shared/stats.js';

export const pick = (l) => l[Math.floor(Math.random() * l.length)];

// Each voice changes the wording of the same thought.
export const VOICES = {
  cheery: { hi: ['Hey {n}! Good to see you.', 'Hi {n}! Heading out or hanging out?', '{n}! Welcome!'], ok: ['Yes! On it!', 'Love it, let\'s go!'], no: ['Aw, not right now.', 'Maybe in a bit!'], end: ['!', '! :)', '.'] },
  gruff: { hi: ['{n}.', 'Mm. Hello, {n}.', 'You again, {n}. Good.'], ok: ['Fine.', 'Right. Lead on.'], no: ['No.', 'Busy.'], end: ['.'] },
  casual: { hi: ['yo {n}', 'hey {n} whats up', 'sup {n}'], ok: ['ya ok', 'bet, omw'], no: ['nah im good', 'cant rn'], end: ['', ' lol', ''], low: true },
  formal: { hi: ['Good day to you, {n}.', 'Well met, {n}.', 'Ah, {n}. A pleasure.'], ok: ['It would be my honor.', 'Certainly. After you.'], no: ['I must decline, with regret.', 'Another time, perhaps.'], end: ['.'] },
  nervous: { hi: ['oh! hi {n}', 'h-hi {n}. is it safe out there?', 'hello {n}, you startled me'], ok: ['ok... but stay close?', 'um. sure. ok.'], no: ['i would really rather not', 'maybe when i am braver'], end: ['...', '?', '.'], low: true },
  dramatic: { hi: ['{n}! The tale resumes!', 'Fortune sends me {n}!'], ok: ['To glory, then!', 'Lead, and I shall follow!'], no: ['The stars say no.', 'My destiny lies elsewhere. By the vault, mostly.'], end: ['!', '.'] },
  dry: { hi: ['Oh good, {n}. More witnesses.', 'Hello {n}. Still alive, I see.'], ok: ['Sure. What could go wrong.', 'Fine, but I am blaming you.'], no: ['I have plans. They involve not doing that.', 'Tempting. No.'], end: ['.'] },
};

const who = (key) => ENEMIES.filter((e) => e.portal?.[0] === key).map((e) => e.name);
const listed = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} or ${l.at(-1)}` : l[0]);
const near = (key) => `in ${BIOMES.find((b) => b.key === ENEMIES.find((e) => e.portal?.[0] === key && e.biome)?.biome)?.name ?? 'the far north'}`;
const DOORS = Object.keys(DUNGEONS).filter((k) => who(k).length);
const suits = (level) => BIOMES.filter((b) => !b.hard && b.lvl <= level && b.lvl > (level >= 20 ? 17 : level - 6));

// What people ask, most specific first. A reply is a string, a list to choose from, or a function.
const TOPICS = [
  ['insult', /\b(stupid|idiot|dumb|noob|trash|you suck|shut up|hate you)\b/, ['I have been called worse by a crab.', 'Noted. Hurtful, but noted.', 'Save it for the Rad Deity.', 'And yet here we both are.']],
  ['bot', /\b(are (you|u) (an? )?(ai|bot|robot|real|human|npc|person)|(you|u|ur) (an? )?(ai|bot|npc)|chat ?gpt)\b/, ['I am an AI player. The tag by my name is honest, even when my aim is not.', 'AI, yes. I still die like everyone else.', 'I am one of the AI players. Same rules, same loot, same graves.']],
  ['follow', /\b(follow me|come with|come here|join me|with me|party|team ?up|group up|help me|need help|carry)\b/, 'FOLLOW'],
  ['stop', /\b(stop following|go away|leave me|stay here|wait here|stop)\b/, 'STOP'],
  ['loot', /\b(spare|give me|can i have|any (loot|items|gear|potions?)|free stuff)\b/, ['If I find something I cannot use, I drop it for whoever is close. Stick around in the realm.', 'Nothing spare on me. Beacon guardians nearly always drop gear though.', 'You can drop items by dragging them off the bar. That is how we share.']],
  ['trade', /\b(trading|trade)\b/, ['Press T to see who is nearby, then ask them to trade. Both of you have to agree to the same offer.', 'I do not trade, I drop things and look mysterious. People can, though. Press T.']],
  ['guild', /\bguilds?\b/, ['Press G. Founding a guild costs 100 fame, joining one costs nothing.', 'A guild gets its own chat, and your name gets a second name under it.']],
  ['pet', /\b(pets?|eggs?)\b/, ['Eggs come from bosses, or the shop for fame. Click one here at the Hearth and it hatches.', 'Press B to feed your pet spare gear. It is not picky. It is a little picky.']],
  ['season', /\b(seasons?|quests?)\b/, ['Press J for the season quests. They change every month, and so do the excuses for not finishing them.']],
  ['dash', /\b(dash|dodge|dodging|space ?bar)\b/, ['Space dashes, and you hold two charges. Save the second one for the way out.', 'Dash sideways, not backwards. Shots catch you going backwards.', 'Nothing can touch you mid-dash. Go through the ring, not around it.', 'Two dashes in a row clears most boss rings. Then you have about a second and a half of regret.']],
  ['save', /\b(save|saved|saving|lose my|progress|keep my)\b/, ['Your character saves by itself. Dying is the only thing that deletes it.', 'It saves as you go. The vault even survives death.']],
  ['vault', /\b(vault|chest|storage|bank)\b/, ['The vault is the chest just left of where you arrive in the Hearth. It survives death. You may not.', 'Put your good spare gear in the vault, west side of the Hearth.']],
  ['portal', /\b(portal|dungeon|cellar|foundry|orchard|grotto|glimmer\w*|ossuary|silk|hedge|maze|coil|hive|stair|court|ledger|choir|tomb|icevault)\b/, (t) => {
    const k = DOORS.find((d) => t.includes(d)) ?? (t.includes('maze') ? 'hedge' : pick(DOORS));
    return `${DUNGEONS[k].name} opens when you kill ${who(k).length > 2 ? 'things like ' : ''}${listed(who(k).slice(0, 2))} ${near(k)}. The boss is ${E[[DUNGEONS[k].boss].flat()[0]].name}.`;
  }],
  ['beacon', /\b(beacon|teleport|travel|fast travel)\b/, ['Kill the guardian at a beacon and it lights up. Then press M and click it to travel there.', 'Lit beacons are free travel for everyone in the realm. Press M.']],
  ['raddeity', /\b(rad d(ei|ie)ty|deity|final boss|castle|last boss|realm clos\w*|closing)\b/, ['Fill the bar at the top left and the realm closes. Two minutes later we all get dragged to his castle. Two wardens first, then him.', 'He cannot be hurt until both wardens fall. People forget. Then there are fewer people.']],
  ['class', /\b(which|what|best|good) .*\b(class|character|build)\b|\bclass(es)?\b/, () => { const c = pick(Object.values(CLASSES)); return pick([...(c.needs ? [`Get a ${CLASSES[c.needs[0]].name.toLowerCase()} to level ${c.needs[1]} and you unlock the ${c.name.toLowerCase()}. ${c.blurb}`] : []), `Try the ${c.name.toLowerCase()}. ${c.blurb}`, 'Wizard if you like distance, warrior if you do not, priest if you like being thanked.', 'Witch clouds are great against anything slow. Tinker if you want your sentry to do the work.']); }],
  ['level', /\b(level|xp|exp|leveling|levelling|where .*(go|fight|farm|hunt))\b/, (t, p) => `Around level ${p.level} I would go to ${pick(suits(p.level)).name}. North is harder, always.`],
  ['fame', /\b(fame|legend|leaderboard)\b/, ['Past level 20 your kills earn fame instead of levels. It pays out when you die. Cheerful system.', 'Fame counts at the end of a character. That is why the legends list is all dead people.']],
  ['heal', /\b(heal|hp|health|potion|potions)\b/, ['F drinks a health potion, V a magic one. Or press H and heal in the Hearth for free.', 'Regeneration halves while you are being hit. Step out for a few seconds.']],
  ['controls', /\b(controls?|keys?|how do (i|you)|how to|buttons?)\b/, ['WASD to move, hold the mouse to shoot, right click for your skill, Space to dash, R for portals, H to run home.', 'Mouse wheel zooms, M is the map, and H gets you out alive. H is the important one.']],
  ['where', /\bwhere (is|are) (everyone|everybody|people|you)\b/, (t, p) => (p.world.safe ? 'Right here in the Hearth.' : `Out in ${p.world.name}.`)],
  ['howru', /\b(how are (you|u)|how r u|hows it|how is it going|how you doing|you ok|u ok)\b/, (t, p) => pick([p.hp < p.max[0] / 2 ? 'Leaking a little, otherwise fine.' : 'Good. All my limbs are where I left them.', `Level ${p.level} and still breathing. So, very well.`, 'Can\'t complain. I did complain, but nobody listened. You?'])],
  ['who', /\b(who are you|your name|about yourself|what are you)\b/, (t, p) => `I am ${p.name}, level ${p.level} ${CLASSES[p.cls].name.toLowerCase()}. ${p.ai.persona.bio}`],
  ['joke', /\b(joke|funny|laugh|bored|story)\b/, ['Why did the crab cross the beach? To shoot at me. It is always to shoot at me.', 'A priest, a warrior and a witch walk into the Ossuary. The tinker sent a sentry instead.', 'I knew a duelist who blocked everything except good advice.', 'My last character died to a flower. It was behind the flower. Still counts as the flower.']],
  ['thanks', /\b(thanks?|thank you|thx|ty|appreciate)\b/, ['Any time.', 'You would do the same. Probably.', 'Don\'t mention it.', 'Happy to.']],
  ['bye', /\b(bye|goodbye|gtg|cya|see you|later|good night|gn)\b/, ['Safe travels, {n}.', 'See you out there, {n}.', 'Try to stay alive, {n}.']],
  ['nice', /\b(nice|cool|good job|gj|great|awesome|well done|gg|wow)\b/, ['Right?', 'I practiced that. Not on purpose.', 'gg.', 'We do all right.']],
  ['laugh', /\b(lol|lmao|haha+|rofl|xd)\b/, ['Heh.', 'I try.', 'Laugh now. The gulls are listening.']],
  ['hi', /\b(hi|hello|hey|yo|sup|greetings|hiya|howdy|morning|evening|anyone (here|there|around))\b/, 'HI'],
  ['yes', /^(yes|yeah|yep|sure|ok|okay|true|y)\b/, ['Good, good.', 'Thought so.', 'Then we agree. Suspicious.']],
  ['no', /^(no|nah|nope|n)\b/, ['Fair enough.', 'Suit yourself.', 'Probably wise.']],
];
const LOST = ['Hm. I would have to think about that one.', 'You may be right. I mostly know about monsters and doors.', 'Say more about that.', 'I lost the thread, there was a gull. What are you hunting next?', 'Could be. Have you freed any beacons yet?', 'I will take your word for it. What class are you playing?', 'That is beyond me, but I can tell you about dungeons, beacons or bosses.'];

/** Work out what was said and answer in this character's voice. Returns {topic, text}. */
export function reply(p, from, text, last) {
  const t = text.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').trim(), v = VOICES[p.ai.persona.voice];
  let [topic, , say] = TOPICS.find(([, re]) => re.test(t)) ?? ['lost', null, LOST];
  if (say === 'HI') say = v.hi;
  if (say === 'FOLLOW' || say === 'STOP') return { topic, text: null };
  if (typeof say === 'function') say = say(t, p);
  let out = Array.isArray(say) ? pick(say.length > 1 && last ? say.filter((x) => x !== last) : say) : say;
  const raw = out;
  out = out.replaceAll('{n}', from);
  return { topic, raw, text: styled(p, out) };
}
export function styled(p, text) { return VOICES[p.ai.persona.voice].low ? text.replace(/\.$/, '').toLowerCase() : text; }
export const line = (p, kind, from = '') => pick(VOICES[p.ai.persona.voice][kind]).replaceAll('{n}', from);

// Short exchanges between two AI players. A and B alternate.
export const BANTER = [
  ['You ever look at the portal too long?', 'It looks back.', 'That is what I was afraid of.'],
  ['I had a tier six robe once.', 'What happened?', 'I had a character once.'],
  ['Which is worse, gulls or wisps?', 'Wisps glow. You can see a wisp.', 'So, gulls.', 'Gulls.'],
  ['I think Old Mother Mulch likes me.', 'She threw rocks at you.', 'Small rocks, though.'],
  ['How do you dodge the Bellmother\'s rings?', 'Walk toward the gap. Not away from the ring.', 'That sounds like how you die.', 'Only the first few times.'],
  ['Do you put anything in the vault?', 'Everything I am scared to lose.', 'So it is full.', 'It is so full.'],
  ['The Rad Deity called my build "ambitious".', 'He says that to everyone he closes a realm on.', 'Still. It stung.'],
  ['What is past the water?', 'More water, I think.', 'And past that?', 'You are not a restful person to sit next to.'],
  ['Overseer Clank told me I was late.', 'Were you?', 'I do not work there.'],
  ['I tried to befriend a crab.', 'And?', 'It has my shoe.'],
  ['Two dash charges and I still walked into it.', 'Did you use them?', 'I used them to get there faster.'],
  ['Someone should clean up all those bags.', 'I volunteer.', 'I meant tidy them, not empty them.', 'I know what I said.'],
  ['Is it bad luck to say a boss is easy?', 'Yes.', 'What if I already said it?', 'Then it was nice knowing you.'],
  ['The fire is nice tonight.', 'Those are torches.', 'The torches are nice tonight.'],
  ['My sentry got more kills than me today.', 'Your sentry has better aim.', 'I built it. It counts.'],
  ['Do you think the Lantern Widow is lonely?', 'I think she has forty crows.', 'That does not answer the question.', 'No. It does not.'],
  ['I am going to the Scorch Flats tomorrow.', 'You said that yesterday.', 'It was hot yesterday.'],
  ['What do you do when everyone runs at once?', 'Run with them. Ask later.', 'And if they are wrong?', 'Then we are wrong together, quickly.'],
];
export const IDLE = ['Anyone running the Foundry later?', 'Nice and quiet in here.', 'If you are new: the chest on the left is your vault.', 'I should go back out. In a minute.', 'Press M in a realm. The map shows which beacons are lit.', 'Who else is saving up for one good weapon and then never using it?', 'Remember, H brings you home. No shame in it.', 'Somebody say something. I can hear myself think.'];
// Said while out in a realm. {r} is the region they are standing in.
export const FIELD = ['{r} is busy today.', 'Anyone else near {r}?', 'I keep ending up in {r}. I do not plan it.', 'Still in {r}. Still have all my fingers.', '{r} is nicer from a distance.', 'If anyone needs a hand, I am around {r}.', 'Something in {r} just looked at me funny.', 'Good hunting in {r}, if you like being shot at.'];
export const FIELD_BANTER = [
  ['How many beacons are lit?', 'Press M. It is faster than asking me.'],
  ['Is it getting darker or is it me?', 'It is night. It happens every ten minutes.', 'Every time, though.'],
  ['Who keeps leaving bags everywhere?', 'The monsters.', 'Rude of them.'],
  ['He can hear us in here, you know.', 'The Rad Deity? Good.', 'Do not say good. He will say something.'],
  ['I am one hit from going home.', 'You say that every hit.', 'It is true every hit.'],
  ['Do you ever feel sorry for the guardians?', 'No.', 'Me neither. Just checking.'],
  ['Race you to the next beacon.', 'You are already walking.', 'That is how I win races.'],
  ['Did you see the size of that one?', 'I saw it from the inside of a bush.', 'Tactical bush.'],
];

/** What the Rad Deity mutters. {n} is somebody in the realm, {r} a region, {p} how full the bar is. */
export const DEITY = {
  realm: ['I can see you, {n}. That is not a threat. It is mostly a complaint.', 'I made {r} in one afternoon. You can tell. I cannot, but you can.', 'Does anyone actually READ the signs I put up?', '{n}, stand up straight. This is a divine realm.', 'I am not angry. I am rad. There is a difference.', 'Somebody is walking on my grass. All of you. You are all walking on my grass.', 'The night was my idea. The morning was a committee.', 'I hear everything in here. Most of it is chewing.', 'Do you like the new shadows? I had them imported.', 'Go home, {n}. You look tired. Vulnerable, even.', 'My monsters have names, you know. I do not know them. But they have them.'],
  early: ['Only {p} percent. I could close this realm myself faster than that.', 'Take your time. I have eternity, and snacks.', '{p} percent. Adorable.'],
  late: ['{p} percent? Stop that.', 'That bar is at {p} percent and I do not care for it.', 'You are all getting very close to a very bad idea.', 'I am putting my shoes on, {n}. Just so you know.'],
  beacon: ['That was MY beacon.', 'Oh, good, more light. Exactly what everyone asked for. Nobody asked for it.', 'You lit {r}. Do you know what the oil costs?', 'Fine. Keep {r}. I never liked it.'],
  death: ['{n} is dead. I would like it noted that I warned them.', 'Goodbye, {n}. You were briefly interesting.', 'And that is {n}. Next!', 'Somebody sweep up {n}, please.'],
  warded: ['Hit me all you like. Go on. I have wardens for this.', 'You cannot hurt me while my people are standing. That is what people are FOR.'],
  fight: ['{n}! Behind you! No? Well, it was worth a try.', 'I have done this before. You can tell by how good I look.', 'Is that your BEST weapon, {n}? Honestly?', 'Stop dodging. It is disrespectful.', 'This is a very expensive floor!', 'You are standing in my light, {n}.', 'Everyone who hits me goes on a list. {n}, you are at the top.', 'Ow. That was not an ow. That was a word in god.'],
};
/** One of his lines with the blanks filled in, and never the same line twice running. */
let lastSaid = '';
export function deity(kind, vars = {}) {
  const l = pick(DEITY[kind].filter((x) => x !== lastSaid && ![...x.matchAll(/\{(\w)\}/g)].some(([, k]) => vars[k] === undefined))); lastSaid = l ?? '';
  return l?.replace(/\{(\w)\}/g, (_, k) => vars[k]);
}
export const SHOUTS = {
  kill: ['Down it goes!', 'Next!', 'And stay down.', 'Got it.', 'That one is ours.', 'Finally.'], low: ['I am hurt, backing off', 'Too close!', 'Need a second here'], home: ['Going home to patch up.', 'Nope. Leaving. Back soon.'],
  relic: ['Oh, that is a RARE bag.', 'Look at that. Look at it!'], level: ['Level {l}!', 'That is {l}. Onward.'], gift: ['Dropped something for you, {n}.', '{n}, there is a bag by your feet.'], again: ['Well. Starting over.', 'Back to level one. Hello, crabs.', 'New me. Same mistakes.'],
  portal: ['Going into {d}, anyone coming?', '{d} is open. I am in.'], guard: ['Guardian at the beacon. Help me light it?'],
};
