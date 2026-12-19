# Grapple Scrapper

An original arcade action-platformer by Hullander Games. Cross floating junkyards, the molten foundry, and the Sky Dreadnought with a magnet grapple arm, then jump or crouch to dodge mech fire.

## Play

```bash
npm install
npm run dev
```

## Controls

- Keyboard: Arrows / WASD move and aim, Down / S / V crouch, Space / C jump, Z / J grapple, X / K fire, Down + Grapple or release to detach, P / Esc pause, M mute. Up and W aim the grapple and do not jump. Crouch lowers the hurtbox so mid-height shots pass overhead.
- Gamepad: stick or D-pad aim, D-pad Down or LT crouch, A jump, LB / RB / B / Y grapple, X / RT fire, Start pause
- Touch: on-screen stick, JUMP, CROUCH, GRAPPLE, and FIRE. Phone menus use tappable BACK, RETRY, and TITLE buttons.
- CONTROLS on the title screen and pause menu remaps keys and controller buttons, and lets you drag, resize, and fade the touch layout. Settings save in the browser.

## Scripts

- `npm run build` — typecheck and production build
- `npm test` — grapple, jump, crouch, run animation, enemy animation, juice, layout, save progress, checkpoints, grapple tricks, Stage 4, Stage 5, shop superpowers, Boss Rush, Hard Mode, PWA files, combo ranks, endless mode, audio volumes, and control remap tests

## GitHub Pages

The production build uses relative asset paths, so `dist/` can be served from a project subpath such as `https://hullander28.github.io/grapple-scrapper/`. Publish the contents of `dist/` and keep the trailing slash on the site URL. The same build is an installable full-screen PWA with a relative manifest and service worker.
