import { loadAssets, type GameAssets } from "./assets";
import { AudioBus } from "./audio";
import { ControlsUi } from "./controlsUi";
import { checkpointReached, respawnAtCheckpoint } from "./checkpoint";
import { canStand, CROUCH_H, STAND_H, STAND_W, standingShotY } from "./crouch";
import { gameplayTouchVisible } from "./layout";
import {
  bossPulse,
  bossTelegraph,
  fireRecoil,
  hoverPose,
  shouldPlantDust,
  stepWalk,
  walkPose,
} from "./enemyAnim";
import {
  decayShake,
  hitFlashStrength,
  scrapDebris,
  sparkBurst,
  stepDebris,
  type DebrisBit,
} from "./juice";
import {
  advanceRunDistance,
  isPlantFrame,
  isRunMoving,
  runFrameIndex,
  selectHeroPose,
} from "./run";
import { Input, type InputState } from "./input";
import { STAGES, type StageDef } from "./levels";
import {
  aimVector,
  canMountLedge,
  findGrappleTarget,
  isOverheadLatch,
  launchFromSwing,
  overlaps,
  reelRope,
  stepHorizontalPull,
  stepPendulum,
  type GrappleAnchor,
  type Rect,
} from "./physics";
import {
  canConsumeJump,
  consumeJump,
  createJumpMemory,
  cutJump,
  JUMP_SPEED,
  tickJumpMemory,
  type JumpMemory,
} from "./jump";
import {
  addScore,
  canSelectStage,
  hasProgress,
  loadSave,
  markStageBeaten,
  maxHealth,
  reelSpeed,
  resetProgress,
  tetherRange,
  UPGRADE_COSTS,
  writeSave,
  type SaveData,
  type UpgradeId,
} from "./save";
import {
  BARREL_DAMAGE,
  BARREL_SCRAP,
  barrelBlastHits,
  flingBarrel,
  KICK_DAMAGE,
  KICK_WINDOW,
  kickKnockback,
  nearestMagnetBolt,
  pullBolt,
  swingKickReady,
} from "./tricks";

const VIEW_W = 1280;
const VIEW_H = 720;
const DT = 1 / 60;

type Screen = "title" | "select" | "play" | "pause" | "shop" | "gameover" | "victory" | "controls";
type GrappleMode = "idle" | "flying" | "swing" | "pull" | "retract";

interface Player {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: number;
  onGround: boolean;
  hp: number;
  invuln: number;
  fireFlash: number;
  hurtFlash: number;
  holdingScrap: boolean;
  crouching: boolean;
}

interface Enemy {
  kind: "scout" | "riot" | "hover";
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  hp: number;
  shielded: boolean;
  facing: number;
  cooldown: number;
  flash: number;
  alive: boolean;
  homeX: number;
  phase: number;
  walk: number;
  recoil: number;
}

interface Shot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  friendly: boolean;
  damage: number;
  life: number;
  heavy?: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
}

interface Floater {
  x: number;
  y: number;
  life: number;
  kind: "burst" | "shield" | "bolt";
  vx: number;
  vy: number;
  rot: number;
}

interface Boss {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  plates: number;
  flash: number;
  cooldown: number;
  phase: number;
  alive: boolean;
  telegraph: number;
  recoil: number;
  slamCd: number;
  slamWarn: number;
}

interface Barrel {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  held: boolean;
  flung: boolean;
  alive: boolean;
}

interface Crusher {
  x: number;
  y: number;
  w: number;
  h: number;
  baseY: number;
  travel: number;
  t: number;
}

const SHOP_ITEMS: { id: UpgradeId; name: string; blurb: string }[] = [
  { id: "tether", name: "LONGER TETHER", blurb: "Farther hooks" },
  { id: "reel", name: "RAPID REEL", blurb: "Faster climb" },
  { id: "plasma", name: "HEAVY PLASMA", blurb: "Bigger hits" },
  { id: "spread", name: "SPREAD SHOT", blurb: "Three-way fire" },
  { id: "armor", name: "REINFORCED HULL", blurb: "+2 health pips" },
  { id: "overcharge", name: "MAGNET OVERCHARGE", blurb: "Stronger rip" },
  { id: "repair", name: "HULL REPAIR", blurb: "Full repair" },
];

export class Game {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private assets!: GameAssets;
  private input = new Input();
  private controlsUi: ControlsUi;
  private controlsFrom: "title" | "pause" = "title";
  private audio = new AudioBus();
  private save: SaveData = loadSave();
  private screen: Screen = "title";
  private menuIndex = 0;
  private stage!: StageDef;
  private player!: Player;
  private enemies: Enemy[] = [];
  private shots: Shot[] = [];
  private particles: Particle[] = [];
  private debris: DebrisBit[] = [];
  private flashCanvas = document.createElement("canvas");
  private floaters: Floater[] = [];
  private crushers: Crusher[] = [];
  private pickups: { x: number; y: number; taken: boolean; secret?: boolean; pulling?: boolean }[] = [];
  private barrels: Barrel[] = [];
  private checkpointsHit = new Set<number>();
  private checkpoint = { x: 90, y: 560 };
  private checkpointPop = 0;
  private kickTimer = 0;
  private kickFlash = 0;
  private resetArmed = false;
  private holdingBarrel = -1;
  private boss: Boss | null = null;
  private camera = { x: 0, y: 0 };
  private shake = 0;
  private hintTimer = 0;
  private latchGrace = 0;
  private jumpMemory: JumpMemory = createJumpMemory();
  private runDistance = 0;
  private runFrame = 0;
  private prevFeet = 0;
  private departPlat: Rect | null = null;
  private shopFromStage = 1;
  private shopIndex = 0;
  private shopNote = "";
  private healthAtShop = 4;
  private grappleMode: GrappleMode = "idle";
  private claw = { x: 0, y: 0, tx: 0, ty: 0 };
  private rope = 0;
  private latch: GrappleAnchor | null = null;
  private anchors: GrappleAnchor[] = [];
  private time = 0;
  private acc = 0;
  private last = 0;
  private running = false;
  private touchRoot: HTMLElement;
  showTouch = false;

  constructor(canvas: HTMLCanvasElement, touchRoot: HTMLElement, controlsRoot: HTMLElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unsupported");
    this.ctx = ctx;
    this.touchRoot = touchRoot;
    this.controlsUi = new ControlsUi(controlsRoot, touchRoot);
    this.input.setControls(this.controlsUi.current());
    this.controlsUi.onListen = (listening) => {
      if (!listening) {
        this.input.cancelCapture();
        return;
      }
      this.input.beginCapture((kind, value) => {
        if (kind === "key") this.controlsUi.captureKey(String(value));
        else this.controlsUi.capturePad(Number(value));
      });
    };
    this.input.bindTouch(touchRoot);
    this.detectTouch();
    canvas.addEventListener("pointerdown", (e) => this.onPointer(e));
    this.bindAudioLifecycle();
  }

  async start(): Promise<void> {
    this.assets = await loadAssets();
    this.audio.setMuted(this.save.muted);
    this.applyTouchVisibility();
    this.running = true;
    this.last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      const frame = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.acc += frame;
      while (this.acc >= DT) {
        const input = this.input.poll();
        this.update(input, DT);
        this.acc -= DT;
      }
      this.applyTouchVisibility();
      this.draw();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    this.exposeDebug();
  }

  private detectTouch(): void {
    const coarse = window.matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0;
    this.showTouch = this.save.touchControls ?? coarse;
  }

  private applyTouchVisibility(): void {
    const preview = this.controlsUi.touchTabOpen();
    this.touchRoot.hidden = !gameplayTouchVisible(this.screen, this.showTouch, preview);
    this.touchRoot.classList.toggle("editing", preview);
    this.input.editingTouch = preview;
    if (!this.controlsUi.isOpen()) this.controlsUi.applyLayout(this.controlsUi.current());
  }

  private async unlockAudio(): Promise<void> {
    await this.audio.unlock();
  }

