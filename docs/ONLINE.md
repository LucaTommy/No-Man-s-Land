# Online: the plan

## The idea
One player's browser runs the war, as it does today. Friends open a link and take over bots in it. Their browsers send what they press, and get back where everything is.

    you (host)  <-- direct connection -->  friend 1
                <-- direct connection -->  friend 2 ... up to 7

- The connection is browser to browser (WebRTC). A small helper is only needed to introduce the players to each other.
- This replaces the tunnel from the older plan: the site can stay on GitHub Pages.
- Goal for the first version: 8 people, bots fill the other 56 places.

## What it needs (estimates from the current code)
- A guest receives about 25 KB a second: 64 soldiers and 26 vehicles, 15 times a second. With 7 guests the host uploads about 1.5 Mbit a second.
- The game logic takes 1 to 2 ms a frame, so there is room. More real soldiers have to exist at once, because each player needs the bodies around them: today 22, around one player.
- Every map is built from fixed random numbers, so all players already get the same one. Only changes (craters, broken walls) have to be sent.

## What has to change in the code
1. The match only knows one human. `focus` (army.js), the bodies (main.js) and the distance checks of vehicles and planes (motor.js, plane.js) must work for several.
2. `main.js` mixes "what happens in the war" with "what I see and hear". These get separated: the war reports events, each player's screen reacts to its own.
3. Guests never decide hits or damage. The host does, so everybody sees the same result.

## Steps, each with something to test
1. **Several humans in one war.** No network yet: a second, scripted human fights far away from you. Nothing may look different for you.
2. **Two windows on one laptop.** The second window joins the first: walking, shooting, dying, reviving.
3. **A link for a friend.** "Play with friends", a room code, names, choosing a squad; a bot steps aside, and takes over again when someone leaves.
4. **The whole war for guests.** Tanks, planes, grenades, craters, flags, squad orders, the big map.
5. **Feel.** Your own steps and shots react at once, others move smoothly, tested with a slow and lossy connection.
6. **Later: a server that is always on,** for strangers and for matches that go on when the host leaves. The game already runs without a screen in our tests, so the same code can be used.

## Known limits of the first version
- The host has to keep the game window open and visible; when the host leaves, the match ends. Pausing does not stop the war for the others.
- Some home, school and mobile networks refuse direct connections. Published guesses say 10 to 20 % need a relay. Cloudflare has one with a free allowance; we add it if a friend cannot connect.
- The host could cheat. Fine between friends, the reason for step 6 with strangers.

## What GitHub is for
- Pages: the website. It only serves files, it cannot run a match.
- The repository: backup, and branches so that the live site stays calm while we work.
- Actions: builds the site, and can run our tests.
- Codespaces (180 core hours a month with Pro): a computer for developing. It switches itself off when idle, so it is no home for a game server.
