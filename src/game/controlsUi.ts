import {
  ACTIONS,
  bindGamepad,
  bindKeyboard,
  cloneControls,
  keyLabel,
  loadControls,
  padLabel,
  resetControls,
  saveControls,
  type ActionId,
  type ControlSettings,
  type TouchId,
} from "./controls";
import { applyViewFrame, placeTouchControls, readSafeInsets, viewLayout } from "./layout";

const TOUCH_IDS: TouchId[] = ["stick", "jump", "grapple", "fire", "crouch", "pause"];

export class ControlsUi {
  settings: ControlSettings = loadControls();
  private draft: ControlSettings = cloneControls(this.settings);
  private root: HTMLElement;
  private touchRoot: HTMLElement;
  private listening: ActionId | null = null;
  private listenKind: "key" | "pad" = "key";
  private tab: "touch" | "keys" | "pad" = "touch";
  private onClose: ((saved: boolean) => void) | null = null;
  onListen: ((listening: boolean, kind: "key" | "pad") => void) | null = null;

  constructor(root: HTMLElement, touchRoot: HTMLElement) {
    this.root = root;
    this.touchRoot = touchRoot;
    this.render();
    this.applyLayout(this.settings);
    this.bindDrag();
    const relayout = () => this.applyLayout(this.draftOpen() ? this.draft : this.settings);
    window.addEventListener("resize", relayout);
    window.addEventListener("orientationchange", relayout);
    window.visualViewport?.addEventListener("resize", relayout);
  }

  current(): ControlSettings {
    return this.settings;
  }

  open(onClose: (saved: boolean) => void): void {
    this.draft = cloneControls(this.settings);
    this.onClose = onClose;
    this.listening = null;
    this.tab = "touch";
    this.root.hidden = false;
    this.render();
    this.applyLayout(this.draft);
    this.onListen?.(false, "key");
  }

  close(saved: boolean): void {
    if (!saved) this.applyLayout(this.settings);
    this.listening = null;
    this.root.hidden = true;
    const done = this.onClose;
    this.onClose = null;
    done?.(saved);
  }

  isOpen(): boolean {
    return !this.root.hidden;
  }

  captureKey(code: string): boolean {
    if (!this.listening || this.listenKind !== "key") return false;
    const next = bindKeyboard(this.draft, this.listening, code);
    if (!next) return true;
    this.draft = next;
    this.listening = null;
    this.render();
    this.onListen?.(false, "key");
    return true;
  }

  capturePad(button: number): boolean {
    if (!this.listening || this.listenKind !== "pad") return false;
    const next = bindGamepad(this.draft, this.listening, button);
    if (!next) return true;
    this.draft = next;
    this.listening = null;
    this.render();
    this.onListen?.(false, "pad");
    return true;
  }

  wantsPadCapture(): boolean {
    return this.isOpen() && this.listening != null && this.listenKind === "pad";
  }

  touchTabOpen(): boolean {
    return this.isOpen() && this.tab === "touch";
  }

  private draftOpen(): boolean {
    return this.isOpen();
  }

  applyLayout(settings: ControlSettings): void {
    const app = this.touchRoot.parentElement ?? document.body;
    const canvas = document.querySelector<HTMLCanvasElement>("#game");
    const deck = document.querySelector<HTMLElement>("#control-deck");
    if (canvas) applyViewFrame(canvas, deck);
    const bounds = app.getBoundingClientRect();
    const layout = viewLayout(bounds.width || window.innerWidth, bounds.height || window.innerHeight, readSafeInsets());
    const placed = placeTouchControls(settings, layout);
    this.touchRoot.style.opacity = String(settings.touch.opacity);
    for (const control of placed) {
      const el = this.element(control.id);
      if (!el) continue;
      el.style.position = "absolute";
      el.style.left = `${control.x}px`;
      el.style.top = `${control.y}px`;
      el.style.width = `${control.size}px`;
      el.style.height = `${control.size}px`;
      el.style.transform = "translate(-50%, -50%)";
      el.style.right = "auto";
      el.style.bottom = "auto";
    }
  }

  private element(id: TouchId): HTMLElement | null {
    if (id === "stick") return this.touchRoot.querySelector("#stick");
    return this.touchRoot.querySelector(`#btn-${id}`);
  }

