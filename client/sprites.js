// All art is drawn here as text and packed into one small texture at startup,
// so the game downloads no image files. One letter is one pixel.
import { ITEMS, SHORT_KINDS } from '../shared/items.js';
import { MORE_ART, MORE_SHAPES } from './art.js';

const PAL = {
  k: '#17151f', d: '#4a4a57', g: '#8f909e', w: '#f4f4f8', r: '#d2413f', R: '#7f2230', o: '#ec8a34', y: '#f6d44c',
  b: '#4a7be0', B: '#28407f', c: '#7fdcf5', G: '#5fb84a', E: '#2f6b38', n: '#93623a', N: '#573620', s: '#eebd8f',
  S: '#cda873', p: '#9a5ad6', P: '#4f2c7d', m: '#f07fc8', t: '#3fa39c', e: '#c9f28a', a: '#b9c6d8',
};
// "|" separates rows. Sprites named with a leading ~ are the left half and get mirrored.
const ART = {
  // Players face right and are flipped to face left.
  wizard: '...bb...|..bbbb..|.bybbbb.|..ssss..|..sksk.n|.bbbbb.n|.bybbbsn|..n..n.n',
  priest: '..wwww..|.wwyyww.|.wssssw.|..sksk..|.wwwww.y|.wwyww.n|.wwywwsn|..n..n..',
  warrior: '..gggg..|.gggggr.|.gkkkkg.|..sksk.w|.rggggdw|grggggsw|.dddddnn|..d..d..',
  tinker: '..nnnn..|.nccnccn|..ssss..|..sksk..|.ooooo..|gonyonsd|.ooooowd|..N..N..',
  duelist: '....rr..|..kkkkk.|..ssss..|..sksk.w|.rRRrr.w|.rRyrrsg|..RRrr..|..k..k..',
  witch: '...PP...|...PPP..|.PPPPPP.|..EsEs..|.EskskEc|.PPpPPcw|.PPPPPsc|..P..P..',
  sentry: '~..gg|~.gww|~.gcc|~.ggg|~..dd|~.ndn|~n.d.|~n...',
  // Beach
  pirate: '..rrrr..|.rrrrrr.|..ssss..|..skskw.|.wbwbww.|.sbwbwsw|..nnnn..|..n..n..',
  gunner: '.kkkkkk.|..kkkk..|..ssss..|..sksk..|.nnnnndd|.snnndd.|..NNNN..|..N..N..',
  crab: '~o..o|~oo..|~.o.k|~.ooo|oooooooo|~oroo|~o.oo|~o.o.',
  viper: '..GGG...|.GkGkG..|.GGGGG..|...rG...|....GGG.|.GGG..GG|GGeGGGG.|.GGGGG..',
  jelly: '~..cc|~.ccc|~cccw|~cckc|~cccc|~.c.c|~c..c|~..c.',
  gull: '........|.....ww.|a....wko|aa..www.|.aawwww.|..aaww..|...ww...|..o.o...',
  // Fernwood
  mossback: '~..EEE|~.EGGe|~EGGeG|~EGeGG|~EEGGE|~SEEEE|~SkSSS|~SSSSS|~S..S.',
  beetle: '~w...|~ww.p|~.wpp|~.PPk|~kPPP|~.PpP|~kPPP|~.k.P',
  goblin: '~G...|~GGGG|~.GGk|~.GGG|~.nnn|~Gnny|~..nn|~..G.',
  goblinMage: '~...p|~..pp|~.ppp|~GGGk|~.GGG|~.ppp|~Gppy|~.ppp',
  wolf: 'g.....g.|gg...ggg|gggggkgk|ggggggwg|.gggggg.|.gaaagg.|.g.g.g.g|.d.d.d.d',
  nymph: '~..ee|~.eGG|~.Gss|~.Gsk|~c.ss|~ccGG|~c.Ge|~..s.',
  sporecap: '~..mm|~.mwm|~mmmm|~mwmm|~..Sk|~..SS|~..SS|~.SSS',
  // Windmere
  blob: '~....|~..ee|~.eGG|~.eGk|~eGGG|~GGGG|~GGGG|~.GGG',
  wasp: '.cc..cc.|.ccccc..|..yykyy.|.ykykyky|yykykykk|.ykyky..|..yy....|.k......',
  orc: '~..kk|~.EEE|~.Ekw|~.EEw|~nEnn|~Ennn|~.NNN|~..E.',
  orcSeer: '~w..r|~.rrr|~.EEE|~.Ekk|~.rrr|~Erry|~.rrr|~.rrr',
  ogre: '~...SSS|~..SSSS|~..SkkS|~..SSSS|~..SwSS|~.SSSSS|~SSnnnn|~SSnnSS|~SSSSSS|~.SNNNN|~..NNNN|~..SS..',
  scarecrow: '~....nn|~...nnn|~.nnnnn|~...yyy|~...yky|~...yyy|~yrrrrr|~y.rrry|~...rrr|~...nnn|~....nn|~....nn',
  kite: '...mm...|..mmrr..|.mmmrrr.|.kmmrrk.|..rrmm..|...rm...|....y...|...y....',
  // Scorch Flats
  glasscoil: '.....cc.|....ckcr|....ccc.|.....cc.|..cccc..|.ccw....|.cwcccc.|..ccccw.',
  sunpriest: '~y..y|~.yyy|~.ooo|~.oky|~.ooo|~ywww|~yywo|~.www',
  scarab: '~k..k|~.k.y|~.yyy|~kyoy|~.yoy|~kyoy|~.yoy|~k.yy',
  imp: '~r..r|~.rrr|~.ryk|~R.rr|~RRrr|~R.ro|~..rr|~..r.',
  minotaur: '~w.....|~ww..nn|~.wnnnn|~..nnkn|~..nnnn|~...nSS|~.nnnnn|~nnnnSS|~nnnnSS|~.n.NNN|~...nnn|~...N..',
  sandGolem: '~...yyy|~..SSSS|~..SkoS|~..SSSS|~.SSySS|~SSSSyS|~SSSSSS|~SS.SyS|~SS.SSS|~S..SSS|~...SS.|~..SSS.',
  // Glasswood
  flicker: '~...m|~m.mm|~.mmw|~.mwk|~.mmw|~m.mm|~..mm|~...m',
  spriteArcher: '..tttt..|.tccct..|.tckck.n|..ccc.n.|.tttt.nw|.cttc.n.|..tt...n|..c.c...',
  elderFlicker: '~....mw|~..m.ww|~..mwww|~m.wwww|~mmwwkk|~mmwwww|~.mwwmm|~m.wwww|~mm.www|~.m..ww|~..m.mw|~.....m',
  treant: '~..c.cc|~.ccwcc|~ccctcc|~.cwctt|~..ctnn|~...nkn|~c..nnn|~cnnnNN|~..nnnn|~...nNn|~..nnnn|~.nn.nn',
  chimer: '~....cc|~cccccw|~.c.c.c|~.w.c.c|~.w.w.c|~.c.w.w|~.c.c.w|~...c.w|~...c.c|~......',
  // Gourdmoor
  wisp: '~..dd|~.d.d|~.ddd|~.dGe|~.dew|~.dGe|~.ddd|~...G',
  gourdling: '~.....E|~....EE|~..oooo|~.ooroo|~ooorro|~ookkoo|~ookyoo|~oorooo|~ookykk|~.ookyk|~..oooo|~..E.EE',
  ghoul: '~..tt|~.ttt|~.tyt|~.ttk|~t.tt|~tttt|~..tt|~..t.',
  jackling: '~...E|~..EE|~.ooo|~ooko|~oooo|~okyk|~.oko|~..oo',
  wraith: '~...www|~..wwww|~.wwaaa|~.waakk|~.waaka|~.wwaaa|~wwwwaa|~w.wwww|~..wwaw|~.wwaww|~.w.ww.|~.w..w.',
  horseman: '~..kkkk|~..kPPP|~.kPPPP|~oPPkkk|~ooPPPP|~.PPyPP|~..PPPP|~.NNNNN|~.NNNNN|~.NNkNN|~.NN.NN|~.kk.kk',
  // Guardians and set-piece bosses
  guardian: '~..ggg|~.gwww|~.gwkw|~g.www|~gggcc|~ggcww|~.gcww|~..gcc|~..ggg|~.g.gg|~gg..g|~ggggg',
  lich: '~..y.y.y|~..yyyyy|~..wwwww|~..wGkww|~..wwwww|~...wkwk|~.PP.www|~PPPPppp|~PPpppyp|~w.ppypp|~w.ppppp|~..ppppp|~..ppppp|~.pppppp|~.pp.ppp|~.p..pp.',
  colossus: '~...nnnn|~..nSSSS|~..nSrkS|~..nSSSS|~.nnnSnS|~nSSnSSS|~nSSSyyS|~nSSSyyS|~nSnSSSS|~nSnnSSS|~SSnnnnn|~SS.nSSS|~nn.nSnn|~...nSn.|~..nnSn.|~..nnnn.',
  prismTitan: '~......c|~.....cw|~....ccw|~c..ccww|~cc.cwwm|~.cccwmm|~m.cwwmk|~mmcwmkw|~m.cwwmk|~.cccwmm|~cc.cwwm|~c..ccww|~....ccw|~.....cw|~.....cc|~......c',
  roc: '~.......w|~......ww|~b....wkw|~bb...wwo|~Bbb..www|~Bbbb.wbb|~BBbbbbbb|~.BBbbbbw|~..BBbbbw|~....bbwb|~.....bbb|~.....y.b|~....yy.b|~.......B',
  bellmother: '~.....yyy|~....yy.y|~....yyyy|~...ooooo|~...okkoo|~...okroo|~..oooooo|~..ookkkk|~..yyyyyy|~.nnnoooo|~.nooooyy|~nnoooooo|~nnnnnnnn|~yyyyyyyy|~......nn|~......yy',
  // Smugglers' Grotto
  caveBat: '~p...|~pp.p|~pppp|~pprp|~.ppp|~..pw|~...p|~....',
  brawler: '~..nn|~.sss|~.ssk|~.nnn|~srrr|~ssrr|~.NNN|~..N.',
  captain: '~..kkkk|~kkkkwk|~kkkkkk|~..ssss|~..sskk|~..bbbb|~.rbbbb|~srrbbb|~srryrr|~s.rrrr|~..NNNN|~..NN..',
  // The Glimmerdeep
  mote: '~....|~...y|~..yy|~.yyw|~.yyw|~..yy|~...y|~....',
  spriteQueen: '~..y..y.y|~..yyyyyy|~...mmmmm|~..mmwwww|~..mwwkww|~c.mwwwww|~cc.mwwmm|~cccmmmmm|~wccmmwmm|~cc.mwwwm|~c.mmmmmm|~..mmwmmm|~.mmmmwmm|~.mwmmmmm|~mmmmwmmm|~.m.mm.mm',
  // The Sunken Ossuary
  bones: '~..ww|~.www|~.wkw|~..wg|~.www|~w.gw|~..ww|~..w.',
  mummy: '~..SS|~.SwS|~.Sky|~.SSS|~SwSS|~SSwS|~.SSw|~.SS.',
  lairKnight: '~..dd|~.ddd|~.dkc|~.ddd|~gBdd|~gBBd|~.ddd|~.d..',
  varn: '~..ggggg|~.gwwwww|~.gwkkww|~.gwkcww|~..wwwww|~...wkwk|~BB..www|~BBBtttt|~BBttttt|~wBtcttc|~w.ttctt|~..ttttt|~..tcttt|~.tttttt|~.tt.ttt|~.t..tt.',
  // The Mulch Cellar
  grub: '........|........|.ee..ee.|eGGeeGGe|kweewwee|wwwewwwe|.ww.ww..|........',
  mulchling: '~..E.|~.GEE|~.nnn|~nnyn|~nNnn|~n.nN|~..nn|~.nn.',
  mulch: '~...m.EE|~..mmmEG|~...S.GG|~..EEGGG|~.EGGnnn|~.Gnnnnn|~.nnnyyn|~.nnnykn|~GnnNnnn|~GnnnNkk|~GGnnnkw|~nGGnnnn|~nnGGNnn|~nnnnnnn',
  // The Brass Foundry
  cog: '~.y.o|~yoo.|~.ook|~oo.k|~oo.k|~.ook|~yoo.|~.y.o',
  automaton: '~...y|~.ooo|~.okc|~.ooo|~nnoo|~o.on|~..oo|~.nn.',
  furnace: '~..dd..|~..dd.d|~.ddddd|~dkkddd|~dkrkdd|~dddddd|~dkkkkk|~dkrroo|~dkroyy|~dkroyw|~dddddd|~.dd...',
  overseer: '~...yy..|~...oooo|~..ooooo|~..okkoo|~..okcoo|~..ooooo|~...okgk|~yy.nnnn|~yooooyo|~yoooyyy|~.oonoyo|~oo.nooo|~oy.nnnn|~yy.oo..|~..ooo..',
  // The Midnight Orchard
  crow: '........|.....kk.|k....kyo|kk..BBk.|.kkBBBk.|..kkBB..|...kk...|..o.o...',
  reaper: '~w...PP|~ww.PPP|~.wPPkk|~n.PkGk|~n.PPkk|~nPPPPP|~sPPpPP|~n.PPPp|~n.PPPP|~..PPPP|~..P.PP',
  widow: '~......dd|~....dddd|~...dkkkk|~...dkwww|~...kwGkw|~...kwwww|~.y.kkwwr|~yeykPPww|~yeykPPPP|~.y.kPPpP|~.d.PPpPP|~.dsPPPPP|~...PPPPp|~..PPPpPP|~..PPPPPP|~.PP.PPPP',
  // Castle
  castleGuard: '..rrdd.y|..dddd.y|..dkdk.w|.rdddd.n|rrrrrd.n|dRrrrddn|..dddd.n|..d..d.n',
  castleMage: '~...R|~..RR|~.RRR|~.Rky|~.RRR|~rRRR|~sRyR|~.RRR',
  stoneWard: '~..gggg|~.ggggg|~.gdddd|~.gdcdg|~.gdddd|~gggggg|~ggaagg|~dgaaga|~dgggaa|~d.gggg|~..gggg|~.ggg..',
  zealot: '~..rr|~.rrr|~.rkk|~.rky|~.rrr|~srrr|~.rrr|~.rrr',
  radDeity: '~w.......|~ww...ddd|~.wwdkkkk|~..wkkkkk|~...kkrrk|~...kkyrk|~...kkkkk|~.R.kkwkw|~RRRkkkkk|~RRRRkkdk|~kkRdkkdd|~kkRRkkdk|~kd.Rkkkk|~w..kkkkk|~..kkk.kk|~..ddd.dd',
  // World
  palm: '..EE.EE.|.EGGEGGE|EGEGGGEG|EE.nnE.E|E..nn...|...nn...|..nn....|..nNn...',
  tree: '~..EEE|~.EGGG|~EGGeG|~EGeGG|~EGGGG|~EEGGE|~.EEEE|~...nn|~...nN|~..nnN',
  bush: '~....|~....|~..EG|~.EGG|~EGGe|~EGrG|~EEGG|~.EEE',
  flower: '........|........|..m.....|.mym..y.|..m..ywy|..E...y.|..E...E.|.EE..EE.',
  cactus: '...GG...|...GG..G|G..eG..G|G..GG.GG|GG.eGGG.|.GGGG...|...eG...|...GG...',
  rock: '........|........|...ggg..|..gaagg.|.gaaaggd|.gagggdd|ggggggdd|.dddddd.',
  crystalTree: '~...cc|~..cww|~.cwcc|~ccwcm|~cwccm|~.ccmm|~..mmm|~...aa|~...ag|~..aag',
  grave: '~....|~..gg|~.gaa|~.gag|~.gaa|~.gaa|~.ggg|~EEEE',
  pumpkin: '........|...E....|...EE...|.oooooo.|ookookoo|oooooooo|ookkkkoo|.oooooo.',
  deadTree: '.N....N.|.NN..N..|N.N.NN.N|.NNNN.NN|..NNNN..|...NN...|...NN...|...NN...|..NNNN..|.NN..NN.',
  chest: '~.nnn|~nnnn|~nyyy|~NNNy|~yyyy|~nnny|~nnnn|~NNNN',
  barrel: '~.nnn|~nnnn|~gggg|~nnNn|~nnNn|~gggg|~nnNn|~.NNN',
  pillar: '~.aaaa|~aaaaa|~.gggg|~..gag|~..gag|~..gag|~..gag|~..gag|~..gag|~.gggg|~ddddd|~ddddd',
  torch: '...y....|..yoy...|..ooo...|...r....|...n....|...n....|...n....|..NNN...',
  mushroom: '~..mm|~.mwm|~mmmm|~mwmw|~mmmm|~..Sw|~..SS|~..SS',
  gear: '~..g.g|~.gggg|~ggaaa|~.ga..|~gga..|~.ga..|~ggaaa|~.gggg|~..g.g',
  lantern: '~..kk|~.k.k|~..kk|~.kyy|~.kyw|~.kyy|~.kkk|~...k|~...k|~...k|~..kk',
  portal: '~..ppp|~.pmmm|~pmmww|~pmwcc|~pmwcw|~pmwcw|~pmwcc|~pmmww|~pmmmw|~ppmmm|~dpppp|~ddddd',
  beacon: '~...c|~..cw|~..cw|~.ccw|~.ccw|~.ccc|~..cc|~..cc|~.gdc|~gggd|~ddgg',
  bagPlain: '........|...S....|...nn...|..nnnn..|.nnSnnn.|.nnnnnn.|.NnnnnN.|..NNNN..',
  bagFine: '........|...S....|...tt...|..tttt..|.ttettt.|.tttttt.|.EttttE.|..EEEE..',
  bagEssence: '........|...S....|...yy...|..yyyy..|.yywyyy.|.yyyyyy.|.oyyyyo.|..oooo..',
  bagRelic: '........|...y....|...mm...|..mmmm..|.mmyymm.|.mmmmmm.|.pmmmmp.|..pppp..',
  // Shots point right. They are white and take their color when drawn.
  bolt: '........|........|.w......|..wwwww.|..wwwwww|..wwwww.|.w......|........',
  ball: '........|..wwww..|.wwwwww.|.wwwwww.|.wwwwww.|.wwwwww.|..wwww..|........',
  slash: '...w....|....ww..|.....ww.|.....www|.....www|.....ww.|....ww..|...w....',
  shard: '........|........|...ww...|.wwwwww.|wwwwwwww|.wwwwww.|...ww...|........',
  fire: '........|..w.....|.w.www..|..wwwww.|w.wwwwww|..wwwww.|.w.www..|..w.....',
  star: '...ww...|...ww...|.wwwwww.|wwwwwwww|wwwwwwww|.wwwwww.|...ww...|...ww...',
  rockshot: '..www...|.wwwwww.|wwwwwww.|wwwwwwww|wwwwwwww|.wwwwwww|.wwwwww.|...www..',
  arrow: '........|w.....w.|.ww...ww|..wwwwww|..wwwwww|.ww...ww|w.....w.|........',
  dot: 'w',
  shadow: '~..ww|~.www|~wwww|~wwww|~.www|~..ww',
};
// Item shapes. A and Z become the light and dark color of the item's tier.
const SHAPES = {
  staff: '.....AA.|....AwwA|....AwZA|.....AA.|....n...|...n....|..n.....|.n......',
  wand: '......A.|.....AwA|......A.|.....n..|....n...|...n....|..n.....|........',
  sword: '......AA|.....AwA|....AwA.|...AwA..|Z.AwA...|.ZZA....|.nZZ....|n...Z...',
  robe: '~.A..|~AAA.|~AAAZ|~A.AA|~..Aw|~..AA|~.AAA|~.ZZZ',
  heavy: '~AA..|~AAAZ|~ZAAA|~A.Aw|~..AA|~..ZZ|~..AA|~.AAZ',
  spell: '........|.AAAAAA.|.AwwwwA.|.AwZZwA.|.AwZwwA.|.AwwwwA.|.AAAAAA.|........',
  tome: '~....|~.AAA|~AAAy|~AAyy|~AAAy|~AAAy|~ZZZZ|~.www',
  helm: '~..yy|~.AAA|~AAAw|~AAAA|~AkkA|~AAZA|~AA..|~Z...',
  crossbow: '..AAA...|.A..wA..|A..w..A.|A.nn..wA|..nnnw.A|.nZ.nn.A|nZ...n..|........',
  rapier: '.......A|......A.|.....A..|....A...|.Z.A....|..Z.....|.nyZ....|n.......',
  orb: '........|..AAAA..|.AwwAAA.|.AwAAAZ.|.AAAAZZ.|..AZZZ..|..nnnn..|.nnnnnn.',
  leather: '~A...|~AAZ.|~ZAZZ|~A.AZ|~..AA|~..yy|~..AA|~.AAZ',
  gadget: '~...A|~..Aw|~..Ak|~..AA|~...Z|~..ZZ|~.Z.Z|~Z..Z',
  guard: '~.AAA|~AAww|~AwZZ|~AwZy|~AwZZ|~.AAA|~..AA|~...Z',
  flask: '...nn...|...ww...|..w..w..|..wAAw..|.wAZAAw.|.wAAAZw.|..wwww..|........',
  ring: '~....|~..ww|~..wA|~.yyy|~yy..|~y...|~yy..|~.yyy',
  potion: '...nn...|...ww...|...ww...|..wAAw..|.wAAAAw.|.wAwAAw.|.wAAAZw.|..wwww..',
};
const TIER = [['#c9b08a', '#8a6f4c'], ['#8fd08a', '#4c8a52'], ['#7fb2f0', '#3f68b8'], ['#f0a050', '#a85a28'], ['#d07af0', '#7c38a8'], ['#f05a6a', '#98283c'], ['#ffe27a', '#b8892c'], ['#7ff0e0', '#2f8f9c']];
const EGGS = { false: ['#f2e6cf', '#b98d5f'], true: ['#ffd95a', '#c07d1e'] }, KEYS = { undercroft: ['#fff3d6', '#c03a4a'], sanctum: ['#f05a4a', '#ffd95a'] };
const SPECIAL = ['#ffffff', '#6fe0d8'];
const POTION = { Health: ['#f05050', '#902030'], Magic: ['#5080f0', '#283c90'], Life: ['#ffffff', '#d0a0b0'], Mana: ['#ffe680', '#c09030'], Attack: ['#c060f0', '#6c2c98'], Defense: ['#404050', '#202028'], Speed: ['#60e070', '#288040'], Dexterity: ['#ff9040', '#a85018'], Vitality: ['#f04050', '#801828'], Wisdom: ['#50b0ff', '#2060a0'] };

