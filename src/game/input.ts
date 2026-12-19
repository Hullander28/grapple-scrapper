import {
  actionHint,
  loadControls,
  padHint,
  type ActionId,
  type ControlSettings,
} from "./controls";

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jump: boolean;
  jumpPressed: boolean;
  grapple: boolean;
  grapplePressed: boolean;
  fire: boolean;
  firePressed: boolean;
  pausePressed: boolean;
  confirmPressed: boolean;
  mutePressed: boolean;
  anyPressed: boolean;
}

export class Input {
  settings: ControlSettings = loadControls();
  readonly state: InputState = {
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    jumpPressed: false,
    grapple: false,
    grapplePressed: false,
    fire: false,
    firePressed: false,
    pausePressed: false,
    confirmPressed: false,
    mutePressed: false,
    anyPressed: false,
  };

  private keys = new Set<string>();
  private prevJump = false;
  private prevGrapple = false;
  private prevFire = false;
  private prevPause = false;
  private prevConfirm = false;
  private prevMute = false;
  private prevPad = new Set<number>();
  private touchJump = false;
  private touchGrapple = false;
  private touchFire = false;
  private touchCrouch = false;
  private touchJumpLatch = false;
  private touchGrappleLatch = false;
  private touchFireLatch = false;
  private touchCrouchLatch = false;
  private touchPause = false;
  private latched = new Set<string>();
  private captureHandler: ((kind: "key" | "pad", value: string | number) => void) | null = null;
  editingTouch = false;
  touchX = 0;
  touchY = 0;
  touchActive = false;

  constructor() {
    window.addEventListener("keydown", (e) => this.onKey(e, true));
    window.addEventListener("keyup", (e) => this.onKey(e, false));
  }

  setControls(settings: ControlSettings): void {
    this.settings = settings;
  }

  beginCapture(handler: (kind: "key" | "pad", value: string | number) => void): void {
    this.captureHandler = handler;
    this.keys.clear();
    this.latched.clear();
  }

  cancelCapture(): void {
    this.captureHandler = null;
  }

  get capturing(): boolean {
    return this.captureHandler != null;
  }

  hint(action: ActionId): string {
    return actionHint(this.settings, action);
  }

  padHint(action: ActionId): string {
    return padHint(this.settings, action);
  }