  private bindAudioLifecycle(): void {
    const hide = () => this.audio.leave("hidden");
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) hide();
      else this.resumeAudioIfAllowed();
    });
    window.addEventListener("pagehide", () => this.audio.leave("pagehide"));
    window.addEventListener("beforeunload", () => this.audio.leave("beforeunload"));
    window.addEventListener("blur", () => this.audio.leave("blur"));
    window.addEventListener("freeze", () => this.audio.leave("freeze"));
    window.addEventListener("focus", () => this.resumeAudioIfAllowed());
    window.addEventListener("pageshow", () => this.resumeAudioIfAllowed());
  }

  private resumeAudioIfAllowed(): void {
    if (document.hidden || this.save.muted) return;
    if (this.screen === "pause" || this.screen === "title" || this.screen === "select" || this.screen === "shop" || this.screen === "controls" || this.screen === "gameover" || this.screen === "victory") {
      this.audio.setHeld(true);
      return;
    }
    this.audio.setHeld(false);
    void this.audio.unlock();
  }

  private goTitle(): void {
    this.screen = "title";
    this.audio.leave("title");
  }

  private onPointer(e: PointerEvent): void {
    void this.unlockAudio();
    const rect = this.canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * VIEW_W;
    const y = ((e.clientY - rect.top) / rect.height) * VIEW_H;
    if (this.screen === "controls") {
      return;
    } else if (this.screen === "title") {
      if (y > 372 && y < 428) this.beginFromTitle();
      else if (y > 430 && y < 486) this.screen = "select";
      else if (y > 488 && y < 544) this.openControls("title");
      else if (y > 546 && y < 602) this.toggleMute();
    } else if (this.screen === "select") {
      if (y > 600 && y < 656 && x > 440 && x < 840) {
        this.confirmReset();
        return;
      }
      if (y > 320 && y < 520) {
        const stage = Math.floor((x - 180) / 320) + 1;
        if (canSelectStage(this.save, stage)) this.startStage(stage);
      }
    } else if (this.screen === "shop") {
      if (y > 620) this.leaveShop();
      else {
        const idx = Math.floor((x - 70) / 165);
        if (idx >= 0 && idx < SHOP_ITEMS.length) {
          this.shopIndex = idx;
          this.buySelected();
        }
      }
    } else if (this.screen === "pause") {
      if (y > 246 && y < 294) {
        this.screen = "play";
        this.audio.setHeld(false);
        void this.audio.unlock();
      }
      else if (y > 294 && y < 342) this.startStage(this.stage.id);
      else if (y > 342 && y < 390) this.openControls("pause");
      else if (y > 390 && y < 438) this.toggleMute();
      else if (y > 438 && y < 486) this.toggleTouch();
      else if (y > 486 && y < 534) this.goTitle();
    } else if (this.screen === "gameover") {
      if (y > 400 && y < 460) this.respawn();
      else this.goTitle();
    } else if (this.screen === "victory") {
      this.goTitle();
    }
  }

  private toggleMute(): void {
    this.save.muted = !this.save.muted;
    this.audio.setMuted(this.save.muted);
    writeSave(this.save);
    if (!this.save.muted) this.resumeAudioIfAllowed();
    this.audio.ui();
  }

  private toggleTouch(): void {
    this.showTouch = !this.showTouch;
    this.save.touchControls = this.showTouch;
    writeSave(this.save);
    this.applyTouchVisibility();
  }

  private beginFromTitle(): void {
    this.audio.ui();
    this.startStage(Math.min(this.save.unlockedStage, 3));
  }

  private confirmReset(): void {
    if (!this.resetArmed) {
      this.resetArmed = true;
      this.audio.ui();
      return;
    }
    this.save = resetProgress(this.save);
    writeSave(this.save);
    this.resetArmed = false;
    this.audio.ui();
  }

  private openControls(from: "title" | "pause"): void {
    this.controlsFrom = from;
    this.screen = "controls";
    this.audio.setHeld(true);
    this.controlsUi.open(() => {
      this.input.setControls(this.controlsUi.current());
      this.input.cancelCapture();
      this.screen = from;
      this.applyTouchVisibility();
    });
    this.applyTouchVisibility();
    this.audio.ui();
  }

  startStage(id: number): void {
    const stage = STAGES[id - 1];
    this.stage = stage;
    this.screen = "play";
    this.jumpMemory = createJumpMemory();
    this.runDistance = 0;
    this.runFrame = 0;
    this.audio.setHeld(false);
    void this.audio.unlock();
    this.player = {
      x: stage.startX,
      y: stage.startY,
      vx: 0,
      vy: 0,
      w: STAND_W,
      h: STAND_H,
      facing: 1,
      onGround: true,
      hp: maxHealth(this.save),
      invuln: 0,
      fireFlash: 0,
      hurtFlash: 0,
      holdingScrap: false,
      crouching: false,
    };
    this.checkpoint = { x: stage.startX, y: stage.startY };
    this.checkpointsHit = new Set();
    this.enemies = stage.enemies.map((e) => this.spawnEnemy(e.kind, e.x, e.y));
    this.pickups = stage.pickups.map((p) => ({ ...p, taken: false }));
    this.barrels = stage.barrels.map((b) => ({ x: b.x, y: b.y - 36, w: 28, h: 36, vx: 0, vy: 0, held: false, flung: false, alive: true }));
    this.holdingBarrel = -1;
    this.kickTimer = 0;
    this.kickFlash = 0;
    this.checkpointPop = 0;
    this.crushers = stage.hazards
      .filter((h) => h.kind === "crusher")
      .map((h) => ({ x: h.x, y: h.y, w: h.w, h: h.h, baseY: h.y, travel: h.travel ?? 140, t: Math.random() * 4 }));
    this.shots = [];
    this.particles = [];
    this.debris = [];
    this.floaters = [];
    this.grappleMode = "idle";
    this.latch = null;
    this.hintTimer = id === 1 ? 7 : 3.5;
    this.boss = stage.boss
      ? { x: 5480, y: 650, w: 176, h: 210, hp: 28, maxHp: 28, plates: 3, flash: 0, cooldown: 1.2, phase: 1, alive: true, telegraph: 0, recoil: 0, slamCd: 2.4, slamWarn: 0 }
      : null;
    this.rebuildAnchors();
    this.camera.x = 0;
    this.camera.y = Math.max(0, stage.height - VIEW_H);
    this.audio.setTheme(stage.boss ? "boss" : "stage");
    this.menuIndex = 0;
  }

  private spawnEnemy(kind: Enemy["kind"], x: number, y: number): Enemy {
    const size = kind === "scout" ? { w: 58, h: 64 } : kind === "riot" ? { w: 78, h: 92 } : { w: 70, h: 96 };
    return {
      kind,
      x,
      y: kind === "hover" ? y : y - size.h,
      w: size.w,
      h: size.h,
      vx: kind === "hover" ? 40 : 36,
      hp: kind === "scout" ? 2 : kind === "riot" ? 4 : 3,
      shielded: kind === "riot",
      facing: -1,
      cooldown: 1 + Math.random(),
      flash: 0,
      alive: true,
      homeX: x,
      phase: Math.random() * Math.PI * 2,
      walk: Math.random() * Math.PI,
      recoil: 0,
    };
  }

  private rebuildAnchors(): void {
    const anchors: GrappleAnchor[] = [];
    this.stage.hooks.forEach((h, i) => anchors.push({ id: `hook-${i}`, x: h.x, y: h.y + 36, kind: "hook" }));
    this.stage.platforms.forEach((p, i) => {
      anchors.push({ id: `girder-${i}`, x: p.x + p.w * 0.5, y: p.y + 6, kind: "girder" });
      anchors.push({ id: `wall-l-${i}`, x: p.x + 8, y: p.y + 18, kind: "wall" });
      anchors.push({ id: `wall-r-${i}`, x: p.x + p.w - 8, y: p.y + 18, kind: "wall" });
    });
    for (const enemy of this.enemies) {
      if (enemy.alive && enemy.shielded) {
        anchors.push({ id: `enemy-${enemy.homeX}`, x: enemy.x + enemy.w * 0.2, y: enemy.y + enemy.h * 0.45, kind: "enemy" });
      }
    }
    for (const barrel of this.barrels) {
      if (barrel.alive && !barrel.held) {
        anchors.push({ id: `barrel-${barrel.x}`, x: barrel.x + barrel.w / 2, y: barrel.y + 8, kind: "barrel" });
      }
    }
    if (this.boss?.alive && this.boss.plates > 0) {
      for (let i = 0; i < this.boss.plates; i++) {
        anchors.push({
          id: `plate-${i}`,
          x: this.boss.x + 36 + i * 42,
          y: this.boss.y + 78,
          kind: "plate",
        });
      }
    }
    this.anchors = anchors;
  }

  private update(input: InputState, dt: number): void {
    this.time += dt;
    if (input.anyPressed) void this.unlockAudio();
    if (input.mutePressed) this.toggleMute();

    if (this.screen === "controls") {
      this.audio.setHeld(true);
      if (!this.input.capturing && input.pausePressed) this.controlsUi.close(false);
      return;
    }
    if (this.screen === "title") {
      this.audio.setTheme("title");
      this.audio.setHeld(true);
      if (input.confirmPressed || input.firePressed || input.jumpPressed) {
        void this.unlockAudio();
        this.beginFromTitle();
      }
      return;
    }
    if (this.screen === "select") {
      this.audio.setHeld(true);
      if (input.left && this.menuIndex > 0) this.menuIndex--;
      if (input.right && this.menuIndex < 2) this.menuIndex++;
      if (input.confirmPressed) {
        const id = this.menuIndex + 1;
        if (canSelectStage(this.save, id)) this.startStage(id);
      }
      if (input.firePressed) this.confirmReset();
      if (input.pausePressed) {
        this.resetArmed = false;
        this.goTitle();
      }
      return;
    }
    if (this.screen === "pause") {
      this.audio.setHeld(true);
      if (input.pausePressed || input.confirmPressed) {
        this.screen = "play";
        this.audio.setHeld(false);
        void this.audio.unlock();
      }
      return;
    }
    if (this.screen === "shop") {
      this.audio.setTheme("shop");
      if (input.left) this.shopIndex = (this.shopIndex + SHOP_ITEMS.length - 1) % SHOP_ITEMS.length;
      if (input.right) this.shopIndex = (this.shopIndex + 1) % SHOP_ITEMS.length;
      if (input.firePressed || input.grapplePressed) this.buySelected();
      if (input.confirmPressed && !input.firePressed) this.leaveShop();
      if (input.pausePressed) this.leaveShop();
      return;
    }
    if (this.screen === "gameover") {
      this.audio.setHeld(true);
      if (input.confirmPressed) this.respawn();
      if (input.pausePressed) this.goTitle();
      return;
    }
    if (this.screen === "victory") {
      this.audio.setHeld(true);
      if (input.confirmPressed || input.pausePressed) this.goTitle();
      return;
    }

    if (input.pausePressed) {
      this.screen = "pause";
      this.audio.leave("pause");
      return;
    }

    this.updatePlay(input, dt);
  }

  private updatePlay(input: InputState, dt: number): void {
    const p = this.player;
    this.prevFeet = p.y + p.h;
    this.hintTimer = Math.max(0, this.hintTimer - dt);
    this.latchGrace = Math.max(0, this.latchGrace - dt);
    this.checkpointPop = Math.max(0, this.checkpointPop - dt);
    this.kickTimer = Math.max(0, this.kickTimer - dt);
    this.kickFlash = Math.max(0, this.kickFlash - dt);
    p.invuln = Math.max(0, p.invuln - dt);
    p.fireFlash = Math.max(0, p.fireFlash - dt);
    p.hurtFlash = Math.max(0, p.hurtFlash - dt);
    this.shake = decayShake(this.shake, dt);

    if (input.left) p.facing = -1;
    if (input.right) p.facing = 1;

    const latched = this.grappleMode === "swing" || this.grappleMode === "pull";
    this.updateCrouch(input);
    this.jumpMemory = tickJumpMemory(this.jumpMemory, p.onGround, input.jumpPressed, dt);
    if (canConsumeJump(this.jumpMemory, latched)) this.performJump();
    if (latched && (input.down && input.grapplePressed || !input.grapple)) {
      this.releaseGrapple(true);
    } else if (!latched && input.grapplePressed && this.grappleMode === "idle") {
      this.setCrouch(false);
      this.fireGrapple(input);
    }

    const beforeClaw = this.grappleMode;
    if (this.grappleMode === "flying" || this.grappleMode === "retract") this.updateClaw(dt);
    const justLatched = beforeClaw === "flying" && (this.grappleMode === "swing" || this.grappleMode === "pull");
    if (justLatched) {
      // Keep the latch pose for this frame so the starting platform cannot instantly remount.
    } else if (this.grappleMode === "swing") this.updateSwing(input, dt);
    else if (this.grappleMode === "pull") this.updatePull(input, dt);
    else this.updateFreeMove(input, dt);

    if (input.firePressed) this.tryFire();
    this.updateKick();
    this.updateBarrels(dt);
    this.updateMagnet(dt);
    this.updateRun(dt);

    this.updateEnemies(dt);
    this.updateBoss(dt);
    this.updateShots(dt);
    this.updateCrushers(dt);
    this.updatePickups();
    this.updateCheckpoints();
    this.updateParticles(dt);
    this.followCamera();
    this.rebuildAnchors();

    if (p.y > this.stage.height + 40) this.killPlayer();
    if (p.hp <= 0) this.screen = "gameover";

    if (this.boss && !this.boss.alive && p.x > this.stage.exitX - 40) this.clearStage();
    else if (!this.stage.boss && p.x > this.stage.exitX) this.clearStage();
  }

  private fireGrapple(input: InputState): void {
    const p = this.player;
    const aim = aimVector(input.left, input.right, input.up);
    if (!input.left && !input.right && !input.up) {
      aim.x = 0;
      aim.y = -1;
    }
    const origin = { x: p.x + p.w / 2, y: p.y + 24 };
    const target = findGrappleTarget(origin, aim, this.anchors, tetherRange(this.save));
    const range = tetherRange(this.save);
    this.claw.x = origin.x;
    this.claw.y = origin.y;
    if (target) {
      this.claw.tx = target.x;
      this.claw.ty = target.y;
      this.latch = target;
    } else {
      this.claw.tx = origin.x + aim.x * range;
      this.claw.ty = origin.y + aim.y * range;
      this.latch = null;
    }
    this.grappleMode = "flying";
    this.audio.magnetFire();
    this.beginMagnet(origin);
  }

  private updateClaw(dt: number): void {
    const speed = 1600;
    const dx = this.claw.tx - this.claw.x;
    const dy = this.claw.ty - this.claw.y;
    const dist = Math.hypot(dx, dy);
    if (this.grappleMode === "flying") {
      if (dist < 18) {
        if (this.latch) this.latchOn();
        else this.grappleMode = "retract";
        return;
      }
      this.claw.x += (dx / dist) * speed * dt;
      this.claw.y += (dy / dist) * speed * dt;
      this.beginMagnet({ x: this.claw.x, y: this.claw.y });
      if (!this.input.state.grapple) this.grappleMode = "retract";
    } else {
      const p = this.player;
      const hx = p.x + p.w / 2;
      const hy = p.y + 24;
      const rx = hx - this.claw.x;
      const ry = hy - this.claw.y;
      const rd = Math.hypot(rx, ry);
      if (rd < 16) {
        this.grappleMode = "idle";
        this.latch = null;
        return;
      }
      this.claw.x += (rx / rd) * speed * dt;
      this.claw.y += (ry / rd) * speed * dt;
    }
  }

  private latchOn(): void {
    if (!this.latch) return;
    const p = this.player;
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h * 0.45;
    this.rope = Math.max(48, Math.hypot(this.latch.x - cx, this.latch.y - cy));
    this.claw.x = this.latch.x;
    this.claw.y = this.latch.y;
    this.audio.magnetLatch();
    this.latchGrace = 0.38;
    this.burst(this.latch.x, this.latch.y, "#7af6ff", 8);
    this.sparks(this.latch.x, this.latch.y, "#ffffff", 10, 220);
    this.sparks(this.latch.x, this.latch.y, "#7af6ff", 12, 260);

    if (this.latch.kind === "enemy") {
      this.ripEnemy(this.latch);
      return;
    }
    if (this.latch.kind === "plate") {
      this.ripPlate();
      return;
    }
    if (this.latch.kind === "barrel") {
      this.grabBarrel(this.latch);
      return;
    }

    p.onGround = false;
    this.departPlat = this.stage.platforms.find((plat) =>
      p.x + p.w > plat.x && p.x < plat.x + plat.w && Math.abs(p.y + p.h - plat.y) < 8,
    ) ?? null;
    if (isOverheadLatch(cy, this.latch.y)) this.grappleMode = "swing";
    else this.grappleMode = "pull";
  }

  private ripEnemy(anchor: GrappleAnchor): void {
    const enemy = this.enemies.find((e) => e.alive && e.shielded && Math.abs(e.x + e.w * 0.2 - anchor.x) < 50);
    if (enemy) {
      enemy.shielded = false;
      enemy.flash = 0.25;
      enemy.hp = Math.max(1, enemy.hp - (this.save.upgrades.overcharge ? 2 : 1));
      this.player.holdingScrap = true;
      this.player.x -= this.player.facing * 42;
      this.player.vx = -this.player.facing * 240;
      this.player.invuln = Math.max(this.player.invuln, 0.45);
      this.floaters.push({ x: enemy.x, y: enemy.y + 20, life: 0.7, kind: "shield", vx: -180, vy: -220, rot: 0 });
      this.audio.armorRip();
      this.shake = 12;
      this.burst(enemy.x + 10, enemy.y + 30, "#7af6ff", 16);
      this.burst(enemy.x + 10, enemy.y + 30, "#ffbf2e", 10);
      this.sparks(enemy.x + 16, enemy.y + 28, "#ffffff", 14, 280);
      this.debris.push(...scrapDebris(enemy.x + 10, enemy.y + 30, 7));
      this.floaters.push({ x: enemy.x + 8, y: enemy.y - 8, life: 0.38, kind: "burst", vx: 0, vy: 0, rot: 0 });
    }
    this.grappleMode = "retract";
    this.latch = null;
  }

  private ripPlate(): void {
    if (!this.boss || this.boss.plates <= 0) {
      this.grappleMode = "retract";
      return;
    }
    this.boss.plates -= 1;
    this.boss.flash = 0.3;
    this.player.holdingScrap = true;
    this.floaters.push({
      x: this.boss.x + 40,
      y: this.boss.y + 70,
      life: 0.8,
      kind: "shield",
      vx: -240,
      vy: -260,
      rot: 0,
    });
    this.audio.armorRip();
    this.shake = 10;
    this.burst(this.boss.x + 70, this.boss.y + 80, "#7af6ff", 18);
    this.floaters.push({ x: this.boss.x + 40, y: this.boss.y + 20, life: 0.42, kind: "burst", vx: 0, vy: 0, rot: 0 });
    if (this.boss.plates <= 0) this.boss.phase = 2;
    this.grappleMode = "retract";
    this.latch = null;
  }

  private releaseGrapple(launch: boolean): void {
    const p = this.player;
    if (launch && this.grappleMode === "swing") {
      const speed = Math.hypot(p.vx, p.vy);
      if (swingKickReady(speed, 0)) this.kickTimer = KICK_WINDOW;
      const launched = launchFromSwing({
        x: p.x,
        y: p.y,
        vx: p.vx,
        vy: p.vy,
        rope: this.rope,
        anchorX: this.latch?.x ?? p.x,
        anchorY: this.latch?.y ?? p.y,
      });
      p.vx = launched.vx;
      p.vy = launched.vy;
    }
    if (p.holdingScrap && this.grappleMode !== "idle") this.flingScrap();
    this.grappleMode = "idle";
    this.latch = null;
    p.onGround = false;
    this.audio.cableZip();
  }

  private updateSwing(input: InputState, dt: number): void {
    const p = this.player;
    if (!this.latch) return;
    const pump = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let body = stepPendulum(
      {
        x: p.x + p.w / 2,
        y: p.y + p.h * 0.45,
        vx: p.vx,
        vy: p.vy,
        rope: this.rope,
        anchorX: this.latch.x,
        anchorY: this.latch.y,
      },
      pump,
      dt,
    );
    if (input.up && this.latchGrace <= 0) body = reelRope(body, reelSpeed(this.save), dt);
    this.rope = body.rope;
    p.vx = body.vx;
    p.vy = body.vy;
    p.x = body.x - p.w / 2;
    p.y = body.y - p.h * 0.45;
    this.claw.x = this.latch.x;
    this.claw.y = this.latch.y;
    if (this.latchGrace <= 0.08) this.tryMount(input.up);
    this.resolveSwing();
  }

  private updatePull(input: InputState, dt: number): void {
    const p = this.player;
    if (!this.latch) return;
    const pulled = stepHorizontalPull(
      { x: p.x, y: p.y, vx: p.vx, vy: p.vy },
      { x: this.latch.x - p.w / 2, y: this.latch.y - p.h * 0.4 },
      input.up || input.grapple,
      dt,
      reelSpeed(this.save) + 80,
    );
    p.x = pulled.x;
    p.y = pulled.y;
    p.vx = pulled.vx;
    p.vy = pulled.vy;
    this.claw.x = this.latch.x;
    this.claw.y = this.latch.y;
    if (Math.hypot(this.latch.x - (p.x + p.w / 2), this.latch.y - (p.y + 20)) < 28) {
      this.tryMount(true);
      if (!p.onGround) this.releaseGrapple(false);
    }
    if (this.latchGrace <= 0.08) this.tryMount(true);
    this.resolveSwing();
  }

  private updateFreeMove(input: InputState, dt: number): void {
    const p = this.player;
    const accel = p.onGround ? 2200 : 1400;
    const max = 280;
    if (input.left) p.vx -= accel * dt;
    if (input.right) p.vx += accel * dt;
    if (!input.left && !input.right && p.onGround) p.vx *= Math.pow(0.0008, dt);
    p.vx = Math.max(-max, Math.min(max, p.vx));
    if (!p.onGround) p.vy += 2100 * dt;
    p.vy = cutJump(p.vy, input.jump);
    p.vy = Math.min(p.vy, 980);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    this.resolveWorld(true);
  }

  private resolveWorld(land: boolean): void {
    const p = this.player;
    p.onGround = false;
    const box = this.playerRect();
    for (const plat of this.stage.platforms) {
      const feet = p.y + p.h;
      const horizontal = p.x + p.w > plat.x + 4 && p.x < plat.x + plat.w - 4;
      const standing = land && p.vy >= -20 && horizontal && feet >= plat.y - 2 && feet <= plat.y + 16;
      if (standing) {
        p.y = plat.y - p.h;
        p.vy = 0;
        p.onGround = true;
        box.y = p.y;
        continue;
      }
      if (!overlaps(box, plat)) continue;
      const prevBottom = box.y + box.h - p.vy * DT;
      if (land && p.vy >= 0 && prevBottom <= plat.y + 18) {
        p.y = plat.y - p.h;
        p.vy = 0;
        p.onGround = true;
      } else if (p.vy < 0 && box.y < plat.y + plat.h && box.y + box.h > plat.y + plat.h - 8) {
        p.y = plat.y + plat.h;
        p.vy = 0;
      } else if (box.x + box.w / 2 < plat.x + plat.w / 2) {
        p.x = plat.x - p.w;
        p.vx = Math.min(0, p.vx);
      } else {
        p.x = plat.x + plat.w;
        p.vx = Math.max(0, p.vx);
      }
      box.x = p.x;
      box.y = p.y;
    }
    p.x = Math.max(0, Math.min(this.stage.width - p.w, p.x));

    for (const hazard of this.stage.hazards) {
      if (hazard.kind === "lava" && overlaps(this.playerRect(), hazard)) this.hurt(1);
    }
  }

  private resolveSwing(): void {
    const p = this.player;
    for (const plat of this.stage.platforms) {
      const feet = p.y + p.h;
      const horizontal = p.x + p.w > plat.x + 4 && p.x < plat.x + plat.w - 4;
      if (!horizontal) continue;
      if (this.departPlat && plat.x === this.departPlat.x && plat.y === this.departPlat.y) {
        const leftDepart = p.x + p.w < this.departPlat.x + 8 || p.x > this.departPlat.x + this.departPlat.w - 8;
        if (!leftDepart) continue;
        this.departPlat = null;
      }
      if (p.vy >= 0 && this.prevFeet < plat.y - 1 && feet >= plat.y && feet <= plat.y + 22 && p.y < plat.y) {
        p.y = plat.y - p.h;
        p.vy = 0;
        p.vx *= 0.55;
        p.onGround = true;
        this.grappleMode = "idle";
        this.latch = null;
        return;
      }
      if (p.vy < 0 && p.y < plat.y + plat.h && feet > plat.y + plat.h && p.y > plat.y) {
        p.y = plat.y + plat.h;
        p.vy = 0;
      }
    }
    for (const hazard of this.stage.hazards) {
      if (hazard.kind === "lava" && overlaps(this.playerRect(), hazard)) this.hurt(1);
    }
  }

  private tryMount(reeling: boolean): void {
    const p = this.player;
    const rect = this.playerRect();
    const feet = p.y + p.h;
    for (const plat of this.stage.platforms) {
      if (this.departPlat && plat.x === this.departPlat.x && plat.y === this.departPlat.y) {
        const leftDepart = p.x + p.w < this.departPlat.x + 8 || p.x > this.departPlat.x + this.departPlat.w - 8;
        if (!leftDepart) continue;
      }
      const standingOnIt =
        feet >= plat.y - 1 &&
        feet <= plat.y + 3 &&
        p.x + p.w > plat.x + 10 &&
        p.x < plat.x + plat.w - 10 &&
        Math.abs(p.vy) < 40 &&
        !reeling;
      if (standingOnIt) continue;
      if (canMountLedge(rect, plat, p.vy, reeling)) {
        p.y = plat.y - p.h;
        p.vy = 0;
        p.vx *= 0.4;
        p.onGround = true;
        this.grappleMode = "idle";
        this.latch = null;
        return;
      }
    }
  }

  private updateCrouch(input: InputState): void {
    const p = this.player;
    const latched = this.grappleMode === "swing" || this.grappleMode === "pull";
    const want = p.onGround && input.down && !latched && this.grappleMode === "idle" && !input.jumpPressed && !input.grapplePressed;
    this.setCrouch(want);
  }

  private setCrouch(crouch: boolean): void {
    const p = this.player;
    if (crouch === p.crouching) return;
    const feet = p.y + p.h;
    if (crouch) {
      p.h = CROUCH_H;
      p.y = feet - p.h;
      p.crouching = true;
      return;
    }
    if (!canStand(p.x, feet, this.stage.platforms)) return;
    p.h = STAND_H;
    p.y = feet - p.h;
    p.crouching = false;
  }

  private updateRun(dt: number): void {
    const p = this.player;
    const grappling = this.grappleMode === "swing" || this.grappleMode === "pull";
    const moving = isRunMoving(p.onGround, p.crouching, grappling, p.vx);
    const previous = this.runFrame;
    this.runDistance = advanceRunDistance(this.runDistance, p.vx, dt, moving);
    this.runFrame = runFrameIndex(this.runDistance);
    if (moving && this.runFrame !== previous && isPlantFrame(this.runFrame)) this.footDust();
  }

  private award(amount: number): void {
    addScore(this.save, amount);
    writeSave(this.save);
  }

  private beginMagnet(origin: { x: number; y: number }): void {
    const index = nearestMagnetBolt(origin, this.pickups.map((item) => item.pulling ? { ...item, taken: true } : item));
    if (index < 0) return;
    this.pickups[index].pulling = true;
    this.sparks(this.pickups[index].x, this.pickups[index].y, "#7af6ff", 8, 160);
  }

  private updateMagnet(dt: number): void {
    const p = this.player;
    const target = { x: p.x + p.w / 2, y: p.y + p.h * 0.45 };
    for (const item of this.pickups) {
      if (item.taken || !item.pulling) continue;
      const next = pullBolt(item, target, dt);
      item.x = next.x;
      item.y = next.y;
      if (Math.random() < 0.6) this.sparks(item.x, item.y, "#7af6ff", 1, 40);
      if (next.arrived) item.pulling = false;
    }
  }

  private grabBarrel(anchor: GrappleAnchor): void {
    const index = this.barrels.findIndex((barrel) => barrel.alive && !barrel.held && Math.abs(barrel.x + barrel.w / 2 - anchor.x) < 28);
    if (index >= 0) {
      this.holdingBarrel = index;
      this.barrels[index].held = true;
      this.barrels[index].flung = false;
      this.claw.x = anchor.x;
      this.claw.y = anchor.y;
      this.player.invuln = Math.max(this.player.invuln, 0.3);
      this.audio.magnetLatch();
      this.sparks(anchor.x, anchor.y, "#ffbf2e", 10, 180);
    }
    this.grappleMode = "retract";
    this.latch = null;
  }

  private flingHeldBarrel(): void {
    const barrel = this.barrels[this.holdingBarrel];
    if (!barrel) return;
    const flung = flingBarrel(this.player.facing);
    barrel.held = false;
    barrel.flung = true;
    barrel.vx = flung.vx;
    barrel.vy = flung.vy;
    barrel.x = this.player.x + this.player.w / 2;
    barrel.y = this.player.y + 10;
    this.holdingBarrel = -1;
    this.grappleMode = "idle";
    this.latch = null;
    this.audio.armorRip();
    this.shake = 5;
  }

  private updateBarrels(dt: number): void {
    const held = this.barrels[this.holdingBarrel];
    if (held?.alive) {
      held.x = this.player.x + this.player.w / 2 - held.w / 2 + this.player.facing * 16;
      held.y = this.player.y - 8;
    }
    for (const barrel of this.barrels) {
      if (!barrel.alive || barrel.held) continue;
      if (!barrel.flung) continue;
      barrel.vy += 1800 * dt;
      barrel.x += barrel.vx * dt;
      barrel.y += barrel.vy * dt;
      const hitEnemy = this.enemies.some((enemy) => enemy.alive && overlaps(barrel, enemy));
      const grounded = this.groundBelow(barrel.x + barrel.w / 2, barrel.y + barrel.h) != null && barrel.vy >= 0 && barrel.y + barrel.h >= (this.groundBelow(barrel.x + barrel.w / 2, barrel.y + barrel.h) ?? 9999) - 4;
      if (hitEnemy || grounded || barrel.y > this.stage.height) this.explodeBarrel(barrel);
    }
  }

  private explodeBarrel(barrel: Barrel): void {
    if (!barrel.alive) return;
    barrel.alive = false;
    barrel.held = false;
    if (this.holdingBarrel >= 0 && this.barrels[this.holdingBarrel] === barrel) this.holdingBarrel = -1;
    this.audio.explosion();
    this.shake = 14;
    this.sparks(barrel.x + barrel.w / 2, barrel.y + barrel.h / 2, "#ffffff", 16, 280);
    this.sparks(barrel.x + barrel.w / 2, barrel.y + barrel.h / 2, "#ff7a1a", 14, 240);
    this.debris.push(...scrapDebris(barrel.x + barrel.w / 2, barrel.y + barrel.h / 2, 8));
    this.floaters.push({ x: barrel.x - 10, y: barrel.y - 16, life: 0.4, kind: "burst", vx: 0, vy: 0, rot: 0 });
    for (const enemy of this.enemies) {
      if (!enemy.alive || !barrelBlastHits({ x: barrel.x + barrel.w / 2, y: barrel.y + barrel.h / 2 }, enemy)) continue;
      enemy.hp -= BARREL_DAMAGE;
      enemy.flash = 0.16;
      enemy.shielded = false;
      if (enemy.hp <= 0) this.killEnemy(enemy);
    }
    if (this.boss?.alive && barrelBlastHits({ x: barrel.x + barrel.w / 2, y: barrel.y + barrel.h / 2 }, this.boss) && this.boss.plates <= 0) {
      this.boss.hp -= BARREL_DAMAGE;
      this.boss.flash = 0.16;
      if (this.boss.hp <= 0) this.killBoss();
    }
    this.award(BARREL_SCRAP);
  }

  private updateKick(): void {
    const p = this.player;
    const swinging = this.grappleMode === "swing" || this.grappleMode === "pull";
    if (swinging && swingKickReady(Math.hypot(p.vx, p.vy), 0)) this.kickTimer = Math.max(this.kickTimer, 0.08);
  }

  private kickActive(): boolean {
    const p = this.player;
    if (!p) return false;
    return swingKickReady(Math.hypot(p.vx, p.vy), this.kickTimer);
  }

  private swingKick(enemy: Enemy): void {
    if (!enemy.alive) return;
    const knock = kickKnockback(this.player.facing);
    enemy.hp -= KICK_DAMAGE;
    enemy.flash = 0.16;
    enemy.x += this.player.facing * 28;
    enemy.vx = knock.vx;
    this.player.invuln = Math.max(this.player.invuln, 0.45);
    this.kickFlash = 0.4;
    this.shake = Math.max(this.shake, 8);
    this.sparks(enemy.x + enemy.w / 2, enemy.y + enemy.h / 2, "#ffe27a", 12, 240);
    this.award(2);
    this.audio.hurt();
    if (enemy.hp <= 0) this.killEnemy(enemy);
  }

  private sparks(x: number, y: number, color: string, count: number, speed: number): void {
    this.particles.push(...sparkBurst(x, y, color, count, speed));
  }

  private footDustAt(x: number, y: number, facing: number): void {
    for (let i = 0; i < 3; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 12,
        y: y - 2,
        vx: -facing * (16 + Math.random() * 30),
        vy: -16 - Math.random() * 24,
        life: 0.2,
        max: 0.24,
        color: "#d9c49a",
        size: 3 + Math.random() * 2,
      });
    }
  }

  private footDust(): void {
    const p = this.player;
    const x = p.x + p.w / 2 - p.facing * 10;
    const y = p.y + p.h - 2;
    for (let i = 0; i < 4; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 3,
        vx: -p.facing * (20 + Math.random() * 50) + (Math.random() - 0.5) * 20,
        vy: -20 - Math.random() * 40,
        life: 0.18 + Math.random() * 0.12,
        max: 0.3,
        color: i % 2 === 0 ? "#e7d3a1" : "#c4b48a",
        size: 3 + Math.random() * 3,
      });
    }
  }

  private performJump(): void {
    const p = this.player;
    this.setCrouch(false);
    p.vy = -JUMP_SPEED;
    p.onGround = false;
    this.jumpMemory = consumeJump();
    this.audio.jump();
  }

  private playerRect(): Rect {
    const p = this.player;
    return { x: p.x, y: p.y, w: p.w, h: p.h };
  }

  private tryFire(): void {
    const p = this.player;
    if (this.holdingBarrel >= 0) {
      this.flingHeldBarrel();
      return;
    }
    if (p.holdingScrap) {
      this.flingScrap();
      return;
    }
    if (p.fireFlash > 0) return;
    const heavy = this.save.upgrades.plasma;
    const spread = this.save.upgrades.spread;
    const dirs = spread ? [-0.28, 0, 0.28] : [0];
    for (const d of dirs) {
      this.shots.push({
        x: p.x + (p.facing > 0 ? p.w : -8),
        y: p.y + (p.crouching ? 12 : 28),
        vx: p.facing * (heavy ? 620 : 760),
        vy: d * 420,
        w: heavy ? 18 : 12,
        h: heavy ? 10 : 6,
        friendly: true,
        damage: heavy ? 2 : 1,
        life: 0.9,
      });
    }
    p.fireFlash = heavy ? 0.28 : 0.16;
    this.audio.shoot();
    this.burst(p.x + (p.facing > 0 ? p.w + 8 : -4), p.y + (p.crouching ? 16 : 30), "#ffe27a", 4);
  }

  private flingScrap(): void {
    const p = this.player;
    if (!p.holdingScrap) return;
    p.holdingScrap = false;
    this.shots.push({
      x: p.x + p.w / 2,
      y: p.y + 24,
      vx: p.facing * 540,
      vy: -40,
      w: 28,
      h: 22,
      friendly: true,
      damage: this.save.upgrades.overcharge ? 5 : 3,
      life: 1.1,
      heavy: true,
    });
    this.audio.armorRip();
    this.shake = 5;
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.flash = Math.max(0, e.flash - dt);
      e.recoil = fireRecoil(e.recoil, dt);
      e.cooldown -= dt;
      e.phase += dt;
      e.facing = p.x < e.x ? -1 : 1;
      if (e.kind === "hover") {
        e.x += e.vx * dt;
        if (Math.abs(e.x - e.homeX) > 120) e.vx *= -1;
        e.y += Math.sin(e.phase * 2.2) * 18 * dt;
      } else {
        const speed = e.kind === "riot" ? 28 : 46;
        const prevWalk = e.walk;
        const nextX = e.x + e.facing * speed * dt;
        const footX = nextX + (e.facing > 0 ? e.w + 2 : -2);
        const stepped = this.groundBelow(footX, e.y + e.h) != null;
        if (stepped) {
          e.x = nextX;
          e.walk = stepWalk(e.walk, speed, dt);
          if (shouldPlantDust(prevWalk, e.walk)) this.footDustAt(e.x + e.w / 2, e.y + e.h, e.facing);
        }
        if (Math.abs(e.x - e.homeX) > 90) e.homeX = e.x;
        const ground = this.groundBelow(e.x + e.w / 2, e.y + e.h);
        if (ground != null) e.y = ground - e.h;
      }
      if (e.cooldown <= 0 && Math.abs(p.x - e.x) < 520) {
        e.cooldown = e.kind === "riot" ? 1.8 : 1.35;
        const sx = e.x + e.w / 2;
        const dx = p.x + p.w / 2 - sx;
        const feet = p.onGround ? p.y + p.h : (this.groundBelow(p.x + p.w / 2, p.y + p.h) ?? p.y + p.h);
        const sy = standingShotY(feet);
        this.shots.push({
          x: sx,
          y: sy,
          vx: Math.sign(dx || 1) * (e.kind === "hover" ? 280 : 240),
          vy: 0,
          w: 10,
          h: 10,
          friendly: false,
          damage: 1,
          life: 2.2,
        });
        e.recoil = 0.16;
      }
      if (overlaps(this.playerRect(), e)) {
        if (this.kickActive()) {
          if (e.flash <= 0) this.swingKick(e);
        } else this.hurt(1);
      }
    }
  }

  private groundBelow(x: number, y: number): number | null {
    let best: number | null = null;
    for (const plat of this.stage.platforms) {
      if (x >= plat.x && x <= plat.x + plat.w && plat.y >= y - 8) {
        if (best == null || plat.y < best) best = plat.y;
      }
    }
    return best;
  }

  private updateBoss(dt: number): void {
    const boss = this.boss;
    if (!boss || !boss.alive) return;
    boss.flash = Math.max(0, boss.flash - dt);
    boss.recoil = fireRecoil(boss.recoil, dt);
    boss.cooldown -= dt;
    boss.telegraph = bossTelegraph(boss.cooldown);
    boss.slamCd -= dt;
    boss.slamWarn = boss.slamCd < 0.55 ? 1 - Math.max(0, boss.slamCd) / 0.55 : 0;
    boss.x = 5380 + Math.sin(this.time * 0.7) * 40;
    if (boss.phase >= 2 && Math.random() < dt * 8) {
      this.particles.push({
        x: boss.x + 70 + Math.random() * 30,
        y: boss.y + 40,
        vx: (Math.random() - 0.5) * 30,
        vy: -30 - Math.random() * 40,
        life: 0.45,
        max: 0.45,
        color: Math.random() > 0.5 ? "#8d99a8" : "#ffbf2e",
        size: 3 + Math.random() * 3,
      });
    }
    if (boss.slamCd <= 0) {
      boss.slamCd = boss.phase >= 2 ? 2.6 : 3.4;
      boss.recoil = 0.22;
      this.shake = Math.max(this.shake, 11);
      this.sparks(boss.x + boss.w / 2, boss.y + boss.h, "#ffbf2e", 12, 200);
      const p = this.player;
      if (p.onGround && Math.abs(p.x - boss.x) < 220) this.hurt(1);
    }
    if (boss.cooldown <= 0) {
      boss.cooldown = boss.phase === 1 ? 1.5 : 1.05;
      boss.recoil = 0.18;
      const p = this.player;
      const sx = boss.x + 30;
      const sy = boss.y + 80;
      const dx = p.x - sx;
      const dy = p.y - sy;
      const len = Math.hypot(dx, dy) || 1;
      this.shots.push({
        x: sx, y: sy, vx: (dx / len) * 300, vy: (dy / len) * 300,
        w: 14, h: 14, friendly: false, damage: 1, life: 2.4,
      });
      if (boss.phase >= 2) {
        this.shots.push({
          x: sx, y: sy + 20, vx: -260, vy: -40,
          w: 12, h: 12, friendly: false, damage: 1, life: 2.2,
        });
      }
    }
    if (overlaps(this.playerRect(), { x: boss.x, y: boss.y, w: boss.w, h: boss.h })) this.hurt(1);
  }

  private updateShots(dt: number): void {
    for (const s of this.shots) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      const rect = { x: s.x, y: s.y, w: s.w, h: s.h };
      if (s.friendly) {
        for (const e of this.enemies) {
          if (!e.alive || !overlaps(rect, e)) continue;
          if (e.shielded && !s.heavy) {
            e.flash = 0.12;
            s.life = 0;
            this.burst(s.x, s.y, "#d0d7e2", 5);
            continue;
          }
          e.hp -= s.damage;
          e.flash = 0.16;
          s.life = 0;
          this.audio.hurt();
          this.shake = Math.max(this.shake, 4);
          this.sparks(s.x, s.y, "#ffffff", 8, 200);
          this.debris.push(...scrapDebris(s.x, s.y, 3));
          if (e.hp <= 0) this.killEnemy(e);
        }
        for (const barrel of this.barrels) {
          if (!barrel.alive || barrel.held || !overlaps(rect, barrel)) continue;
          s.life = 0;
          this.explodeBarrel(barrel);
        }
        if (this.boss?.alive && overlaps(rect, this.boss)) {
          if (this.boss.plates > 0 && !s.heavy) {
            this.boss.flash = 0.1;
            s.life = 0;
          } else {
            this.boss.hp -= s.damage;
            this.boss.flash = 0.16;
            s.life = 0;
            this.shake = 6;
            this.sparks(s.x, s.y, "#ffffff", 8, 210);
            if (this.boss.hp <= 0) this.killBoss();
          }
        }
      } else if (overlaps(rect, this.playerRect())) {
        s.life = 0;
        this.hurt(s.damage);
      }
    }
    this.shots = this.shots.filter((s) => s.life > 0 && s.x > this.camera.x - 80 && s.x < this.camera.x + VIEW_W + 80);
  }

  private killEnemy(e: Enemy): void {
    e.alive = false;
    this.audio.explosion();
    this.shake = 12;
    this.sparks(e.x + e.w / 2, e.y + e.h / 2, "#ffe27a", 16, 260);
    this.debris.push(...scrapDebris(e.x + e.w / 2, e.y + e.h / 2, 8));
    this.floaters.push({ x: e.x, y: e.y, life: 0.45, kind: "burst", vx: 0, vy: 0, rot: 0 });
    const drops = e.kind === "riot" ? 5 : e.kind === "hover" ? 4 : 3;
    for (let i = 0; i < drops; i++) {
      this.pickups.push({ x: e.x + i * 16, y: e.y, taken: false });
    }
  }

  private killBoss(): void {
    if (!this.boss) return;
    this.boss.alive = false;
    this.boss.hp = 0;
    this.audio.explosion();
    this.shake = 16;
    this.sparks(this.boss.x + 80, this.boss.y + 90, "#ffffff", 18, 280);
    this.debris.push(...scrapDebris(this.boss.x + 80, this.boss.y + 90, 10));
    this.floaters.push({ x: this.boss.x + 20, y: this.boss.y + 40, life: 0.7, kind: "burst", vx: 0, vy: 0, rot: 0 });
    this.award(20);
  }

  private updateCrushers(dt: number): void {
    for (const c of this.crushers) {
      c.t += dt;
      c.y = c.baseY + (Math.sin(c.t * 2.1) * 0.5 + 0.5) * c.travel;
      if (overlaps(this.playerRect(), c)) this.hurt(1);
    }
  }

  private updatePickups(): void {
    const p = this.player;
    for (const item of this.pickups) {
      if (item.taken) continue;
      if (Math.hypot(item.x - (p.x + p.w / 2), item.y - (p.y + p.h / 2)) < 36) {
        item.taken = true;
        this.award(item.secret ? 4 : 1);
        this.audio.pickup();
        this.floaters.push({ x: item.x, y: item.y, life: 0.35, kind: "bolt", vx: 0, vy: -40, rot: 0 });
      }
    }
  }

  private updateCheckpoints(): void {
    this.stage.checkpoints.forEach((cp, i) => {
      if (this.checkpointsHit.has(i)) return;
      if (checkpointReached(this.player.x, this.player.y + this.player.h, cp)) {
        this.checkpointsHit.add(i);
        this.checkpoint = { x: cp.x, y: cp.y };
        this.checkpointPop = 1.2;
        this.audio.checkpoint();
        this.sparks(cp.x + 4, cp.y - 58, "#7dffb3", 12, 180);
        this.sparks(cp.x + 4, cp.y - 58, "#7af6ff", 10, 160);
      }
    });
  }

  private hurt(amount: number): void {
    const p = this.player;
    if (p.invuln > 0) return;
    p.hp -= amount;
    p.invuln = 1.1;
    p.hurtFlash = 0.2;
    this.shake = 11;
    this.sparks(p.x + p.w / 2, p.y + p.h / 2, "#ffffff", 8, 180);
    this.audio.hurt();
  }

  private killPlayer(): void {
    this.player.hp = 0;
    this.screen = "gameover";
  }

  private respawn(): void {
    const checkpoint = { ...this.checkpoint };
    const hit = new Set(this.checkpointsHit);
    const activated = hit.size > 0;
    this.startStage(this.stage.id);
    this.checkpoint = checkpoint;
    this.checkpointsHit = hit;
    if (activated) {
      const pose = respawnAtCheckpoint(checkpoint, STAND_H, maxHealth(this.save));
      this.player.x = pose.x;
      this.player.y = pose.y;
      this.player.hp = pose.hp;
      this.player.invuln = pose.invuln;
    } else {
      this.player.hp = maxHealth(this.save);
      this.player.invuln = 1.4;
    }
  }

  private clearStage(): void {
    markStageBeaten(this.save, this.stage.id);
    this.award(12);
    this.shopFromStage = this.stage.id;
    this.healthAtShop = this.player.hp;
    this.shopIndex = 0;
    this.shopNote = "Spend scrap bolts on permanent gear.";
    this.screen = "shop";
    this.audio.setHeld(false);
    this.audio.setTheme("shop");
    this.audio.checkpoint();
  }

  private buySelected(): void {
    const item = SHOP_ITEMS[this.shopIndex];
    const cost = UPGRADE_COSTS[item.id];
    if (item.id !== "repair" && this.save.upgrades[item.id]) {
      this.shopNote = "Already installed.";
      return;
    }
    if (this.save.scrap < cost) {
      this.shopNote = "Not enough scrap bolts.";
      this.audio.ui();
      return;
    }
    this.save.scrap -= cost;
    if (item.id === "repair") this.healthAtShop = maxHealth(this.save);
    else this.save.upgrades[item.id] = true;
    writeSave(this.save);
    this.shopNote = `${item.name} ready.`;
    this.audio.buy();
  }

  private leaveShop(): void {
    if (this.shopFromStage >= 3) {
      this.screen = "victory";
      return;
    }
    this.startStage(this.shopFromStage + 1);
    this.player.hp = Math.min(maxHealth(this.save), Math.max(this.healthAtShop, 2));
  }

  private followCamera(): void {
    const p = this.player;
    const tx = p.x + p.w / 2 - VIEW_W * 0.42;
    const ty = p.y + p.h / 2 - VIEW_H * 0.58;
    this.camera.x += (tx - this.camera.x) * 0.12;
    this.camera.y += (ty - this.camera.y) * 0.12;
    this.camera.x = Math.max(0, Math.min(this.stage.width - VIEW_W, this.camera.x));
    this.camera.y = Math.max(0, Math.min(Math.max(0, this.stage.height - VIEW_H), this.camera.y));
  }

  private burst(x: number, y: number, color: string, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 180;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0.25 + Math.random() * 0.3, max: 0.5, color, size: 2 + Math.random() * 3,
      });
    }
  }

  private updateParticles(dt: number): void {
    for (const pt of this.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 280 * dt;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);
    this.debris = stepDebris(this.debris, dt);
    for (const f of this.floaters) {
      f.life -= dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy += 420 * dt;
      f.rot += dt * (f.kind === "shield" ? 11 : 6);
      if (f.kind === "shield" && Math.random() < 0.45) {
        this.sparks(f.x, f.y, Math.random() > 0.5 ? "#ffffff" : "#ffbf2e", 2, 90);
      }
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
  }

  private draw(): void {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    if (this.screen === "title" || this.screen === "select" || (this.screen === "controls" && this.controlsFrom === "title")) this.drawTitle();
    else if (this.screen === "shop") this.drawShop();
    else {
      this.drawWorld();
      this.drawHud();
      if (this.screen === "pause" || (this.screen === "controls" && this.controlsFrom === "pause")) this.drawPause();
      if (this.screen === "gameover") this.drawGameOver();
      if (this.screen === "victory") this.drawVictory();
    }
  }

  private drawSky(parallaxX: number, parallaxY: number): void {
    const ctx = this.ctx;
    const img = this.assets.sky;
    const scale = Math.max(VIEW_W / img.width, VIEW_H / img.height) * 1.15;
    const w = img.width * scale;
    const h = img.height * scale;
    const x = -((parallaxX * 0.25) % w);
    const y = -40 - parallaxY * 0.08;
    ctx.drawImage(img, x, y, w, h);
    ctx.drawImage(img, x + w - 1, y, w, h);
  }

  private drawTitle(): void {
    const ctx = this.ctx;
    this.drawSky(this.time * 30, 0);
    ctx.drawImage(this.assets.heroSwing, 70, 250, 250, 290);
    ctx.drawImage(this.assets.boss, 900, 280, 250, 300);
    this.outlined("GRAPPLE SCRAPPER", VIEW_W / 2, 120, 74, "#ffe27a");
    this.outlined("HULLANDER GAMES", VIEW_W / 2, 178, 28, "#ffffff");
    this.outlined("MAGNET ARM  ·  JUMP TO DODGE  ·  SCRAP THE YARD", VIEW_W / 2, 220, 22, "#d7f7ff");

    if (this.screen === "title" || this.screen === "controls") {
      this.outlined(`BEST SCORE  ${this.save.bestScore}`, VIEW_W / 2, 252, 20, "#ffe27a");
      this.menuButton(VIEW_W / 2, 400, hasProgress(this.save) ? "CONTINUE" : "PLAY");
      this.menuButton(VIEW_W / 2, 458, "STAGE SELECT");
      this.menuButton(VIEW_W / 2, 516, "CONTROLS");
      this.menuButton(VIEW_W / 2, 574, this.save.muted ? "SOUND: OFF" : "SOUND: ON");
      this.outlined(
        `${this.input.hint("left")}/${this.input.hint("right")} MOVE   ${this.input.hint("up")} AIM   ${this.input.hint("down")} CROUCH   ${this.input.hint("jump")} JUMP`,
        VIEW_W / 2,
        648,
        16,
        "#ffffff",
      );
      this.outlined(
        `${this.input.hint("grapple")} GRAPPLE   ${this.input.hint("fire")} FIRE   ${this.input.hint("pause")} PAUSE    PAD ${this.input.padHint("jump")} JUMP  ${this.input.padHint("fire")} FIRE`,
        VIEW_W / 2,
        676,
        15,
        "#e8f7ff",
      );
    } else {
      this.outlined("STAGE SELECT", VIEW_W / 2, 268, 36, "#ffffff");
      this.outlined(`BEST SCORE  ${this.save.bestScore}`, VIEW_W / 2, 304, 18, "#ffe27a");
      STAGES.forEach((stage, i) => {
        const x = 220 + i * 320;
        const locked = !canSelectStage(this.save, stage.id);
        const beaten = this.save.beatenStages.includes(stage.id);
        ctx.fillStyle = locked ? "rgba(20,32,51,0.72)" : "rgba(16,40,68,0.82)";
        ctx.strokeStyle = i === this.menuIndex ? "#ffe27a" : "#142033";
        ctx.lineWidth = 6;
        this.roundRect(x, 330, 280, 180, 18);
        ctx.fill();
        ctx.stroke();
        this.outlined(locked ? "LOCKED" : beaten ? "BEATEN" : `STAGE ${stage.id}`, x + 140, 392, 26, locked ? "#9fb0c3" : "#ffe27a");
        this.outlined(locked ? "???" : stage.name, x + 140, 436, 18, "#ffffff");
        this.outlined(locked ? "CLEAR THE PREVIOUS STAGE" : beaten ? "REPLAY WITH SAVED GEAR" : "READY", x + 140, 474, 14, "#d7f7ff");
      });
      this.menuButton(VIEW_W / 2, 628, this.resetArmed ? "CONFIRM RESET" : "RESET SAVE");
      this.outlined(this.resetArmed ? "FIRE OR TAP AGAIN TO WIPE PROGRESS" : "LEFT / RIGHT TO CHOOSE    ENTER TO DEPLOY    ESC BACK", VIEW_W / 2, 680, 16, "#ffffff");
    }
  }

  private drawWorld(): void {
    const ctx = this.ctx;
    const shakeX = this.shake ? (Math.random() - 0.5) * this.shake : 0;
    const shakeY = this.shake ? (Math.random() - 0.5) * this.shake : 0;
    this.drawSky(this.camera.x, this.camera.y);
    ctx.save();
    ctx.translate(-this.camera.x + shakeX, -this.camera.y + shakeY);

    for (const hazard of this.stage.hazards) {
      if (hazard.kind !== "lava") continue;
      this.drawLava(hazard.x, hazard.y, hazard.w, hazard.h);
    }

    for (const plat of this.stage.platforms) this.drawGirder(plat.x, plat.y, plat.w, plat.h);
    for (const hook of this.stage.hooks) this.drawHook(hook.x, hook.y);
    for (const c of this.crushers) {
      ctx.fillStyle = "#2b3340";
      ctx.fillRect(c.x + c.w / 2 - 4, 0, 8, c.y);
      this.drawGirder(c.x, c.y, c.w, c.h);
    }

    this.stage.checkpoints.forEach((cp, i) => this.drawCheckpoint(cp.x, cp.y, this.checkpointsHit.has(i)));
    for (const barrel of this.barrels) {
      if (barrel.alive) this.drawBarrel(barrel);
    }

    for (const item of this.pickups) {
      if (item.taken) continue;
      const bob = Math.sin(this.time * 5 + item.x) * 4;
      if (item.pulling && this.player) {
        ctx.save();
        ctx.strokeStyle = "#7af6ff";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(item.x, item.y);
        ctx.lineTo(this.player.x + this.player.w / 2, this.player.y + this.player.h * 0.45);
        ctx.stroke();
        ctx.restore();
      }
      ctx.drawImage(this.assets.bolt, item.x - 14, item.y - 18 + bob, 28, 34);
    }

    for (const e of this.enemies) {
      if (!e.alive) continue;
      this.drawEnemy(e);
    }

    if (this.boss?.alive) this.drawBoss();

    this.drawPlayer();
    this.drawGrapple();

    for (const s of this.shots) {
      if (s.heavy) ctx.drawImage(this.assets.bolt, s.x, s.y, s.w, s.h);
      else {
        ctx.fillStyle = s.friendly ? "#ffe27a" : "#ff5a4a";
        ctx.strokeStyle = "#142033";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(s.x + s.w / 2, s.y + s.h / 2, s.w / 2, s.h / 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    for (const f of this.floaters) {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      if (f.kind === "burst") ctx.drawImage(this.assets.burst, -40, -48, 80, 96);
      else if (f.kind === "shield") ctx.drawImage(this.assets.shield, -24, -40, 48, 80);
      else ctx.drawImage(this.assets.bolt, -12, -14, 24, 28);
      ctx.restore();
    }

    for (const bit of this.debris) {
      ctx.save();
      ctx.translate(bit.x, bit.y);
      ctx.rotate(bit.rot);
      ctx.fillStyle = bit.color;
      ctx.strokeStyle = "#142033";
      ctx.lineWidth = 2;
      ctx.fillRect(-bit.w / 2, -bit.h / 2, bit.w, bit.h);
      ctx.strokeRect(-bit.w / 2, -bit.h / 2, bit.w, bit.h);
      ctx.restore();
    }

    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.max);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x, pt.y, pt.size, pt.size);
      ctx.globalAlpha = 1;
    }

    if (this.stage.boss && this.boss?.alive) {
      this.outlined("REACTOR CORE", this.boss.x + this.boss.w / 2, this.boss.y - 18, 18, "#ffe27a");
    } else {
      this.outlined("EXIT", this.stage.exitX, this.stage.platforms[this.stage.platforms.length - 1].y - 24, 20, "#ffe27a");
    }

    ctx.restore();

    if (this.checkpointPop > 0 && this.screen === "play") {
      this.outlined("CHECKPOINT!", VIEW_W / 2, 120, 32, "#7dffb3");
    }
    if (this.kickFlash > 0 && this.screen === "play") {
      this.outlined("SWING KICK!", VIEW_W / 2, 156, 28, "#ffe27a");
    }

    if (this.hintTimer > 0 && this.screen === "play") {
      this.outlined(
        `${this.input.hint("jump")} JUMP  ·  ${this.input.hint("down")} CROUCH UNDER SHOTS  ·  ${this.input.hint("grapple")} SWING  ·  ${this.input.hint("up")} REEL`,
        VIEW_W / 2,
        86,
        20,
        "#ffffff",
      );
    }
  }

  private drawGirder(x: number, y: number, w: number, h: number): void {
    const ctx = this.ctx;
    const img = this.assets.girder;
    const tileW = Math.max(48, h * (img.width / img.height));
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h + 8);
    ctx.clip();
    for (let px = x; px < x + w; px += tileW - 6) ctx.drawImage(img, px, y, tileW, h);
    ctx.restore();
  }

  private drawHook(x: number, y: number): void {
    const ctx = this.ctx;
    ctx.strokeStyle = "#2b3340";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x, y - 70);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.drawImage(this.assets.hook, x - 28, y - 8, 56, 78);
  }

  private drawPlayer(): void {
    const p = this.player;
    if (p.invuln > 0 && Math.floor(this.time * 16) % 2 === 0) {
      this.ctx.save();
      this.ctx.strokeStyle = "#7af6ff";
      this.ctx.lineWidth = 4;
      this.ctx.strokeRect(p.x - 8, p.y - 6, p.w + 16, p.h + 10);
      this.ctx.restore();
    }
    const grappling = this.grappleMode === "swing" || this.grappleMode === "pull";
    const pose = selectHeroPose({
      onGround: p.onGround,
      crouching: p.crouching,
      grappling,
      vx: p.vx,
      firing: p.fireFlash > 0.08,
    });
    let img = this.assets.heroIdle;
    if (pose === "air") img = this.assets.heroSwing;
    else if (pose === "crouch") img = this.assets.heroCrouch;
    else if (pose === "crouchFire") img = this.assets.heroCrouchFire;
    else if (pose === "run") img = this.assets.heroRunFrames[this.runFrame] ?? this.assets.heroRun;
    else if (pose === "fire") img = this.assets.heroFire;
    const dh = pose === "run" ? 118 : undefined;
    const dw = pose === "run" && dh
      ? dh * (img.width / img.height)
      : img === this.assets.heroFire || img === this.assets.heroCrouchFire ? 128 : img === this.assets.heroSwing ? 108 : 92;
    const drawH = dh ?? dw * (img.height / img.width);
    const dx = p.x + p.w / 2 - dw / 2;
    const dy = p.y + p.h - drawH + 4;
    this.drawSprite(img, dx, dy, dw, drawH, p.facing < 0, p.hurtFlash > 0);
    if (pose === "run" && p.fireFlash > 0.04) this.drawRunMuzzle(dx, dy, dw, drawH, p.facing < 0);
    if (p.holdingScrap) this.ctx.drawImage(this.assets.bolt, p.x + p.w / 2 - 12, p.y - 8, 24, 30);
    if (this.kickActive() || this.kickFlash > 0) {
      this.ctx.save();
      this.ctx.strokeStyle = "#ffe27a";
      this.ctx.lineWidth = 4;
      this.ctx.strokeRect(p.x - 6, p.y + p.h - 16, p.w + 12, 18);
      this.ctx.restore();
    }
  }

  private drawCheckpoint(x: number, y: number, active: boolean): void {
    const ctx = this.ctx;
    ctx.fillStyle = "#142033";
    ctx.fillRect(x, y - 62, 10, 62);
    if (active) {
      ctx.fillStyle = "rgba(122, 246, 255, 0.28)";
      ctx.beginPath();
      ctx.arc(x + 5, y - 72, 22, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = active ? "#7dffb3" : "#8d99a8";
    ctx.strokeStyle = "#142033";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(x - 10, y - 86, 30, 28, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = active ? "#7af6ff" : "#ffbf2e";
    ctx.beginPath();
    ctx.arc(x + 5, y - 72, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawBarrel(barrel: Barrel): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = "#d64532";
    ctx.strokeStyle = "#142033";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(barrel.x, barrel.y, barrel.w, barrel.h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ffbf2e";
    ctx.fillRect(barrel.x + 3, barrel.y + 14, barrel.w - 6, 8);
    ctx.fillStyle = "#142033";
    ctx.fillRect(barrel.x + 8, barrel.y + 6, 12, 4);
    ctx.restore();
  }

  private drawRunMuzzle(dx: number, dy: number, dw: number, dh: number, flip: boolean): void {
    const ctx = this.ctx;
    const mx = flip ? dx + dw * 0.12 : dx + dw * 0.88;
    const my = dy + dh * 0.48;
    const dir = flip ? -1 : 1;
    ctx.save();
    ctx.fillStyle = "#fff6c2";
    ctx.strokeStyle = "#142033";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(mx + dir * 16, my, 22, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#7af6ff";
    ctx.beginPath();
    ctx.ellipse(mx + dir * 8, my, 10, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawEnemy(e: Enemy): void {
    const img = e.kind === "scout" ? this.assets.scout : e.kind === "riot" ? (e.shielded ? this.assets.riot : this.assets.riotOpen) : this.assets.hover;
    const dw = e.kind === "hover" ? 92 : e.kind === "riot" ? 96 : 78;
    const dh = dw * (img.height / img.width);
    const flash = hitFlashStrength(e.flash);
    const cx = e.x + e.w / 2;
    const feet = e.y + e.h;
    if (e.kind === "hover") {
      const pose = hoverPose(e.phase, e.vx);
      this.ctx.save();
      this.ctx.translate(cx - e.facing * e.recoil * 26, feet - pose.bob);
      this.ctx.rotate(pose.tilt);
      this.drawThrusters(0, -6, pose.thrust, e.facing);
      this.drawSprite(img, -dw / 2, -dh, dw, dh, e.facing < 0, flash > 0, flash);
      this.ctx.restore();
      return;
    }
    const pose = walkPose(e.walk, true);
    const x = cx - dw / 2 - e.facing * e.recoil * 22;
    const y = feet - dh - pose.bob;
    const leg = e.kind === "riot" ? "#6f7d52" : "#c4a15a";
    this.drawWalker(img, x, y, dw, dh, e.facing < 0, flash, pose, leg);
  }

  private drawWalker(
    img: HTMLImageElement,
    x: number,
    y: number,
    w: number,
    h: number,
    flip: boolean,
    flash: number,
    pose: { bob: number; stride: number; leftLift: number; rightLift: number },
    leg: string,
  ): void {
    const ctx = this.ctx;
    const lean = (flip ? -1 : 1) * pose.stride * 0.01;
    ctx.save();
    ctx.translate(x + w / 2, y + h);
    ctx.rotate(lean);
    ctx.translate(-(x + w / 2), -(y + h));
    this.drawSprite(img, x, y, w, h, flip, flash > 0, flash);
    this.drawStrideLeg(x + w * 0.33, y + h + 1, pose.stride, pose.leftLift, flip, leg);
    this.drawStrideLeg(x + w * 0.67, y + h + 1, -pose.stride, pose.rightLift, flip, leg);
    ctx.restore();
  }

  private drawStrideLeg(x: number, y: number, stride: number, lift: number, flip: boolean, color: string): void {
    const ctx = this.ctx;
    const dir = flip ? -1 : 1;
    ctx.save();
    ctx.strokeStyle = "#142033";
    ctx.lineWidth = 3;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x + stride * dir - 6, y - 22 - lift, 12, 20, 4);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(x + stride * dir - 12, y - 6 - lift, 24, 10, 3);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawThrusters(x: number, y: number, thrust: number, facing: number): void {
    const ctx = this.ctx;
    const flame = 22 + thrust * 26;
    for (const side of [-1, 1]) {
      const fx = x + side * 14 - facing * 2;
      ctx.save();
      ctx.fillStyle = "#142033";
      ctx.beginPath();
      ctx.moveTo(fx - 8, y);
      ctx.lineTo(fx + 8, y);
      ctx.lineTo(fx, y + flame + 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#ff9a3c";
      ctx.beginPath();
      ctx.moveTo(fx - 6, y + 1);
      ctx.lineTo(fx + 6, y + 1);
      ctx.lineTo(fx, y + flame);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#7af6ff";
      ctx.beginPath();
      ctx.moveTo(fx - 3, y + 2);
      ctx.lineTo(fx + 3, y + 2);
      ctx.lineTo(fx, y + flame * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  private drawBoss(): void {
    const boss = this.boss;
    if (!boss) return;
    const ctx = this.ctx;
    const bossH = boss.w * (this.assets.boss.height / this.assets.boss.width);
    const pulse = bossPulse(this.time, boss.phase);
    const warn = Math.max(boss.telegraph, boss.slamWarn);
    const stomp = boss.recoil > 0.08 ? Math.sin((0.22 - boss.recoil) * 18) * 7 : 0;
    const flash = hitFlashStrength(boss.flash);
    const drawY = boss.y + boss.h - bossH + stomp;
    this.drawSprite(this.assets.boss, boss.x, drawY, boss.w, bossH, false, flash > 0, flash);
    const coreX = boss.x + boss.w * 0.5;
    const coreY = drawY + bossH * 0.46;
    ctx.save();
    ctx.globalAlpha = 0.28 + pulse * 0.42;
    ctx.fillStyle = warn > 0.15 ? "#ff5a4a" : "#ffbf2e";
    ctx.beginPath();
    ctx.arc(coreX, coreY, 16 + pulse * 12 + warn * 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = warn > 0.15 ? "#ffe27a" : "#fff6c2";
    ctx.beginPath();
    ctx.arc(coreX, coreY, 7 + pulse * 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (warn > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(255, 90, 74, ${0.35 + warn * 0.6})`;
      ctx.lineWidth = 5;
      ctx.strokeRect(boss.x - 10, drawY - 8, boss.w + 20, bossH + 16);
      ctx.restore();
    }
    for (let i = 0; i < boss.plates; i++) {
      ctx.drawImage(this.assets.shield, boss.x + 16 + i * 46, drawY + 62, 42, 86);
    }
  }

  private drawSprite(
    img: HTMLImageElement,
    x: number,
    y: number,
    w: number,
    h: number,
    flip: boolean,
    flash: boolean,
    flashAmount = flash ? 1 : 0,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    if (flip) {
      ctx.translate(x + w, y);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0, w, h);
    } else {
      ctx.drawImage(img, x, y, w, h);
    }
    ctx.restore();
    if (flash && flashAmount > 0) this.drawWhiteFlash(img, x, y, w, h, flip, flashAmount);
  }

  private drawWhiteFlash(
    img: HTMLImageElement,
    x: number,
    y: number,
    w: number,
    h: number,
    flip: boolean,
    amount: number,
  ): void {
    const canvas = this.flashCanvas;
    const width = Math.max(1, Math.ceil(w));
    const height = Math.max(1, Math.ceil(h));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const flash = canvas.getContext("2d");
    if (!flash) return;
    flash.setTransform(1, 0, 0, 1, 0, 0);
    flash.clearRect(0, 0, width, height);
    flash.globalCompositeOperation = "source-over";
    if (flip) {
      flash.translate(width, 0);
      flash.scale(-1, 1);
    }
    flash.drawImage(img, 0, 0, width, height);
    flash.setTransform(1, 0, 0, 1, 0, 0);
    flash.globalCompositeOperation = "source-atop";
    flash.fillStyle = `rgba(255,255,255,${Math.min(1, amount)})`;
    flash.fillRect(0, 0, width, height);
    flash.globalCompositeOperation = "source-over";
    this.ctx.drawImage(canvas, x, y, w, h);
  }

  private drawLava(x: number, y: number, w: number, h: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = "#ff6a12";
    ctx.strokeStyle = "#142033";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 16);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ffbf2e";
    for (let i = 18; i < w - 12; i += 34) {
      const bob = Math.sin(this.time * 5 + i * 0.2) * 5;
      ctx.beginPath();
      ctx.ellipse(x + i, y + 18 + bob, 12, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawGrapple(): void {
    if (this.grappleMode === "idle") return;
    const ctx = this.ctx;
    const p = this.player;
    const hx = p.x + p.w / 2 + p.facing * 10;
    const hy = p.y + 26;
    ctx.strokeStyle = "#142033";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(this.claw.x, this.claw.y);
    ctx.stroke();
    ctx.strokeStyle = "#3ce7ff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(this.claw.x, this.claw.y);
    ctx.stroke();
    if (this.grappleMode === "swing" || this.grappleMode === "pull" || this.latch?.kind === "enemy" || this.latch?.kind === "plate") {
      this.drawLightning(this.claw.x, this.claw.y, this.claw.x + (Math.random() - 0.5) * 36, this.claw.y + 42);
      this.drawLightning(hx, hy, this.claw.x, this.claw.y);
    }
    const ang = Math.atan2(this.claw.y - hy, this.claw.x - hx);
    ctx.save();
    ctx.translate(this.claw.x, this.claw.y);
    ctx.rotate(ang);
    ctx.drawImage(this.assets.claw, -10, -16, 42, 34);
    ctx.restore();
  }

  private drawHud(): void {
    const ctx = this.ctx;
    ctx.fillStyle = "rgba(12, 28, 48, 0.55)";
    ctx.fillRect(0, 0, VIEW_W, 54);
    this.outlined(this.stage.name, 24, 34, 22, "#ffffff", "left");
    for (let i = 0; i < maxHealth(this.save); i++) {
      ctx.fillStyle = i < this.player.hp ? "#ff5a4a" : "#314257";
      ctx.strokeStyle = "#142033";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(280 + i * 28, 16, 22, 22, 6);
      ctx.fill();
      ctx.stroke();
    }
    ctx.drawImage(this.assets.bolt, 500, 10, 28, 34);
    this.outlined(String(this.save.scrap), 536, 34, 24, "#ffe27a", "left");
    if (this.boss?.alive && this.player.x > 4300) {
      ctx.fillStyle = "#142033";
      ctx.fillRect(760, 16, 480, 24);
      ctx.fillStyle = this.boss.plates > 0 ? "#8aa0b8" : "#ff7a1a";
      ctx.fillRect(764, 20, 472 * (this.boss.hp / this.boss.maxHp), 16);
      this.outlined(this.boss.plates > 0 ? "RIP THE ARMOR PLATES" : "BLAST THE CORE", 1000, 34, 14, "#ffffff");
    }
  }

  private drawPause(): void {
    const ctx = this.ctx;
    ctx.fillStyle = "rgba(8, 18, 32, 0.72)";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    this.outlined("PAUSED", VIEW_W / 2, 180, 56, "#ffe27a");
    this.outlined("RESUME", VIEW_W / 2, 270, 28, "#ffffff");
    this.outlined("RESTART STAGE", VIEW_W / 2, 318, 28, "#ffffff");
    this.outlined("CONTROLS", VIEW_W / 2, 366, 28, "#ffe27a");
    this.outlined(this.save.muted ? "SOUND: OFF" : "SOUND: ON", VIEW_W / 2, 414, 28, "#ffffff");
    this.outlined(this.showTouch ? "TOUCH CONTROLS: ON" : "TOUCH CONTROLS: OFF", VIEW_W / 2, 462, 28, "#ffffff");
    this.outlined("TITLE", VIEW_W / 2, 510, 28, "#ffffff");
    this.outlined(
      `${this.input.hint("jump")} JUMP   ${this.input.hint("down")} CROUCH   ${this.input.hint("grapple")} GRAPPLE   ${this.input.hint("fire")} FIRE   ${this.input.hint("pause")} PAUSE`,
      VIEW_W / 2,
      580,
      18,
      "#d7f7ff",
    );
  }

  private drawGameOver(): void {
    const ctx = this.ctx;
    ctx.fillStyle = "rgba(8, 18, 32, 0.7)";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    this.outlined("SCRAPPED!", VIEW_W / 2, 280, 64, "#ff7a1a");
    this.outlined(`BEST SCORE  ${this.save.bestScore}`, VIEW_W / 2, 340, 24, "#ffe27a");
    this.outlined("ENTER / FIRE TO RETRY CHECKPOINT", VIEW_W / 2, 430, 24, "#ffffff");
    this.outlined("ESC FOR TITLE", VIEW_W / 2, 480, 22, "#d7f7ff");
  }

  private drawVictory(): void {
    const ctx = this.ctx;
    ctx.fillStyle = "rgba(8, 18, 32, 0.62)";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.drawImage(this.assets.heroSwing, 500, 300, 240, 280);
    this.outlined("YARD CLEARED!", VIEW_W / 2, 180, 60, "#ffe27a");
    this.outlined("THE REACTOR CORE IS SCRAP.", VIEW_W / 2, 240, 24, "#ffffff");
    this.outlined(`BEST SCORE  ${this.save.bestScore}`, VIEW_W / 2, 280, 24, "#ffe27a");
    this.outlined("PRESS ENTER FOR TITLE", VIEW_W / 2, 640, 22, "#d7f7ff");
  }

  private drawShop(): void {
    const ctx = this.ctx;
    ctx.drawImage(this.assets.shop, 0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = "rgba(8, 12, 18, 0.42)";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = "#121820";
    ctx.fillRect(0, 0, VIEW_W, 128);
    ctx.fillStyle = "rgba(10, 16, 24, 0.62)";
    ctx.fillRect(36, 148, 1208, 400);
    ctx.fillStyle = "#121820";
    ctx.fillRect(0, 548, VIEW_W, 172);
    this.outlined("SCRAP SHOP", VIEW_W / 2, 62, 48, "#ffffff");
    ctx.drawImage(this.assets.bolt, 540, 96, 28, 34);
    this.outlined(String(this.save.scrap), 576, 122, 26, "#ffe27a", "left");

    SHOP_ITEMS.forEach((item, i) => {
      const x = 70 + (i % 7) * 165;
      const y = 190;
      const owned = item.id !== "repair" && this.save.upgrades[item.id];
      ctx.fillStyle = i === this.shopIndex ? "rgba(255, 226, 122, 0.92)" : "rgba(24, 36, 52, 0.92)";
      ctx.strokeStyle = "#142033";
      ctx.lineWidth = 5;
      this.roundRect(x, y, 152, 250, 16);
      ctx.fill();
      ctx.stroke();
      const icon = item.id === "repair" || item.id === "armor" ? this.assets.shield : item.id === "plasma" || item.id === "spread" ? this.assets.claw : this.assets.bolt;
      ctx.drawImage(icon, x + 36, y + 24, 80, 80);
      const words = item.name.split(" ");
      const selected = i === this.shopIndex;
      if (words.length > 1) {
        this.shopText(words[0], x + 76, y + 126, 15, selected, selected ? "#142033" : "#ffffff");
        this.shopText(words.slice(1).join(" "), x + 76, y + 148, 15, selected, selected ? "#142033" : "#ffffff");
      } else {
        this.shopText(item.name, x + 76, y + 136, 15, selected, selected ? "#142033" : "#ffffff");
      }
      this.shopText(owned ? "OWNED" : `${UPGRADE_COSTS[item.id]} BOLTS`, x + 76, y + 180, 15, selected, selected ? "#142033" : "#ffe27a");
      this.shopText(item.blurb, x + 76, y + 212, 13, selected, selected ? "#243044" : "#d7f7ff");
    });

    this.outlined(this.shopNote, VIEW_W / 2, 480, 20, "#ffffff");
    this.menuButton(VIEW_W / 2, 560, this.shopFromStage >= 3 ? "FINISH RUN" : "CONTINUE");
    this.outlined("LEFT / RIGHT SELECT    FIRE TO BUY    ENTER TO CONTINUE", VIEW_W / 2, 640, 18, "#ffffff");
  }

  private menuButton(x: number, y: number, label: string): void {
    const ctx = this.ctx;
    ctx.fillStyle = "#1f8f46";
    ctx.strokeStyle = "#142033";
    ctx.lineWidth = 5;
    this.roundRect(x - 150, y - 28, 300, 56, 14);
    ctx.fill();
    ctx.stroke();
    this.outlined(label, x, y + 8, 26, "#ffffff");
  }

  private drawLightning(x1: number, y1: number, x2: number, y2: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = "#142033";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    const steps = 5;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const jx = i === steps ? 0 : (Math.random() - 0.5) * 18;
      const jy = i === steps ? 0 : (Math.random() - 0.5) * 18;
      ctx.lineTo(x1 + (x2 - x1) * t + jx, y1 + (y2 - y1) * t + jy);
    }
    ctx.stroke();
    ctx.strokeStyle = "#7af6ff";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  private roundRect(x: number, y: number, w: number, h: number, r: number): void {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  private shopText(text: string, x: number, y: number, size: number, selected: boolean, fill: string): void {
    const ctx = this.ctx;
    ctx.font = `900 ${size}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.lineJoin = "round";
    if (!selected) {
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#142033";
      ctx.strokeText(text, x, y);
    }
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y);
  }

  private outlined(
    text: string,
    x: number,
    y: number,
    size: number,
    fill: string,
    align: CanvasTextAlign = "center",
  ): void {
    const ctx = this.ctx;
    ctx.font = `900 ${size}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = "alphabetic";
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(4, size * 0.16);
    ctx.strokeStyle = "#142033";
    ctx.strokeText(text, x, y);
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y);
  }

  private exposeDebug(): void {
    const api = {
      startStage: (id: number) => this.startStage(id),
      getState: () => ({
        screen: this.screen,
        stage: this.stage?.id ?? 0,
        player: this.player ? { ...this.player } : null,
        pose: this.player
          ? selectHeroPose({
              onGround: this.player.onGround,
              crouching: this.player.crouching,
              grappling: this.grappleMode === "swing" || this.grappleMode === "pull",
              vx: this.player.vx,
              firing: this.player.fireFlash > 0.08,
            })
          : null,
        runFrame: this.runFrame,
        runDistance: this.runDistance,
        hurtbox: this.player ? this.playerRect() : null,
        shots: this.shots.map((shot) => ({ ...shot })),
        controls: this.controlsUi.current(),
        grapple: this.grappleMode,
        claw: { ...this.claw },
        latch: this.latch?.id ?? null,
        grappleHeld: this.input.state.grapple,
        upHeld: this.input.state.up,
        scrap: this.save.scrap,
        save: {
          unlockedStage: this.save.unlockedStage,
          scrap: this.save.scrap,
          score: this.save.score,
          bestScore: this.save.bestScore,
          beatenStages: [...this.save.beatenStages],
          upgrades: { ...this.save.upgrades },
        },
        checkpoint: { ...this.checkpoint, active: this.checkpointsHit.size > 0, hits: this.checkpointsHit.size },
        checkpointPop: this.checkpointPop,
        barrels: this.barrels.map((barrel) => ({ ...barrel })),
        pickups: this.pickups.map((item) => ({ ...item })),
        kick: this.kickActive(),
        holdingBarrel: this.holdingBarrel,
        resetArmed: this.resetArmed,
        enemies: this.enemies.filter((e) => e.alive).length,
        enemyAnim: this.enemies.filter((e) => e.alive).map((e) => ({
          kind: e.kind,
          x: e.x,
          y: e.y,
          walk: e.walk,
          recoil: e.recoil,
          flash: e.flash,
          phase: e.phase,
          vx: e.vx,
          shielded: e.shielded,
        })),
        fx: {
          shake: this.shake,
          particles: this.particles.length,
          debris: this.debris.length,
          flashes: this.enemies.filter((e) => e.alive && e.flash > 0).length + (this.boss?.alive && this.boss.flash > 0 ? 1 : 0),
        },
        boss: this.boss ? {
          hp: this.boss.hp,
          plates: this.boss.plates,
          alive: this.boss.alive,
          telegraph: this.boss.telegraph,
          slamWarn: this.boss.slamWarn,
          phase: this.boss.phase,
          recoil: this.boss.recoil,
          flash: this.boss.flash,
        } : null,
        hp: this.player?.hp ?? 0,
        audio: this.audio.snapshot(),
        layout: document.body.dataset.layout ?? "",
        touchVisible: !this.touchRoot.hidden,
      }),
      setScreen: (screen: Screen) => { this.screen = screen; },
      giveScrap: (n: number) => { this.award(n); },
      openSelect: () => { this.screen = "select"; this.resetArmed = false; },
      resetSave: () => { this.save = resetProgress(this.save); writeSave(this.save); },
      confirmReset: () => this.confirmReset(),
      activateCheckpoint: () => this.updateCheckpoints(),
      killPlayer: () => { this.player.hp = 0; this.screen = "gameover"; },
      respawn: () => this.respawn(),
      magnetPull: () => {
        if (!this.player) return;
        this.beginMagnet({ x: this.player.x + this.player.w / 2, y: this.player.y + 24 });
      },
      shootBarrel: () => {
        const barrel = this.barrels.find((item) => item.alive);
        if (barrel) this.explodeBarrel(barrel);
      },
      grabBarrel: () => {
        const barrel = this.barrels.find((item) => item.alive);
        if (!barrel) return;
        this.grabBarrel({ id: "barrel-debug", x: barrel.x + barrel.w / 2, y: barrel.y + 8, kind: "barrel" });
      },
      flingBarrel: () => this.flingHeldBarrel(),
      forceKick: () => { this.kickTimer = 0.4; },
      kickNearest: () => {
        const enemy = this.enemies.find((item) => item.alive);
        if (enemy) this.swingKick(enemy);
      },
      clearStage: () => this.clearStage(),
      buy: (index: number) => { this.shopIndex = index; this.buySelected(); },
      hurt: () => this.hurt(1),
      killBoss: () => this.killBoss(),
      openControls: (from: "title" | "pause") => this.openControls(from),
      quietEnemies: () => {
        for (const enemy of this.enemies) enemy.cooldown = 99;
        this.shots = [];
      },
      hitNearest: () => {
        const enemy = this.enemies.find((item) => item.alive);
        if (!enemy) return;
        enemy.flash = 0.16;
        this.shake = Math.max(this.shake, 4);
        this.sparks(enemy.x + enemy.w / 2, enemy.y + 20, "#ffffff", 8, 200);
        this.debris.push(...scrapDebris(enemy.x + enemy.w / 2, enemy.y + 20, 3));
      },
      ripNearestShield: () => {
        const enemy = this.enemies.find((item) => item.alive && item.shielded);
        if (!enemy) return;
        this.ripEnemy({ id: `enemy-${enemy.homeX}`, x: enemy.x + enemy.w * 0.2, y: enemy.y + enemy.h * 0.45, kind: "enemy" });
      },
      spawnShot: (x: number, y: number, vx: number, vy: number) => {
        this.shots.push({ x, y, vx, vy, w: 10, h: 10, friendly: false, damage: 1, life: 2.4 });
      },
      warp: (x: number, y: number) => {
        if (!this.player) return;
        this.player.x = x;
        this.player.y = y;
        this.player.vx = 0;
        this.player.vy = 0;
      },
    };
    (window as unknown as { __GS: typeof api }).__GS = api;
  }
}
