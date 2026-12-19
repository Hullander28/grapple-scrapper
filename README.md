# Grapple Scrapper

An original arcade action-platformer by Hullander Games. Cross floating junkyards with a magnet grapple arm — there is no jump button.

## Play

```bash
npm install
npm run dev
```

## Controls

- Keyboard: Arrows / WASD move and aim, Z / J / Space grapple, X / K fire, Down + Grapple or release to detach, P / Esc pause, M mute
- Gamepad: stick or D-pad aim, A / LB grapple, X / B / RB fire, Start pause
- Touch: on-screen stick, GRAPPLE, and FIRE

## Scripts

- `npm run build` — typecheck and production build
- `npm test` — grapple physics tests

## GitHub Pages

The production build uses relative asset paths, so `dist/` can be served from a project subpath such as `https://hullander28.github.io/grapple-scrapper/`. Publish the contents of `dist/` and keep the trailing slash on the site URL.
