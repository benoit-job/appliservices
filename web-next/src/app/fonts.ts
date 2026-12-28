export type FontId = "system" | "sans" | "serif" | "rounded" | "mono";

export type FontDefinition = {
  id: FontId;
  nameKey: string;
  family: string;
};

export const DEFAULT_FONT_ID: FontId = "sans";
export const FONT_STORAGE_KEY = "koue_font";

export const fonts: FontDefinition[] = [
  { id: "system", nameKey: "fontSystem", family: "Arial, Helvetica, sans-serif" },
  { id: "sans", nameKey: "fontSans", family: "'Trebuchet MS', Arial, sans-serif" },
  { id: "serif", nameKey: "fontSerif", family: "Georgia, 'Times New Roman', serif" },
  { id: "rounded", nameKey: "fontRounded", family: "'Arial Rounded MT Bold', 'Trebuchet MS', sans-serif" },
  { id: "mono", nameKey: "fontMono", family: "'Courier New', monospace" },
];

export function getFont(id: string): FontDefinition {
  return fonts.find((font) => font.id === id) ?? fonts[0];
}

export function applyFont(id: string) {
  if (typeof document === "undefined") return;
  const font = getFont(id);
  document.documentElement.style.setProperty("--app-font", font.family);
  document.documentElement.dataset.font = font.id;
}
