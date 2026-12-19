# Grapple Scrapper

An original arcade action-platformer by Hullander Games. Cross floating junkyards with a magnet grapple arm, and jump to dodge mech fire.

## Play

```bash
npm install
npm run dev
```

## Controls

- Keyboard: Arrows / WASD move and aim, Space / C jump, Z / J grapple, X / K fire, Down + Grapple or release to detach, P / Esc pause, M mute. Up and W aim the grapple and do not jump.
- Gamepad: stick or D-pad aim, A jump, LB / RB / B / Y grapple, X / RT fire, Start pause
- Touch: on-screen stick, JUMP, GRAPPLE, and FIRE

## Scripts

- `npm run build` — typecheck and production build
- `npm test` — grapple physics tests

## GitHub Pages

The production build uses relative asset paths, so `dist/` can be served from a project subpath such as `https://hullander28.github.io/grapple-scrapper/`. Publish the contents of `dist/` and keep the trailing slash on the site URL.
