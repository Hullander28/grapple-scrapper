export interface MenuRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface HintLabels {
  left: string;
  right: string;
  up: string;
  down: string;
  jump: string;
  grapple: string;
  fire: string;
  pause: string;
}

export const STAGE_SELECT_BACK: MenuRect = { x: 490, y: 532, w: 300, h: 64 };
export const STAGE_SELECT_RESET: MenuRect = { x: 490, y: 608, w: 300, h: 56 };
export const CLEAR_SHOP: MenuRect = { x: 490, y: 528, w: 300, h: 64 };
export const GAMEOVER_RETRY: MenuRect = { x: 490, y: 448, w: 300, h: 64 };
export const GAMEOVER_TITLE: MenuRect = { x: 490, y: 528, w: 300, h: 64 };
export const VICTORY_TITLE: MenuRect = { x: 660, y: 600, w: 280, h: 64 };
export const VICTORY_SELECT: MenuRect = { x: 340, y: 600, w: 280, h: 64 };
export const TITLE_HARD: MenuRect = { x: 980, y: 268, w: 250, h: 48 };
export const TITLE_BOSS_RUSH: MenuRect = { x: 50, y: 268, w: 250, h: 48 };
export const SELECT_HARD: MenuRect = { x: 990, y: 228, w: 250, h: 44 };
export const SHOP_CONTINUE: MenuRect = { x: 490, y: 532, w: 300, h: 64 };
export const AUDIO_BACK: MenuRect = { x: 490, y: 512, w: 300, h: 64 };
export const AUDIO_SOUND: MenuRect = { x: 490, y: 432, w: 300, h: 64 };

export const PAUSE_BUTTONS: { id: string; label: string; rect: MenuRect }[] = [
  { id: "resume", label: "RESUME", rect: { x: 470, y: 214, w: 340, h: 46 } },
  { id: "restart", label: "RESTART STAGE", rect: { x: 470, y: 268, w: 340, h: 46 } },
  { id: "controls", label: "CONTROLS", rect: { x: 470, y: 322, w: 340, h: 46 } },
  { id: "audio", label: "AUDIO", rect: { x: 470, y: 376, w: 340, h: 46 } },
  { id: "mute", label: "SOUND", rect: { x: 470, y: 430, w: 340, h: 46 } },
  { id: "touch", label: "TOUCH CONTROLS", rect: { x: 470, y: 484, w: 340, h: 46 } },
  { id: "title", label: "TITLE", rect: { x: 470, y: 538, w: 340, h: 46 } },
];

const LANDSCAPE_PAUSE: { id: string; label: string; rect: MenuRect }[] = [
  { id: "resume", label: "RESUME", rect: { x: 250, y: 118, w: 370, h: 78 } },
  { id: "restart", label: "RESTART STAGE", rect: { x: 660, y: 118, w: 370, h: 78 } },
  { id: "controls", label: "CONTROLS", rect: { x: 250, y: 214, w: 370, h: 78 } },
  { id: "audio", label: "AUDIO", rect: { x: 660, y: 214, w: 370, h: 78 } },
  { id: "mute", label: "SOUND", rect: { x: 250, y: 310, w: 370, h: 78 } },
  { id: "touch", label: "TOUCH CONTROLS", rect: { x: 660, y: 310, w: 370, h: 78 } },
  { id: "title", label: "TITLE", rect: { x: 455, y: 406, w: 370, h: 78 } },
];

export const TITLE_LANDSCAPE: { id: string; label: string; rect: MenuRect }[] = [
  { id: "play", label: "PLAY", rect: { x: 250, y: 268, w: 370, h: 78 } },
  { id: "select", label: "STAGE SELECT", rect: { x: 660, y: 268, w: 370, h: 78 } },
  { id: "endless", label: "ENDLESS MODE", rect: { x: 250, y: 362, w: 370, h: 78 } },
  { id: "bossrush", label: "BOSS RUSH", rect: { x: 660, y: 362, w: 370, h: 78 } },
  { id: "controls", label: "CONTROLS", rect: { x: 250, y: 456, w: 370, h: 78 } },
  { id: "audio", label: "AUDIO", rect: { x: 660, y: 456, w: 370, h: 78 } },
  { id: "hard", label: "NORMAL MODE", rect: { x: 250, y: 550, w: 370, h: 78 } },
  { id: "mute", label: "SOUND: ON", rect: { x: 660, y: 550, w: 370, h: 78 } },
];

export const STAGE_SELECT_BACK_LANDSCAPE: MenuRect = { x: 300, y: 500, w: 320, h: 78 };
export const STAGE_SELECT_RESET_LANDSCAPE: MenuRect = { x: 660, y: 500, w: 320, h: 78 };
export const SELECT_HARD_LANDSCAPE: MenuRect = { x: 490, y: 196, w: 300, h: 64 };
export const CLEAR_SHOP_LANDSCAPE: MenuRect = { x: 440, y: 500, w: 400, h: 84 };
export const GAMEOVER_RETRY_LANDSCAPE: MenuRect = { x: 250, y: 470, w: 370, h: 84 };
export const GAMEOVER_TITLE_LANDSCAPE: MenuRect = { x: 660, y: 470, w: 370, h: 84 };
export const VICTORY_SELECT_LANDSCAPE: MenuRect = { x: 250, y: 612, w: 370, h: 84 };
export const VICTORY_TITLE_LANDSCAPE: MenuRect = { x: 660, y: 612, w: 370, h: 84 };
export const SHOP_CONTINUE_LANDSCAPE: MenuRect = { x: 440, y: 548, w: 400, h: 84 };
export const SHOP_HINT_LANDSCAPE_Y = 662;
export const AUDIO_SOUND_LANDSCAPE: MenuRect = { x: 250, y: 500, w: 370, h: 80 };
export const AUDIO_BACK_LANDSCAPE: MenuRect = { x: 660, y: 500, w: 370, h: 80 };

