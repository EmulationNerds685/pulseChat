import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

function parseColor(raw: string): RGBA {
  const trimmed = raw.trim();
  const hexMatch = /^#([0-9a-fA-F]{6})$/.exec(trimmed);
  if (hexMatch) {
    const hex = hexMatch[1];
    return {
      r: parseInt(hex.slice(0, 2), 16),
      g: parseInt(hex.slice(2, 4), 16),
      b: parseInt(hex.slice(4, 6), 16),
      a: 1,
    };
  }

  const rgbMatch =
    /^rgb\(\s*(\d+)\s+(\d+)\s+(\d+)\s*\/\s*([0-9.]+)\s*\)$/.exec(trimmed);
  if (rgbMatch) {
    return {
      r: Number(rgbMatch[1]),
      g: Number(rgbMatch[2]),
      b: Number(rgbMatch[3]),
      a: Number(rgbMatch[4]),
    };
  }

  throw new Error(`Unsupported CSS color format: ${raw}`);
}

function composite(fg: RGBA, bg: RGBA): RGBA {
  const a = fg.a;
  return {
    r: Math.round(fg.r * a + bg.r * (1 - a)),
    g: Math.round(fg.g * a + bg.g * (1 - a)),
    b: Math.round(fg.b * a + bg.b * (1 - a)),
    a: 1,
  };
}

function relativeLuminance({ r, g, b }: RGBA): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(fg: RGBA, bg: RGBA): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function loadCssTokens(): Record<string, RGBA> {
  const cssPath = path.resolve(process.cwd(), "src/app/globals.css");
  const css = readFileSync(cssPath, "utf8");
  const rootMatch = /:root\s*\{([\s\S]*?)\}/.exec(css);
  if (!rootMatch) {
    throw new Error("Could not find :root block in src/app/globals.css");
  }

  const tokens: Record<string, RGBA> = {};
  const varRe = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  let match: RegExpExecArray | null;
  while ((match = varRe.exec(rootMatch[1])) !== null) {
    const [, name, value] = match;
    if (value.trim().startsWith("#") || value.trim().startsWith("rgb(")) {
      tokens[name] = parseColor(value);
    }
  }
  return tokens;
}

describe("WCAG 2.2 AA token contrast (src/app/globals.css)", () => {
  const tokens = loadCssTokens();

  const textPairs: Array<{ fg: string; bg: string; base?: string }> = [
    { fg: "--text-primary", bg: "--surface-canvas" },
    { fg: "--text-primary", bg: "--surface-base" },
    { fg: "--text-primary", bg: "--surface-raised" },
    { fg: "--text-primary", bg: "--accent-soft", base: "--surface-base" },
    { fg: "--text-secondary", bg: "--surface-canvas" },
    { fg: "--text-secondary", bg: "--surface-base" },
    { fg: "--text-secondary", bg: "--surface-raised" },
    { fg: "--text-muted", bg: "--surface-canvas" },
    { fg: "--text-muted", bg: "--surface-base" },
    { fg: "--text-muted", bg: "--surface-raised" },
    { fg: "--accent-text", bg: "--surface-canvas" },
    { fg: "--accent-text", bg: "--surface-base" },
    { fg: "--accent-on", bg: "--accent-base" },
    { fg: "--accent-on", bg: "--status-danger" },
    { fg: "--status-success", bg: "--surface-canvas" },
    { fg: "--status-success", bg: "--surface-base" },
    { fg: "--status-success", bg: "--status-success-soft", base: "--surface-canvas" },
    { fg: "--status-warning-text", bg: "--status-warning-soft", base: "--surface-canvas" },
    { fg: "--status-warning-text", bg: "--status-warning-soft", base: "--surface-base" },
    { fg: "--status-danger-text", bg: "--surface-canvas" },
    { fg: "--status-danger-text", bg: "--surface-base" },
    { fg: "--status-danger-text", bg: "--status-danger-soft", base: "--surface-canvas" },
    { fg: "--status-danger-text", bg: "--status-danger-soft", base: "--surface-base" },
  ];

  for (const pair of textPairs) {
    const label = pair.base
      ? `${pair.fg} on ${pair.bg} (over ${pair.base})`
      : `${pair.fg} on ${pair.bg}`;

    it(`meets >= 4.5:1 for text: ${label}`, () => {
      const bg = pair.base
        ? composite(tokens[pair.bg], tokens[pair.base])
        : tokens[pair.bg];
      const fg = tokens[pair.fg].a < 1 ? composite(tokens[pair.fg], bg) : tokens[pair.fg];
      const ratio = contrastRatio(fg, bg);
      expect(ratio, `${label} contrast was ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    });
  }

  const uiPairs: Array<{ fg: string; bg: string }> = [
    { fg: "--accent-hover", bg: "--surface-canvas" },
    { fg: "--accent-hover", bg: "--surface-base" },
    { fg: "--accent-hover", bg: "--surface-raised" },
    { fg: "--status-warning", bg: "--surface-canvas" },
    { fg: "--status-warning", bg: "--surface-base" },
    { fg: "--status-danger", bg: "--surface-canvas" },
    { fg: "--status-danger", bg: "--surface-base" },
  ];

  for (const pair of uiPairs) {
    it(`meets >= 3.0:1 for UI/focus: ${pair.fg} on ${pair.bg}`, () => {
      const ratio = contrastRatio(tokens[pair.fg], tokens[pair.bg]);
      expect(
        ratio,
        `${pair.fg} on ${pair.bg} contrast was ${ratio.toFixed(2)}:1`
      ).toBeGreaterThanOrEqual(3.0);
    });
  }
});