  bindTouch(root: HTMLElement): void {
    const stick = root.querySelector("#stick") as HTMLElement;
    const knob = root.querySelector("#knob") as HTMLElement;
    const jump = root.querySelector("#btn-jump") as HTMLElement;
    const grapple = root.querySelector("#btn-grapple") as HTMLElement;
    const fire = root.querySelector("#btn-fire") as HTMLElement;
    const crouch = root.querySelector("#btn-crouch") as HTMLElement;
    const pause = root.querySelector("#btn-pause") as HTMLElement;

    const setKnob = (dx: number, dy: number) => {
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    };

    const onStick = (e: PointerEvent) => {
      const rect = stick.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const max = rect.width * 0.32;
      const len = Math.hypot(dx, dy) || 1;
      if (len > max) {
        dx = (dx / len) * max;
        dy = (dy / len) * max;
      }
      this.touchActive = true;
      this.touchX = dx / max;
      this.touchY = dy / max;
      setKnob(dx, dy);
    };

    stick.addEventListener("pointerdown", (e) => {
      if (this.editingTouch) return;
      e.preventDefault();
      try {
        stick.setPointerCapture(e.pointerId);
      } catch {
        /* WebKit can reject capture if the pointer is already gone */
      }
      onStick(e);
    });
    stick.addEventListener("pointermove", (e) => {
      if (this.editingTouch) return;
      if (this.touchActive) onStick(e);
    });
    const endStick = () => {
      this.touchActive = false;
      this.touchX = 0;
      this.touchY = 0;
      setKnob(0, 0);
    };
    stick.addEventListener("pointerup", endStick);
    stick.addEventListener("pointercancel", endStick);

    const hold = (el: HTMLElement, set: (v: boolean) => void) => {
      el.addEventListener("pointerdown", (e) => {
        if (this.editingTouch) return;
        e.preventDefault();
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          /* Keep the press even if WebKit refuses pointer capture */
        }
        set(true);
      });
      el.addEventListener("pointerup", () => set(false));
      el.addEventListener("pointercancel", () => set(false));
    };
    hold(jump, (v) => { this.touchJump = v; if (v) this.touchJumpLatch = true; });
    hold(grapple, (v) => { this.touchGrapple = v; if (v) this.touchGrappleLatch = true; });
    hold(fire, (v) => { this.touchFire = v; if (v) this.touchFireLatch = true; });
    hold(crouch, (v) => { this.touchCrouch = v; if (v) this.touchCrouchLatch = true; });
    pause.addEventListener("pointerdown", (e) => {
      if (this.editingTouch) return;
      e.preventDefault();
      this.touchPause = true;
    });
  }

  private onKey(e: KeyboardEvent, down: boolean): void {
    const code = e.code;
    if (this.captureHandler && down) {
      if (code === "Tab") return;
      e.preventDefault();
      const handler = this.captureHandler;
      this.captureHandler = null;
      handler("key", code);
      return;
    }
    const watched = new Set<string>([
      ...Object.values(this.settings.keyboard).flat(),
      "Enter",
      "KeyM",
    ]);
    if (watched.has(code)) e.preventDefault();
    if (down) {
      this.keys.add(code);
      this.latched.add(code);
    } else this.keys.delete(code);
  }

  poll(): InputState {
    const pad = navigator.getGamepads?.()[0] ?? null;
    if (this.captureHandler && pad) {
      for (let i = 0; i < pad.buttons.length; i++) {
        const pressed = !!pad.buttons[i]?.pressed;
        if (pressed && !this.prevPad.has(i)) {
          const handler = this.captureHandler;
          this.captureHandler = null;
          this.prevPad = new Set([i]);
          handler("pad", i);
          break;
        }
      }
    }
    this.prevPad = new Set(
      pad ? pad.buttons.map((button, index) => (button.pressed ? index : -1)).filter((index) => index >= 0) : [],
    );
    if (this.captureHandler) return this.neutral();

    const axisX = pad ? pad.axes[0] ?? 0 : 0;
    const axisY = pad ? pad.axes[1] ?? 0 : 0;
    const btn = (i: number) => !!pad?.buttons[i]?.pressed;
    const heldKey = (action: ActionId) =>
      this.settings.keyboard[action].some((code) => this.keys.has(code) || this.latched.has(code));
    const heldPad = (action: ActionId) => this.settings.gamepad[action].some((index) => btn(index));

    const left = heldKey("left") || heldPad("left") || axisX < -0.35 || this.touchX < -0.35;
    const right = heldKey("right") || heldPad("right") || axisX > 0.35 || this.touchX > 0.35;
    const up = heldKey("up") || heldPad("up") || axisY < -0.35 || this.touchY < -0.4;
    const down =
      heldKey("down") || heldPad("down") || axisY > 0.45 || this.touchY > 0.45 || this.touchCrouch || this.touchCrouchLatch;

    const jump = heldKey("jump") || heldPad("jump") || this.touchJump || this.touchJumpLatch;
    const grapple = heldKey("grapple") || heldPad("grapple") || this.touchGrapple || this.touchGrappleLatch;
    const fire = heldKey("fire") || heldPad("fire") || this.touchFire || this.touchFireLatch;
    const pause = heldKey("pause") || heldPad("pause") || this.touchPause;
    const confirm = this.latched.has("Enter") || this.keys.has("Enter") || jump || fire || grapple;
    const mute = this.latched.has("KeyM") || this.keys.has("KeyM");

    this.state.left = left;
    this.state.right = right;
    this.state.up = up;
    this.state.down = down;
    this.state.jump = jump;
    this.state.grapple = grapple;
    this.state.fire = fire;
    this.state.jumpPressed = jump && !this.prevJump;
    this.state.grapplePressed = grapple && !this.prevGrapple;
    this.state.firePressed = fire && !this.prevFire;
    this.state.pausePressed = pause && !this.prevPause;
    this.state.confirmPressed = confirm && !this.prevConfirm;
    this.state.mutePressed = mute && !this.prevMute;
    this.state.anyPressed = this.state.confirmPressed || this.state.firePressed || this.state.grapplePressed || this.state.jumpPressed;

    this.prevJump = jump;
    this.prevGrapple = grapple;
    this.prevFire = fire;
    this.prevPause = pause;
    this.prevConfirm = confirm;
    this.prevMute = mute;
    this.touchPause = false;
    this.touchJumpLatch = false;
    this.touchGrappleLatch = false;
    this.touchFireLatch = false;
    this.touchCrouchLatch = false;
    this.latched.clear();
    return this.state;
  }

  private neutral(): InputState {
    this.state.left = false;
    this.state.right = false;
    this.state.up = false;
    this.state.down = false;
    this.state.jump = false;
    this.state.grapple = false;
    this.state.fire = false;
    this.state.jumpPressed = false;
    this.state.grapplePressed = false;
    this.state.firePressed = false;
    this.state.pausePressed = false;
    this.state.confirmPressed = false;
    this.state.mutePressed = false;
    this.state.anyPressed = false;
    this.prevJump = false;
    this.prevGrapple = false;
    this.prevFire = false;
    this.prevPause = false;
    this.prevConfirm = false;
    this.prevMute = false;
    this.latched.clear();
    return this.state;
  }
}