export function pauseButtons(landscape: boolean): { id: string; label: string; rect: MenuRect }[] {
  return landscape ? LANDSCAPE_PAUSE : PAUSE_BUTTONS;
}

export function menuRect(desktop: MenuRect, landscape: MenuRect, compact: boolean): MenuRect {
  return compact ? landscape : desktop;
}

export function stageSelectBackRect(landscape: boolean): MenuRect {
  return landscape ? STAGE_SELECT_BACK_LANDSCAPE : STAGE_SELECT_BACK;
}

export function stageSelectResetRect(landscape: boolean): MenuRect {
  return landscape ? STAGE_SELECT_RESET_LANDSCAPE : STAGE_SELECT_RESET;
}

export function stageCardRectFor(index: number, landscape: boolean): MenuRect {
  if (!landscape) return stageCardRect(index);
  return { x: 36 + index * 242, y: 292, w: 226, h: 188 };
}

export function hitRect(x: number, y: number, rect: MenuRect): boolean {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

export function stageSelectBackHit(x: number, y: number, landscape = false): boolean {
  return hitRect(x, y, stageSelectBackRect(landscape));
}

export function stageCardRect(index: number): MenuRect {
  return { x: 28 + index * 248, y: 338, w: 232, h: 168 };
}

export function stageSelectAt(x: number, y: number, count = 5, landscape = false): number | null {
  for (let i = 0; i < count; i++) {
    if (hitRect(x, y, stageCardRectFor(i, landscape))) return i + 1;
  }
  return null;
}

export function shopCardRect(index: number): MenuRect {
  const col = index % 5;
  const row = Math.floor(index / 5);
  return { x: 55 + col * 240, y: 146 + row * 168, w: 220, h: 156 };
}

export function shopItemAt(x: number, y: number, count: number): number | null {
  for (let i = 0; i < count; i++) {
    if (hitRect(x, y, shopCardRect(i))) return i;
  }
  return null;
}

export function pauseActionAt(x: number, y: number, landscape = false): string | null {
  return pauseButtons(landscape).find((button) => hitRect(x, y, button.rect))?.id ?? null;
}

export function titleLandscapeAction(x: number, y: number): string | null {
  return TITLE_LANDSCAPE.find((button) => hitRect(x, y, button.rect))?.id ?? null;
}

export function keyboardGameplayHint(labels: HintLabels): string {
  return `${labels.jump} JUMP  ·  ${labels.down} CROUCH UNDER SHOTS  ·  ${labels.grapple} SWING  ·  ${labels.up} REEL`;
}

export function keyboardTitleHint(labels: HintLabels): string {
  return `${labels.left}/${labels.right} MOVE   ${labels.up} AIM   ${labels.down} CROUCH   ${labels.jump} JUMP   ${labels.grapple} GRAPPLE   ${labels.fire} FIRE`;
}

export function keyboardPauseHint(labels: HintLabels): string {
  return `${labels.jump} JUMP   ${labels.down} CROUCH   ${labels.grapple} GRAPPLE   ${labels.fire} FIRE   ${labels.pause} PAUSE`;
}

export function menuHint(screen: string, touchUi: boolean, labels: HintLabels, resetArmed = false): string | null {
  if (touchUi) {
    if (screen === "title") return "TAP A BUTTON";
    if (screen === "select") return resetArmed ? "TAP AGAIN TO WIPE PROGRESS" : "TAP A STAGE";
    if (screen === "shop") return "TAP AN UPGRADE";
    if (screen === "audio") return "DRAG A SLIDER";
    if (screen === "clear" || screen === "gameover" || screen === "victory" || screen === "pause" || screen === "rushclear") return null;
    if (screen === "play") return null;
    return null;
  }
  if (screen === "title") return keyboardTitleHint(labels);
  if (screen === "select") return resetArmed ? "FIRE OR TAP AGAIN TO WIPE PROGRESS" : "LEFT / RIGHT TO CHOOSE    ENTER TO DEPLOY    ESC BACK";
  if (screen === "pause") return keyboardPauseHint(labels);
  if (screen === "gameover") return "ESC FOR TITLE";
  if (screen === "victory" || screen === "rushclear") return "PRESS ENTER FOR TITLE";
  if (screen === "shop") return "LEFT / RIGHT SELECT    FIRE TO BUY    ENTER TO CONTINUE";
  if (screen === "audio") return "LEFT / RIGHT ADJUST    FIRE MUTES    ENTER BACK";
  if (screen === "clear") return "ENTER FOR SCRAP SHOP";
  if (screen === "play") return keyboardGameplayHint(labels);
  return null;
}

export function hintHasKeyboardKeys(text: string | null): boolean {
  if (!text) return false;
  return /SPACE\/C|ESC|ENTER|P\/ESC|Z\/J|UP\/W|DOWN\/S\/V/.test(text);
}
