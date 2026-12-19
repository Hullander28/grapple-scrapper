export function isPhoneViewport(width: number, height: number): boolean {
  const shortSide = Math.min(width, height);
  const longSide = Math.max(width, height);
  return shortSide <= 520 && longSide <= 1100;
}

export function shouldShowRotatePrompt(width: number, height: number): boolean {
  return isPhoneViewport(width, height) && height > width;
}

export function landscapePlayfield(viewW: number, viewH: number): { w: number; h: number } {
  const aspect = viewW / Math.max(1, viewH);
  return { w: Math.max(1280, Math.round(720 * aspect)), h: 720 };
}

export async function enterPlaySurface(): Promise<void> {
  const root = document.documentElement;
  try {
    if (!document.fullscreenElement && root.requestFullscreen) await root.requestFullscreen();
  } catch {
    /* iPhone Safari and some embedded browsers reject fullscreen */
  }
  const orientation = screen.orientation as ScreenOrientation & { lock?: (mode: string) => Promise<void> };
  try {
    if (orientation?.lock) await orientation.lock("landscape");
  } catch {
    /* iPhone Safari cannot lock orientation */
  }
}

export function preventIosGestures(): void {
  const block = (event: Event) => event.preventDefault();
  document.addEventListener("gesturestart", block, { passive: false });
  document.addEventListener("gesturechange", block, { passive: false });
  document.addEventListener("gestureend", block, { passive: false });
  document.addEventListener("touchmove", (event) => {
    const target = event.target;
    if (target instanceof Element && target.closest("#controls-ui, input, textarea, select")) return;
    event.preventDefault();
  }, { passive: false });
}
