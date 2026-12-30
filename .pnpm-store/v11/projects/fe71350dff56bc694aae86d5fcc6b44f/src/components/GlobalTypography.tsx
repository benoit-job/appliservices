import { createContext, useContext, type ReactNode } from "react";
import {
  Platform,
  Text as NativeText,
  TextInput as NativeTextInput,
  type TextInputProps,
  type TextProps,
} from "react-native";

export type FontId = "system" | "sans" | "serif" | "rounded" | "mono";

export type FontDefinition = {
  id: FontId;
  nameKey: string;
  nativeFamily?: { ios?: string; android?: string; web?: string; default?: string };
};

export const DEFAULT_FONT_ID: FontId = "sans";
export const FONT_STORAGE_KEY = "koue_font";

export const fonts: FontDefinition[] = [
  { id: "system", nameKey: "fontSystem", nativeFamily: { ios: "System", android: "sans-serif", web: "system-ui", default: "sans-serif" } },
  { id: "sans", nameKey: "fontSans", nativeFamily: { ios: "Arial", android: "sans-serif-condensed", web: "Arial, sans-serif", default: "sans-serif" } },
  { id: "serif", nameKey: "fontSerif", nativeFamily: { ios: "Georgia", android: "serif", web: "Georgia, serif", default: "serif" } },
  { id: "rounded", nameKey: "fontRounded", nativeFamily: { ios: "Avenir Next", android: "casual", web: "Trebuchet MS, sans-serif", default: "sans-serif" } },
  { id: "mono", nameKey: "fontMono", nativeFamily: { ios: "Menlo", android: "monospace", web: "monospace", default: "monospace" } },
];

export function getNativeFontFamily(id: FontId) {
  const family = fonts.find((font) => font.id === id)?.nativeFamily;
  if (!family) return undefined;
  return family[Platform.OS as keyof typeof family] ?? family.default;
}

const FontContext = createContext<FontId>(DEFAULT_FONT_ID);

export function GlobalTypography({ fontId, children }: { fontId: FontId; children: ReactNode }) {
  return <FontContext.Provider value={fontId}>{children}</FontContext.Provider>;
}

function useFontFamily() {
  const id = useContext(FontContext);
  return getNativeFontFamily(id);
}

export function useAppFontFamily() {
  return useFontFamily();
}

export function AppText({ style, ...props }: TextProps) {
  const fontFamily = useFontFamily();
  return <NativeText {...props} style={[fontFamily ? { fontFamily } : undefined, style]} />;
}

export function AppTextInput({ style, ...props }: TextInputProps) {
  const fontFamily = useFontFamily();
  return <NativeTextInput {...props} style={[fontFamily ? { fontFamily } : undefined, style]} />;
}
