import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { getTheme, themes, type ThemeColors, type ThemeId } from "../../themes";
import { AppText as Text, fonts, type FontId } from "./GlobalTypography";
import { LanguageFlag } from "./LanguageFlag";
import type { Language } from "../../translations";

type Props = {
  open: boolean;
  activeId: ThemeId;
  colors: ThemeColors;
  fontId: FontId;
  lang: Language;
  t: (key: string) => string;
  onToggle: () => void;
  onClose: () => void;
  onSelect: (id: ThemeId) => void;
  onSelectFont: (id: FontId) => void;
  onLanguageChange: (language: Language) => void;
};

const languageOptions: { id: Language; name: string }[] = [
  { id: "fr", name: "Français" },
  { id: "en", name: "English" },
  { id: "es", name: "Español" },
];

export function ThemePicker({ open, activeId, colors, fontId, lang, t, onToggle, onClose, onSelect, onSelectFont, onLanguageChange }: Props) {
  const slide = useRef(new Animated.Value(320)).current;
  const [languageOpen, setLanguageOpen] = useState(false);

  useEffect(() => {
    Animated.spring(slide, {
      toValue: open ? 0 : 320,
      useNativeDriver: true,
      friction: 9,
      tension: 70,
    }).start();
  }, [open, slide]);

  const styles = createStyles(colors);

  return (
    <>
      {open && <Pressable style={styles.backdrop} onPress={onClose} />}
      <Pressable style={styles.toggle} onPress={onToggle} accessibilityLabel={t("appearanceSettings")}>
        <Text style={styles.toggleIcon}>Aa</Text>
      </Pressable>
      <Pressable
        style={styles.languageToggle}
        onPress={() => setLanguageOpen((value) => !value)}
        accessibilityLabel={t("language")}
        accessibilityRole="button"
        accessibilityState={{ expanded: languageOpen }}
      >
        <LanguageFlag language={lang} />
      </Pressable>
      {languageOpen && (
        <View style={styles.languageMenu} accessibilityRole="menu" accessibilityLabel={t("language")}>
          {languageOptions.map((option) => (
            <Pressable
              key={option.id}
              style={[styles.languageOption, lang === option.id && styles.languageOptionActive]}
              onPress={() => {
                onLanguageChange(option.id);
                setLanguageOpen(false);
              }}
              accessibilityRole="menuitem"
              accessibilityLabel={option.name}
              accessibilityState={{ selected: lang === option.id }}
            >
              <LanguageFlag language={option.id} />
            </Pressable>
          ))}
        </View>
      )}
      <Animated.View style={[styles.panel, { transform: [{ translateX: slide }] }]}>
        <ScrollView contentContainerStyle={styles.panelContent} showsVerticalScrollIndicator={false}>
          <View style={styles.head}>
            <Text style={styles.title}>{t("appearanceSettings")}</Text>
            <Text style={styles.desc}>{t("appearanceDesc")}</Text>
            <Pressable style={styles.close} onPress={onClose}>
              <Text style={styles.closeText}>x</Text>
            </Pressable>
          </View>
          <Text style={styles.sectionHeading}>{t("colorPalettes")}</Text>
          <View style={styles.grid}>
            {themes.map((theme) => (
              <Pressable
                key={theme.id}
                style={[styles.card, activeId === theme.id && styles.cardActive]}
                onPress={() => onSelect(theme.id)}
              >
                <View style={styles.swatches}>
                  {theme.preview.map((color) => (
                    <View key={color} style={[styles.swatch, { backgroundColor: color }]} />
                  ))}
                </View>
                <Text style={styles.label}>
                  {theme.emoji} {t(theme.nameKey)}
                </Text>
                {activeId === theme.id && <Text style={styles.check}>OK</Text>}
              </Pressable>
            ))}
          </View>
          <Text style={styles.foot}>
            {t("themeActive")}: {t(getTheme(activeId).nameKey)}
          </Text>
          <View style={styles.fontSection}>
            <Text style={styles.fontHeading}>{t("fontPicker")}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.fontOptions}>
              {fonts.map((font) => (
                <Pressable
                  key={font.id}
                  style={[styles.fontOption, fontId === font.id && styles.fontOptionActive]}
                  onPress={() => onSelectFont(font.id)}
                >
                  <Text style={[styles.fontLabel, font.nativeFamily ? { fontFamily: font.nativeFamily } : undefined]}>{t(font.nameKey)}</Text>
                  {fontId === font.id && <Text style={styles.check}>✓</Text>}
                </Pressable>
              ))}
            </ScrollView>
            <Text style={styles.fontPreview}>{t("fontPreview")}</Text>
          </View>
        </ScrollView>
      </Animated.View>
    </>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    backdrop: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: "rgba(0,0,0,0.35)",
      zIndex: 2000,
    },
    toggle: {
      position: "absolute",
      right: 0,
      top: "50%",
      marginTop: -24,
      width: 44,
      height: 48,
      borderTopLeftRadius: 12,
      borderBottomLeftRadius: 12,
      backgroundColor: c.blue,
      alignItems: "center",
      justifyContent: "center",
      zIndex: 2001,
      shadowColor: "#000",
      shadowOpacity: 0.2,
      shadowRadius: 8,
      elevation: 8,
    },
    languageToggle: {
      position: "absolute",
      right: 0,
      top: "50%",
      marginTop: -68,
      width: 44,
      height: 38,
      borderTopLeftRadius: 11,
      borderBottomLeftRadius: 11,
      backgroundColor: c.blue,
      alignItems: "center",
      justifyContent: "center",
      zIndex: 2003,
      elevation: 9,
    },
    languageMenu: {
      position: "absolute",
      right: 50,
      top: "50%",
      marginTop: -68,
      flexDirection: "row",
      gap: 5,
      padding: 5,
      borderRadius: 11,
      borderWidth: 1,
      borderColor: c.line,
      backgroundColor: c.surface,
      zIndex: 2004,
      elevation: 10,
    },
    languageOption: { width: 34, height: 30, alignItems: "center", justifyContent: "center", borderRadius: 7, borderWidth: 1, borderColor: "transparent" },
    languageOptionActive: { borderColor: c.blue, backgroundColor: c.primaryLight },
    toggleIcon: { color: c.onPrimary, fontWeight: "900", fontSize: 16, letterSpacing: -1 },
    panel: {
      position: "absolute",
      right: 0,
      top: 0,
      bottom: 0,
      width: 308,
      backgroundColor: c.surface,
      borderLeftWidth: 1,
      borderLeftColor: c.line,
      zIndex: 2002,
      padding: 18,
      shadowColor: "#000",
      shadowOpacity: 0.18,
      shadowRadius: 20,
      elevation: 16,
    },
    head: { gap: 4, paddingRight: 28 },
    panelContent: { gap: 11, paddingBottom: 20 },
    title: { fontSize: 18, fontWeight: "900", color: c.text },
    desc: { color: c.muted, fontSize: 13, lineHeight: 18 },
    close: { position: "absolute", top: 0, right: 0, padding: 6 },
    closeText: { color: c.muted, fontSize: 16, fontWeight: "800" },
    sectionHeading: { color: c.muted, fontSize: 11, fontWeight: "800", letterSpacing: 0.7, textTransform: "uppercase", marginTop: 3 },
    grid: { gap: 7 },
    card: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingVertical: 9,
      paddingHorizontal: 11,
      borderRadius: 10,
      borderWidth: 1.5,
      borderColor: c.line,
      backgroundColor: c.bg,
    },
    cardActive: { borderColor: c.blue, backgroundColor: c.primaryLight },
    swatches: { flexDirection: "row", gap: 4 },
    swatch: { width: 16, height: 16, borderRadius: 999 },
    label: { flex: 1, color: c.text, fontWeight: "700", fontSize: 13 },
    check: { color: c.blue, fontWeight: "900", fontSize: 12 },
    foot: { color: c.muted, fontSize: 12, fontWeight: "700" },
    fontSection: { gap: 8, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 12 },
    fontHeading: { color: c.text, fontSize: 14, fontWeight: "800" },
    fontOptions: { gap: 7, paddingRight: 4 },
    fontOption: { minHeight: 38, flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, borderWidth: 1, borderColor: c.line, borderRadius: 9, backgroundColor: c.bg },
    fontOptionActive: { borderColor: c.blue, backgroundColor: c.primaryLight },
    fontLabel: { color: c.text, fontSize: 13, fontWeight: "600" },
    fontPreview: { color: c.muted, fontSize: 12 },
  });
}