export const ATLAS = 512, CELL = 18;
/** name -> [x, y, w, h] in atlas pixels */
export const FRAMES = {};
/** Where each sprite touches the ground, for its shadow, in 255ths of the sprite with its margin: how high its lowest pixel is, the middle and half the width of its base, and how deep it is for its width. */
export const FEET = {};
export const atlas = document.createElement('canvas');
atlas.width = atlas.height = ATLAS;

const parse = (art) => art.split('|').map((r) => (r[0] === '~' ? r.slice(1) + [...r.slice(1)].reverse().join('') : r));

export function buildAtlas() {
  const g = atlas.getContext('2d', { willReadFrequently: true }); let n = 0;
  const per = Math.floor(ATLAS / CELL);
  const put = (name, art, extra) => {
    const rows = parse(art), h = rows.length, w = Math.max(...rows.map((r) => r.length));
    const x = (n % per) * CELL + 1, y = Math.floor(n / per) * CELL + 1; n++;
    if (y + h > ATLAS) throw new Error('The sprite sheet is full');
    rows.forEach((r, j) => [...r].forEach((c, i) => { const col = extra?.[c] ?? PAL[c]; if (col) { g.fillStyle = col; g.fillRect(x + i, y + j, 1, 1); } }));
    FRAMES[name] = [x, y, w, h];
  };
  for (const [k, art] of Object.entries({ ...ART, ...MORE_ART })) put(k, art);
  for (const it of ITEMS) {
    const c = it.kind === 'potion' ? POTION[it.name.replace(/Essence of | Potion/, '')] : it.kind === 'egg' ? EGGS[!!it.rare] : it.kind === 'key' ? KEYS[it.opens] : it.tier === undefined ? SPECIAL : TIER[SHORT_KINDS.includes(it.kind) ? it.tier * 2 : it.tier];
    put(`item${it.id}`, SHAPES[it.kind] ?? MORE_SHAPES[it.kind], { A: c[0], Z: c[1] });
  }
  const px = g.getImageData(0, 0, ATLAS, ATLAS).data;
  for (const [name, [x, y, w, h]] of Object.entries(FRAMES)) {
    const row = (j) => { let a = w, b = -1; for (let i = 0; i < w; i++) if (px[((y + j) * ATLAS + x + i) * 4 + 3] > 127) { a = Math.min(a, i); b = i; } return [a, b + 1]; };
    let low = h - 1; while (low > 0 && row(low)[1] <= 0) low--;
    const [a, b] = row(low), [c, d] = row(Math.max(0, low - 1)), l = Math.min(a, c), r = Math.max(b, d, l + 1);
    FEET[name] = [(h - 1 - low + 0.5) / (h + 2), ((l + r) / 2 + 1) / (w + 2), (r - l) / 2 / (w + 2), Math.min(0.9, Math.max(0.5, 0.8 * h / w))].map((k) => Math.round(k * 255));
  }
  return atlas;
}
const icons = new Map();
/** A sprite as an image URL, for the interface. */
export function icon(name) {
  if (!icons.has(name)) {
    const [x, y, w, h] = FRAMES[name], c = document.createElement('canvas'), s = Math.max(w, h);
    c.width = c.height = s; c.getContext('2d').drawImage(atlas, x, y, w, h, (s - w) >> 1, s - h, w, h);
    icons.set(name, c.toDataURL());
  }
  return icons.get(name);
}
