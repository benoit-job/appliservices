import Svg, { Path, Rect } from "react-native-svg";
import type { Language } from "../../translations";

export function LanguageFlag({ language, width = 25, height = 17 }: { language: Language; width?: number; height?: number }) {
  if (language === "fr") {
    return (
      <Svg width={width} height={height} viewBox="0 0 30 20">
        <Rect width="10" height="20" fill="#1f3f99" />
        <Rect x="10" width="10" height="20" fill="#fff" />
        <Rect x="20" width="10" height="20" fill="#ed2939" />
      </Svg>
    );
  }

  if (language === "es") {
    return (
      <Svg width={width} height={height} viewBox="0 0 30 20">
        <Rect width="30" height="5" fill="#aa151b" />
        <Rect y="5" width="30" height="10" fill="#f1bf00" />
        <Rect y="15" width="30" height="5" fill="#aa151b" />
      </Svg>
    );
  }

  return (
    <Svg width={width} height={height} viewBox="0 0 30 20">
      <Rect width="30" height="20" fill="#012169" />
      <Path d="M0 0 30 20M30 0 0 20" stroke="#fff" strokeWidth="4" />
      <Path d="M0 0 30 20M30 0 0 20" stroke="#c8102e" strokeWidth="1.6" />
      <Path d="M15 0v20M0 10h30" stroke="#fff" strokeWidth="6" />
      <Path d="M15 0v20M0 10h30" stroke="#c8102e" strokeWidth="3" />
    </Svg>
  );
}
