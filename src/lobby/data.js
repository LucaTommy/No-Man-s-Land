// What the lobby knows about the battlefields. Everything here is true in the war: the rules come from war/goals.js, the vehicles from war/motor.js.
export const RULES = {
  front: ['Push the front line', ['Only two places are open: theirs at the front, and yours', 'Stand at their flag with more soldiers than they have', 'When it falls, the next one opens. More places, more points']],
  attack: ['Take the cape, step by step', ['Land from the boats and take the places marked 1', 'Then 2, then 3: the fort', 'Every soldier you lose counts. Take it before they run out']],
  plain: ['Hold more flags than they do', ['Stand at a flag with more soldiers than they have', 'Every flag you hold gives points all the time']],
  zones: ['Hold the hot zones', ['Only the two places with orange smoke give points', 'Take them and stay there', 'After three minutes the zones move. Be there first']],
  sabotage: ['Blow up their three sites', ['Go to a site with the bomb sign', 'Stand at it for about 10 seconds to plant the charge', 'Guard it for 35 seconds until it blows up. Protect your own three']],
  island: ['Open the way to the tower, then take it', ['Start the lifts on the quay: they carry you and your tanks up to the deck', 'Take both catapults, and you can be shot off the ship in a jet', 'Blow up both deck guns, and you can jump onto the deck', 'Two of the three open the tower. Take it and hold it until night falls']],
  hollow: ['Open the way to the fortress, then take it', ['The gun shells the road. Its doors only open to fire: hit it then, and tanks can drive up', 'Blow up both anti-aircraft guns, and you can jump over the mountain', 'Take two of the three gates. Then hold E at one and you come out at the next', 'Two of the three open the fortress. Take it and hold it until night falls']],
  lake: ['Open the way to the church, then take it', ['Shut both sluices on the dam: the water runs off and the streets come up', 'Walk beside the barge, and it goes to the harbour gate', 'Raise your flag on the three watchtowers. Who has two of them has the artillery', 'Two of the three open the church. Take it and hold it until night falls']],
  day: ['Open the way into town, then take the square', ['Build the bridge, blow up the two guns, silence the radio: do two of the three', 'At dawn, mist hides whoever is in the valley. Cross the river before it lifts', 'Hold E to do the work, then keep them from undoing it for 50 seconds', 'The town square opens. Take it and hold it until night falls']],
};
const plus = (k, s) => [RULES[k][0], [...RULES[k][1], s]];
/** place: where it is; rule: name and steps; has: what drives, flies and sails there; mark: what no other map has. */
export const BATTLES = {
  'old-town': { place: 'Farmland, 1944', rule: RULES.front, mark: 'A front line that moves from farm to farm', has: ['Tiger', 'Sherman', 'Stuka', 'P-51 Mustang'] },
  'one-day': { place: 'Hill town, 1944', rule: RULES.day, mark: 'An operation: attack or defend, from dawn to dusk', has: ['Tiger', 'Sherman', 'Stuka', 'P-51 Mustang'] },
  'cape-anvil': { place: 'Northern islands, 1944', rule: RULES.attack, mark: 'A landing from the sea, up to the fort', has: ['Destroyer', 'Landing boat', 'Submarine', 'Bf 109'] },
  fjord: { place: 'Norway, 1944', rule: plus('plain', 'Drive the armoured train to a station to help take it'), mark: 'An armoured train, and the Bismarck for the side that is losing', has: ['Panzer III', 'Sherman', 'Type XXI', 'Bismarck'] },
  'port-meridian': { place: 'Harbour city, today', rule: RULES.zones, mark: 'Fighting between the towers, zones that move', has: ['Kodiak tank', 'Lancer carrier', 'Hornet', 'Bastion'] },
  'amber-coast': { place: 'Desert coast, today', rule: RULES.sabotage, mark: 'Six sites to blow up between burning wells', has: ['Badger', 'Corvette', 'Reaper', 'Shade'] },
  'hollow-mountain': { place: 'High mountains, 1944', rule: RULES.hollow, mark: 'An operation: the mountain is hollow, and you fight inside, outside and over it', has: ['Tiger', 'Sherman', 'Stuka', 'P-51 Mustang'] },
  'drowned-town': { place: 'A lake, today', rule: RULES.lake, mark: 'An operation: the water rises and falls, and the whole town with it', has: ['T-62', 'Kodiak tank', 'Badger', 'Black Hawk'] },
  'iron-island': { place: 'A harbour after a storm, today', rule: RULES.island, mark: 'An operation: a stranded aircraft carrier, and everything on it still works', has: ['T-62', 'Kodiak tank', 'Bradley', 'Black Hawk'] },
  dustline: { place: 'Dry steppe, today', rule: plus('plain', 'Each flag also gives your army a power'), mark: 'An airbase, and the AC-130 above it', has: ['Vickers tank', 'Bradley', 'A-10 Warthog', 'Ka-52'] },
};
export const TIPS = [
  'Stay near your squad: you can come back into the fight beside them',
  'A place falls to the side with more soldiers beside the flag. Go there together',
  'Repairing, healing and bringing soldiers to the front earn experience too',
  'Smoke hides you from everybody, also from bots',
  'Bullets wear a tank down only a little. Use rockets, charges or another tank',
  'Look at the map often. It shows which places matter now',
  'If a vehicle is burning, get out and repair it',
  'A flag nobody defends is a flag you can take',
];
/** The picture that goes with each piece of news, in the order of NEWS. */
export const SLIDES = ['maps/iron-island.jpg', 'maps/hollow-mountain.jpg', 'maps/hollow-mountain.jpg', 'maps/drowned-town.jpg', 'maps/one-day.jpg', 'maps/one-day.jpg', 'maps/dustline.jpg', 'load/lobby-crates.jpg', 'load/lobby-old.jpg', 'load/lobby-old.jpg', 'maps/old-town.jpg', 'load/arsenal.jpg', 'load/arsenal.jpg', 'load/lobby-modern.jpg', 'load/lobby-crates.jpg', 'maps/dustline.jpg', 'load/lobby-old.jpg', 'maps/old-town.jpg', 'maps/dustline.jpg', 'maps/port-meridian.jpg', 'maps/fjord.jpg', 'maps/cape-anvil.jpg', 'maps/amber-coast.jpg', 'maps/amber-coast.jpg', 'maps/cape-anvil.jpg'];
/** The two armies of each era, in the order of the war (war/guns.js). */
export const SIDES = { old: ['Germany', 'United States'], modern: ['Iron Pact', 'Coalition'] };
/** Planned, and marked as such: none of this is in the game yet. */
export const PLANNED = [];
export const PAYS = [['The battle fought', 200], ['The battle won', 150], ['Squad jobs done', 75], ['Places taken', 50], ['A step of mastery', 50], ['Vehicles destroyed', 40], ['Soldiers revived', 25], ['Enemies taken out', 10]];
