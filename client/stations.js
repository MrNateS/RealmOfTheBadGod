// The radio. Each song is [title, seconds, page on freemusicarchive.org]; its file is public/radio/<station id>-<number>.webm.
// Files are cached by browsers for good, so give a changed song a new file name. Run `npm run build` to refresh the credits page.
// Where players download songs from, ending in a slash. The game server keeps a copy in case this host fails.
export const MUSIC_HOST = globalThis.MUSIC_HOST_TEST ?? 'https://rad-deity-radio.pages.dev/';
export const STATIONS = [
  { id: 'kaizanblu', name: 'KaizanBlu', license: 'CC BY 4.0', songs: [
    ['Chimera', 101.2, 'kaizanblu/macrocosm/chimera-1'],
    ['Melatonin', 89.9, 'kaizanblu/macrocosm/melatonin'],
    ['Opal', 139.5, 'kaizanblu/macrocosm/opal'],
    ['Lowlights', 135.6, 'kaizanblu/single/lowlights'],
    ['Lilac', 125.0, 'kaizanblu/single/lilac'],
    ['Equanimity', 114.8, 'kaizanblu/single/equanimity-2'],
    ['Roots', 130.5, 'kaizanblu/macrocosm/roots-2'],
  ] },
  { id: 'lo-fi-astronaut', name: 'Lo-Fi Astronaut', license: 'CC BY 4.0', songs: [
    ['Analog', 133.8, 'lo-fi-astronaut/lo-fi-and-beyond/analog-lofi-hopeful'],
    ['Design For Dreaming', 145.2, 'lo-fi-astronaut/lo-fi-and-beyond/design-for-dreaming-lofi-relaxing'],
    ['Phasing', 141.9, 'lo-fi-astronaut/lo-fi-and-beyond/phasing-lofi-peaceful'],
    ['Attic Of The Universe', 144.0, 'lo-fi-astronaut/lo-fi-and-beyond/attic-of-the-universe-lofi-retro'],
    ['A Balloon In The Sky', 137.5, 'lo-fi-astronaut/lo-fi-and-beyond/a-balloon-in-the-sky-lofi-nostalgic'],
    ['Artificial Rain', 138.0, 'lo-fi-astronaut/lo-fi-and-beyond/artificial-rain-lof-i-chill'],
  ] },
  { id: 'ketsa', name: 'Ketsa', license: 'CC BY 4.0', songs: [
    ['My Town', 196.1, 'Ketsa/cc-by-free-to-use-for-anything/my-town'],
    ['To do', 173.4, 'Ketsa/vintage-beats/to-do'],
    ['Jazz Daze', 195.2, 'Ketsa/vintage-beats/jazz-daze'],
    ['Journal', 185.2, 'Ketsa/vintage-beats/journal'],
    ['In The Air', 190.2, 'Ketsa/jazz-hop-1/in-the-air-1'],
    ['Flips', 185.7, 'Ketsa/jazz-hop-1/flips'],
    ['Priorities', 207.9, 'Ketsa/cc-by-free-to-use-for-anything/priorities'],
  ] },
  { id: 'veslair-music', name: 'Veslair music', license: 'CC BY 4.0', songs: [
    ['Weekend Postcard', 162.6, 'veslair-music/background-stories/weekend-postcard'],
    ['Late Bus Home', 176.7, 'veslair-music/background-stories/late-bus-home'],
    ['Golden Hour Scroll', 175.8, 'veslair-music/background-stories/golden-hour-scroll'],
    ['Morning Routine Tape', 178.8, 'veslair-music/everyday-frames/morning-routine-tape'],
    ['Late Night Pages', 178.8, 'veslair-music/everyday-frames/late-night-pages'],
    ['Paper Planes Overhead', 159.7, 'veslair-music/background-stories/paper-planes-overhead'],
  ] },
  { id: '1000-handz', name: '1000 Handz', license: 'CC BY 4.0', songs: [
    ['Busted Tape', 66.1, '1000-handz/cc-by-free-to-use-chillstudylounge-instrumentals/busted-tape'],
    ['Community', 146.9, '1000-handz/cc-by-free-to-use-chillstudylounge-instrumentals/community'],
    ['First Funk', 80.8, '1000-handz/cc-by-free-to-use-chillstudylounge-instrumentals/first-funk'],
    ['Fresh Laundry', 207.4, '1000-handz/cc-by-free-to-use-chillstudylounge-instrumentals/fresh-laundry'],
    ['Greenery', 209.4, '1000-handz/cc-by-free-to-use-chillstudylounge-instrumentals/greenery'],
    ['Lever', 152.1, '1000-handz/cc-by-free-to-use-chillstudylounge-instrumentals/lever'],
    ['Tame Wild', 122.1, '1000-handz/cc-by-free-to-use-chillstudylounge-instrumentals/tame-wild'],
  ] },
  { id: 'joseph-sacco', name: 'Joseph Sacco', license: 'CC BY 4.0', songs: [
    ['Rink Rat', 110.8, 'joseph-sacco/electric-mannequin/rink-rat'],
    ['Window To The Sky', 172.6, 'joseph-sacco/electric-mannequin/window-to-the-skymp3'],
    ['This Cloud', 198.0, 'joseph-sacco/electric-mannequin/this-cloud'],
    ['Illusion Mirage', 201.7, 'joseph-sacco/electric-mannequin/illusion-mirage'],
    ['Lunar Craft', 161.8, 'joseph-sacco/electric-mannequin/lunar-craft'],
    ['Ragna', 110.8, 'joseph-sacco/electric-mannequin/ragna'],
  ] },
  { id: 'zane-little', name: 'Zane Little', license: 'CC0 1.0', songs: [
    ['Barriers', 176.6, 'zane-little/new-peach-radio/barriers'],
    ['Empty Stretch', 140.9, 'zane-little/new-peach-radio/empty-stretch'],
    ['Freeway Fumes', 200.3, 'zane-little/new-peach-radio/freeway-fumes'],
    ['Detour', 251.2, 'zane-little/new-peach-radio/detour'],
    ['Midnight Cruiser', 144.5, 'zane-little/new-peach-radio/midnight-cruiser'],
    ['Drive', 97.8, 'zane-little/new-peach-radio/drive-3'],
  ] },
  { id: 'kontext', name: 'Kontext', license: 'CC BY 4.0', songs: [
    ['The Yellow Dog', 91.9, 'Kontext/rest-in-beats-john-dope/the-yellow-dog-instrumental'],
    ['Alutaguse', 85.1, 'Kontext/rest-in-beats-john-dope/alutaguse-instrumental'],
    ['February 2019', 112.9, 'Kontext/rest-in-beats-john-dope/february-2019-instrumental'],
    ['January 2019', 264.0, 'Kontext/rest-in-beats-john-dope/january-2019-instrumental'],
  ] },
  { id: 'the-top-one-percent', name: 'The Top One Percent', license: 'CC BY 4.0', songs: [
    ['Destiny', 120.9, 'the-top-one-percent/mental-recalibration/destiny-4'],
    ['Away', 111.5, 'the-top-one-percent/mental-recalibration/away-3'],
    ['Purple plants', 220.0, 'the-top-one-percent/mental-recalibration/purple-plants'],
    ['Serenity', 155.4, 'the-top-one-percent/mental-recalibration/serenity-7'],
    ['Ride with me', 185.2, 'the-top-one-percent/single/ride-with-me'],
  ] },
  { id: 'shane-ivers', name: 'Shane Ivers', license: 'CC BY 4.0', songs: [
    ['Phortitude', 150.1, 'shane-ivers/single/phortitude'],
    ['Beat Symphony', 133.3, 'shane-ivers/single/beat-symphony'],
    ['Set It Up', 183.7, 'shane-ivers/single/set-it-up'],
    ['HOLY MOLY', 216.1, 'shane-ivers/single/holy-moly'],
  ] },
];
