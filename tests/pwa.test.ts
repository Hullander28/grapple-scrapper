import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "..");

function pngSize(path: string): { width: number; height: number } {
  const buf = readFileSync(path);
  expect(buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))).toBe(true);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

describe("pwa install files", () => {
  it("ships a standalone manifest, relative service worker, and full-bleed icons", () => {
    const manifest = JSON.parse(readFileSync(resolve(root, "public/manifest.webmanifest"), "utf8"));
    expect(manifest.name).toBe("Grapple Scrapper");
    expect(manifest.short_name).toBe("Grapple Scrapper");
    expect(manifest.display).toBe("standalone");
    expect(manifest.orientation).toBe("landscape");
    expect(manifest.start_url).toBe("./");
    expect(manifest.scope).toBe("./");
    expect(manifest.background_color).toBe("#1a1410");
    expect(manifest.theme_color).toBe("#1a1410");
    expect(manifest.icons.some((icon: { purpose: string }) => icon.purpose === "any")).toBe(true);
    expect(manifest.icons.some((icon: { purpose: string }) => icon.purpose === "maskable")).toBe(true);

    const html = readFileSync(resolve(root, "index.html"), "utf8");
    expect(html).toContain('rel="manifest" href="./manifest.webmanifest"');
    expect(html).toContain('name="theme-color" content="#1a1410"');
    expect(html).toContain('name="apple-mobile-web-app-capable" content="yes"');
    expect(html).toContain('href="./favicon.png"');
    expect(html).toContain('href="./apple-touch-icon.png"');
    expect(html).toContain("viewport-fit=cover");
    expect(html).toContain('name="apple-mobile-web-app-capable" content="yes"');
    expect(html).toContain('id="rotate-prompt"');

    const sw = readFileSync(resolve(root, "public/sw.js"), "utf8");
    expect(sw).toContain("text/html");
    expect(sw).toContain("caches.match");
    const main = readFileSync(resolve(root, "src/main.ts"), "utf8");
    expect(main).toContain('register("./sw.js")');

    expect(pngSize(resolve(root, "public/icon-192.png"))).toEqual({ width: 192, height: 192 });
    expect(pngSize(resolve(root, "public/icon-512.png"))).toEqual({ width: 512, height: 512 });
    expect(pngSize(resolve(root, "public/apple-touch-icon.png")).width).toBe(180);
    expect(pngSize(resolve(root, "public/favicon.png")).width).toBe(32);
  });

  it("copies the PWA files and stage 5 art into the production build when dist exists", () => {
    const dist = resolve(root, "dist");
    if (!existsSync(resolve(dist, "index.html"))) return;
    for (const file of [
      "manifest.webmanifest",
      "sw.js",
      "icon-192.png",
      "icon-512.png",
      "apple-touch-icon.png",
      "favicon.png",
      "assets/dreadnought.jpg",
      "assets/mech_sniper.png",
      "assets/mech_dreadnought.png",
    ]) {
      expect(existsSync(resolve(dist, file))).toBe(true);
    }
  });
});
