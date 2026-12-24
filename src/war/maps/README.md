# Map files

One file is one battlefield. Add the new file to `index.js`; `war.html?map=<id>` loads it. Metres from the middle: x runs east, z runs south. A mistake (an unknown piece, a place outside the map) is reported in words when the page loads.

| Field | Meaning |
|---|---|
| `size` | width and depth, multiples of 64 |
| `seeds` | change one to shuffle the craters, fields, places or countryside |
| `hills` | `base` height, then waves: `[width, height, shift x, shift z, seed]` |
| `places` | the flags: letter, name, position, radius `r`, `up` (raised or lowered), `kind` (farm, mill, town, bridge, bunker, village). Optional: `stand` (where the flag pole goes), `silo`, `bare` (no gardens) |
| `bases` | the two headquarters, German first |
| `roads` | half width `w`, points `p`, `paved` for cobbles. Bridges appear where a road crosses the river |
| `cobbles`, `squares` | paved ground: `[x, z, radius]` and `[x, z, half width]` |
| `river` | points `[x, z, half width]` |
| `trenches` | lines of points |
| `waste` | shelled ground: `[x, z, radius x, radius z, craters]` |
| `sets` | lists of buildings to choose from |
| `build` | what stands at each place, in order (below) |
| `fires` | burning oil drums `[x, z]` |
| `fields`, `hedges` | how many |
| `orchards` | `[x, z, rows, columns]` |
| `ruins`, `wrecks`, `cars` | roughly where; each looks for free ground near by. A 1 at the end of a wreck makes it burn |
| `mood` | the light and weather of round one, only what differs from `MOODS.field` in `main.js` |
| `moods`, `rounds` | extra moods by name, and the order they come in, one per round |
| `lake` | water that rises and falls (`lake.js`, only The Drowned Town): `high` the high level, `dammed` the level behind the dam, `box` the part of the map it covers, `mould` shapes the lake bed, `behind` says what lies behind the dam, `free` keeps houses out of the ship channel |
| `carrier` | a stranded aircraft carrier one can walk and drive on (`carrier.js`, only Iron Island): `x`, `z` where she lies, `y` the height of the deck. The shape of the deck is in `carrier_deck.json`, made by `tools/export_carrier.py` |
| `peak` | a mountain (only The Hollow Mountain): `mould(x, z, h, noise)` gives the height of the ground, above `snow` metres it is white, above `wood` metres no trees grow. Ground that is too steep stops vehicles, cliffs stop everybody; a road point with a third number lies at that height, `foot: true` makes a path that only people use |
| `snow` | true: snow lies everywhere, marks stay in it (`snow.js`) and plants become their winter twins (`winter.js`). A mood's `snow` 0..1 is how hard it falls |
| `paint` | colours for wooden walls, `[r, g, b]` in linear light; each house takes one |
| `beacon` | the lamp of a lighthouse `{x, z, y}`, `y` above the ground |
| `desert` | desert country (`desert.js`): dunes, sand, dry plants, flat roofs. `gate` is the old town gate, `stacks` rocks in the surf `[x, z, scale]` |
| `hulks` | big wrecks and platforms from `models/ships/gulf.glb`: `data` names its walls and decks in `hulks.json` |
| `offing` | how far off the beach ships wait, from the shore point of a flag (negative: north) |

`build` steps belong to a place (`by`) and count from its middle: `house` and `piece` (one thing `at` a spot; `sure` skips the check for free ground), `mill`, `street` (houses along the roads within `reach`), `blocks` (houses behind the streets), `scatter` (`n` small things in a `ring` or `box`), `ring` (a circle of one piece).

## Fields first used by The Loop (`one-day.js`)

- `mist: { top, sight }`: at dawn mist lies on ground lower than `top` metres. In it nobody, bots included, sees much further than `sight`. How thick it is comes from the clock of the operation (`get mist()` in `../operation.js`), so everybody online sees the same.
- `lift: [x, z, rx, rz, metres]`: a hill or a ridge, added before the places are made flat.
- `lay` on a place: its exact height. `soft` on a place: it does not make the ground flat.
- `pit: { x, z, r, h, open }`: a quarry with a flat floor at height `h`, open towards the angle `open`. `chalk: [x, z, r]` paints the ground white.
- `fords: [x, z, r]`: shallow places in the river. Soldiers wade there, vehicles do not.
- `pace: [Germans, Americans]`: how long the dead wait before they come back. The knob to turn for balance.
- `op.gen` and `op.mast`: where the generator and the radio mast of an operation stand.
