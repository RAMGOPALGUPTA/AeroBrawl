# AeroBrawl

[Play AeroBrawl in your browser](https://aerobrawl-squadron.ivorygoldfish512.chatgpt.site)

Browser aerial combat for solo pilots and rooms of two to six players. Built with TypeScript, Babylon.js, Web Audio and a shared JavaScript simulation. This is a playable alpha.

![AeroBrawl key art](public/flight.webp)

## Play

Choose a map and click **Launch**. **Game mode** switches between Dogfight, Base Strike, Air Defense, Survival, Sky Race, Titan Hunt, Free Flight and a six-operation campaign. Shuffle the terrain number to generate a new layout. Free Flight always starts on the runway.

**Hangar** lets you rotate six original procedural aircraft and combine each with four body kits and six liveries. The airframes have different mass, thrust, lift, armor, guns and payload capacity. Armor and strike pods add mass. Vector fins trade protection for faster handling. The lobby illustration is fixed key art. Use the 3D hangar to inspect the equipped aircraft.

**Multiplayer** lets one pilot host and share a six-character code. Select the map and mode first. The host can launch once a second pilot joins. Dogfight is competitive, Sky Race is a race, and the other supported modes are cooperative. Campaign and Free Flight are solo. Pausing a network game leaves the simulation running.

| Control | Action |
| --- | --- |
| W / S, up / down | Climb and dive |
| A / D, left / right | Bank and turn |
| Q / E | Roll |
| Shift / Ctrl or X | Boost and brake |
| Hold T | Steer toward a target or race gate, with manual override |
| Space / primary click | Fire the aircraft's gun |
| F / secondary click | Fire a missile after a green lock |
| B / R | Drop a bomb or release flares |
| C / Escape | Cycle cameras or pause |

Touch controls appear on small screens and devices with coarse pointers. For takeoff, hold Shift or Boost. Line up along the runway below 146 m/s and descend gently for repair and rearming. Fly through cyan resupply markers for a partial repair and fresh ammunition. The software renderer provides simplified geometry shading when WebGL 2 is unavailable.

## Development

Use Node.js 24 and npm. From the project root run

```sh
npm ci
npm run dev
```

Open http://localhost:5173. For LAN testing, use the host computer's LAN IP and the same port on both devices. Use only a trusted network for development. The development server serves source files.

```sh
npm test
npm run build
npm start
```

Production serves the built client and WebSocket endpoint from one Node process. The default port is 5173 and the PORT environment variable overrides it. A Dockerfile and Render blueprint are included. The Docker image listens on 8080.

## Hosting and multiplayer

- On the included Node host, the client discovers /api/transport and connects to /live. The server ticks at 60 Hz and broadcasts snapshots at 20 Hz. Clients submit controls. A single process holds all rooms in memory. Configure TLS and WebSocket upgrades for internet deployment and keep all players in the same process.
- The public AeroBrawl link uses a host-run simulation. It tries a direct WebRTC connection first and falls back to an HTTPS relay for guests unable to connect directly. The relay stores room state, pilot callsigns and latest control inputs in temporary database rows. Inactive rows expire from matchmaking within 17 seconds and are cleaned up when new rooms are created. The relay is slower than direct play. Keep the host tab active.
- On static hosting, serve dist at the domain root over HTTPS. The static build uses PeerJS signaling and WebRTC data channels. The host's browser runs the match. Peers may expose their network addresses to each other. Share codes only with trusted players. The host must keep the tab open and active. Networks that block direct connectivity or the signaling service may fail to join. Use the Node host for those networks.
- Career history, settings, and equipment live in local browser storage. There are no cloud accounts, payment processing, persistent servers, ranked matchmaking or anti-cheat guarantees.

## Simulation and rendering

The shared simulation uses SI units and a fixed 1/60 second step. Air density decreases with altitude. Thrust, drag, wing area, lift limits, mass and gravity influence speed and climb. Weapons include projectile travel, lead assistance, cooldowns, gravity, lock-on and blast falloff. Flight stabilization, limits, hit volumes and assisted steering are tuned for arcade play. It is not a validated aircraft or weapons simulator.

The six seeded terrain variants use ridged noise, thermal erosion, carved channels and flattened landing zones. Collision height is sampled from the same triangle grid as the visible terrain. In WebGL 2, a procedural radiance cubemap lights metal and glass, and custom shaders handle sky scattering, cloud ray marching, ocean highlights, grading and radial motion blur. Ground bounce is approximated with hemispheric lighting. The renderer uses local shadows on the aircraft and surrounds. Aircraft models, clouds and terrain are generated in code. Menu images are generated artwork and are not gameplay screenshots.

## Source guide

- shared/world.js contains the airframe catalog, kits, maps and seeded terrain.
- shared/sim.js owns flight, combat, AI, supplies and objectives.
- shared/room.js and server.mjs manage the room lifecycle and networking.
- src/network.ts and src/relay.ts handle connections. edge/ and drizzle/ provide the optional hosted relay and its schema.
- src/parts.ts, src/view.ts, src/sky.ts and src/software.ts build and render the world.
- src/main.ts, src/menu.ts, src/audio.ts and src/hud.ts handle the player experience.
- tests covers procedural terrain, aircraft, takeoff, landing, combat, mission outcomes and a two-client WebSocket session and HTTPS relay ownership.

Third-party notices are in [public/third-party-notices.txt](public/third-party-notices.txt).