  private render(): void {
    const listening = this.listening;
    this.root.innerHTML = `
      <div class="controls-panel">
        <h1>CONTROLS</h1>
        <div class="controls-tabs">
          <button type="button" data-tab="touch" class="${this.tab === "touch" ? "on" : ""}">TOUCH</button>
          <button type="button" data-tab="keys" class="${this.tab === "keys" ? "on" : ""}">KEYBOARD</button>
          <button type="button" data-tab="pad" class="${this.tab === "pad" ? "on" : ""}">GAMEPAD</button>
        </div>
        <div class="controls-actions">
          <button type="button" data-act="save">SAVE</button>
          <button type="button" data-act="reset">RESET DEFAULTS</button>
          <button type="button" data-act="back">BACK</button>
        </div>
        <p class="controls-note">${listening ? `Press a ${this.listenKind === "pad" ? "controller button" : "key"} for ${ACTIONS.find((item) => item.id === listening)?.label}` : "Changes stay as a preview until you save."}</p>
        <div class="controls-body">
          ${this.tab === "touch" ? this.touchMarkup() : this.bindMarkup(this.tab === "pad" ? "pad" : "key")}
        </div>
      </div>
    `;
    this.root.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((button) => {
      button.addEventListener("click", () => {
        this.tab = button.dataset.tab as "touch" | "keys" | "pad";
        this.listening = null;
        this.render();
        this.onListen?.(false, "key");
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>("[data-bind]").forEach((button) => {
      button.addEventListener("click", () => {
        this.listening = button.dataset.bind as ActionId;
        this.listenKind = button.dataset.kind === "pad" ? "pad" : "key";
        this.render();
        this.onListen?.(true, this.listenKind);
      });
    });
    this.root.querySelector("[data-act=save]")?.addEventListener("click", () => this.save());
    this.root.querySelector("[data-act=reset]")?.addEventListener("click", () => this.reset());
    this.root.querySelector("[data-act=back]")?.addEventListener("click", () => this.close(false));
    this.root.querySelector("#hand-toggle")?.addEventListener("click", () => {
      this.draft.touch.leftHanded = !this.draft.touch.leftHanded;
      this.applyLayout(this.draft);
      this.render();
    });
    const size = this.root.querySelector<HTMLInputElement>("#touch-size");
    const opacity = this.root.querySelector<HTMLInputElement>("#touch-opacity");
    size?.addEventListener("input", () => {
      this.draft.touch.size = Number(size.value);
      this.applyLayout(this.draft);
      const label = this.root.querySelector("#size-label");
      if (label) label.textContent = sizeName(this.draft.touch.size);
    });
    opacity?.addEventListener("input", () => {
      this.draft.touch.opacity = Number(opacity.value);
      this.applyLayout(this.draft);
    });
    this.root.querySelectorAll<HTMLButtonElement>("[data-size]").forEach((button) => {
      button.addEventListener("click", () => {
        this.draft.touch.size = Number(button.dataset.size);
        this.applyLayout(this.draft);
        this.render();
      });
    });
  }

  private touchMarkup(): string {
    return `
      <p>Drag the on-screen buttons. Size and opacity update live.</p>
      <label>SIZE <span id="size-label">${sizeName(this.draft.touch.size)}</span>
        <input id="touch-size" type="range" min="0.7" max="1.4" step="0.05" value="${this.draft.touch.size}" />
      </label>
      <label>OPACITY
        <input id="touch-opacity" type="range" min="0.35" max="1" step="0.05" value="${this.draft.touch.opacity}" />
      </label>
      <div class="size-picks">
        <button type="button" data-size="0.78">SMALL</button>
        <button type="button" data-size="1">MEDIUM</button>
        <button type="button" data-size="1.22">LARGE</button>
      </div>
      <button id="hand-toggle" type="button">${this.draft.touch.leftHanded ? "LEFT-HANDED: ON" : "LEFT-HANDED: OFF"}</button>
    `;
  }

  private bindMarkup(kind: "key" | "pad"): string {
    return ACTIONS.map((action) => {
      const current = kind === "key"
        ? this.draft.keyboard[action.id].map(keyLabel).join(" / ")
        : this.draft.gamepad[action.id].map(padLabel).join(" / ");
      const hot = this.listening === action.id && this.listenKind === kind;
      return `<button class="bind-row ${hot ? "hot" : ""}" type="button" data-bind="${action.id}" data-kind="${kind}">
        <span>${action.label}</span><strong>${hot ? "PRESS NOW" : current}</strong>
      </button>`;
    }).join("");
  }

  private bindDrag(): void {
    for (const id of TOUCH_IDS) {
      const el = this.element(id);
      if (!el) continue;
      el.addEventListener("pointerdown", (event) => this.startDrag(id, event));
    }
  }

  private startDrag(id: TouchId, event: PointerEvent): void {
    if (!this.isOpen() || this.tab !== "touch") return;
    event.preventDefault();
    event.stopPropagation();
    const app = this.touchRoot.parentElement ?? document.body;
    const move = (pointer: PointerEvent) => {
      const bounds = app.getBoundingClientRect();
      const rawX = (pointer.clientX - bounds.left) / bounds.width;
      const rawY = (pointer.clientY - bounds.top) / bounds.height;
      const x = this.draft.touch.leftHanded ? 1 - rawX : rawX;
      this.draft.touch.positions[id] = {
        x: Math.max(0.06, Math.min(0.94, x)),
        y: Math.max(0.1, Math.min(0.92, rawY)),
      };
      this.applyLayout(this.draft);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  private save(): void {
    this.settings = cloneControls(this.draft);
    saveControls(this.settings);
    this.applyLayout(this.settings);
    this.close(true);
  }

  private reset(): void {
    this.settings = resetControls();
    this.draft = cloneControls(this.settings);
    this.listening = null;
    this.applyLayout(this.settings);
    this.render();
  }
}

function sizeName(size: number): string {
  if (size < 0.9) return "SMALL";
  if (size > 1.1) return "LARGE";
  return "MEDIUM";
}
