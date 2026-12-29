import { createContext, useContext, type ReactNode } from "react";
import {
  Text as NativeText,
  TextInput as NativeTextInput,
  type TextInputProps,
  type TextProps,
} from "react-native";

export type FontId = "system" | "sans" | "serif" | "rounded" | "mono";

export type FontDefinition = {
  id: FontId;
  nameKey: string;
  nativeFamily?: string;
};

export const DEFAULT_FONT_ID: FontId = "sans";
export const FONT_STORAGE_KEY = "koue_font";

export const fonts: FontDefinition[] = [
  { id: "system", nameKey: "fontSystem" },
  { id: "sans", nameKey: "fontSans", nativeFamily: "sans-serif" },
  { id: "serif", nameKey: "fontSerif", nativeFamily: "serif" },
  { id: "rounded", nameKey: "fontRounded", nativeFamily: "sans-serif-rounded" },
  { id: "mono", nameKey: "fontMono", nativeFamily: "monospace" },
];

const FontContext = createContext<FontId>(DEFAULT_FONT_ID);

export function GlobalTypography({ fontId, children }: { fontId: FontId; children: ReactNode }) {
  return <FontContext.Provider value={fontId}>{children}</FontContext.Provider>;
}

function useFontFamily() {
  const id = useContext(FontContext);
  return fonts.find((font) => font.id === id)?.nativeFamily;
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
