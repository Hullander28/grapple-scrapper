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
  private touchJump = false;
  private touchGrapple = false;
  private touchFire = false;
  private touchJumpLatch = false;
  private touchGrappleLatch = false;
  private touchFireLatch = false;
  private touchPause = false;
  private latched = new Set<string>();
  touchX = 0;
  touchY = 0;
  touchActive = false;

  constructor() {
    window.addEventListener("keydown", (e) => this.onKey(e, true));
    window.addEventListener("keyup", (e) => this.onKey(e, false));
  }

  bindTouch(root: HTMLElement): void {
    const stick = root.querySelector("#stick") as HTMLElement;
    const knob = root.querySelector("#knob") as HTMLElement;
    const jump = root.querySelector("#btn-jump") as HTMLElement;
    const grapple = root.querySelector("#btn-grapple") as HTMLElement;
    const fire = root.querySelector("#btn-fire") as HTMLElement;
    const pause = root.querySelector("#btn-pause") as HTMLElement;

    const setKnob = (dx: number, dy: number) => {
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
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
      stick.setPointerCapture(e.pointerId);
      onStick(e);
    });
    stick.addEventListener("pointermove", (e) => {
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
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        set(true);
      });
      el.addEventListener("pointerup", () => set(false));
      el.addEventListener("pointercancel", () => set(false));
    };
    hold(jump, (v) => { this.touchJump = v; if (v) this.touchJumpLatch = true; });
    hold(grapple, (v) => { this.touchGrapple = v; if (v) this.touchGrappleLatch = true; });
    hold(fire, (v) => { this.touchFire = v; if (v) this.touchFireLatch = true; });
    pause.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.touchPause = true;
    });
  }

  private onKey(e: KeyboardEvent, down: boolean): void {
    const code = e.code;
    const watched = [
      "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown",
      "KeyA", "KeyD", "KeyW", "KeyS",
      "KeyZ", "KeyJ", "Space", "KeyC", "KeyX", "KeyK",
      "KeyP", "Escape", "Enter", "KeyM",
    ];
    if (watched.includes(code)) e.preventDefault();
    if (down) {
      this.keys.add(code);
      this.latched.add(code);
    } else this.keys.delete(code);
  }

  poll(): InputState {
    const pad = navigator.getGamepads?.()[0] ?? null;
    const axisX = pad ? pad.axes[0] ?? 0 : 0;
    const axisY = pad ? pad.axes[1] ?? 0 : 0;
    const btn = (i: number) => !!pad?.buttons[i]?.pressed;

    const left = this.keys.has("ArrowLeft") || this.keys.has("KeyA") || axisX < -0.35 || btn(14) || this.touchX < -0.35;
    const right = this.keys.has("ArrowRight") || this.keys.has("KeyD") || axisX > 0.35 || btn(15) || this.touchX > 0.35;
    const up = this.keys.has("ArrowUp") || this.keys.has("KeyW") || axisY < -0.35 || btn(12) || this.touchY < -0.4;
    const down = this.keys.has("ArrowDown") || this.keys.has("KeyS") || axisY > 0.45 || btn(13) || this.touchY > 0.45;

    const held = (code: string) => this.keys.has(code) || this.latched.has(code);
    const jump = held("Space") || held("KeyC") || btn(0) || this.touchJump || this.touchJumpLatch;
    const grapple =
      held("KeyZ") || held("KeyJ") ||
      btn(1) || btn(3) || btn(4) || btn(5) || this.touchGrapple || this.touchGrappleLatch;
    const fire =
      held("KeyX") || held("KeyK") ||
      btn(2) || btn(7) || this.touchFire || this.touchFireLatch;
    const pause = held("KeyP") || held("Escape") || btn(9) || this.touchPause;
    const confirm = held("Enter") || jump || held("KeyZ") || this.touchFire || this.touchGrapple;
    const mute = held("KeyM");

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
    this.latched.clear();
    return this.state;
  }
}
