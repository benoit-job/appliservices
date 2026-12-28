"use client";

import { useEffect, useState } from "react";
import { applyTheme, DEFAULT_THEME_ID, getTheme, THEME_STORAGE_KEY, themes, type ThemeId } from "../app/themes";
import { applyFont, DEFAULT_FONT_ID, fonts, FONT_STORAGE_KEY, getFont, type FontId } from "../app/fonts";
import type { Language } from "../app/translations";

type Props = {
  t: (key: string) => string;
  lang: Language;
  onLanguageChange: (language: Language) => void;
  loginMode?: boolean;
};

const languageOptions: { id: Language; flag: string; name: string }[] = [
  { id: "fr", flag: "/flags/fr.svg", name: "Français" },
  { id: "en", flag: "/flags/gb.svg", name: "English" },
  { id: "es", flag: "/flags/es.svg", name: "Español" },
];

export function ThemePicker({ t, lang, onLanguageChange, loginMode = false }: Props) {
  const [open, setOpen] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [activeId, setActiveId] = useState<ThemeId>(DEFAULT_THEME_ID);
  const [fontId, setFontId] = useState<FontId>(DEFAULT_FONT_ID);

  useEffect(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY) as ThemeId | null;
    const id = saved && themes.some((theme) => theme.id === saved) ? saved : DEFAULT_THEME_ID;
    setActiveId(id);
    applyTheme(id);
    const savedFont = localStorage.getItem(FONT_STORAGE_KEY);
    const nextFont = savedFont && fonts.some((font) => font.id === savedFont) ? savedFont as FontId : DEFAULT_FONT_ID;
    setFontId(nextFont);
    applyFont(nextFont);
  }, []);

  function selectTheme(id: ThemeId) {
    setActiveId(id);
    applyTheme(id);
    localStorage.setItem(THEME_STORAGE_KEY, id);
  }

  function selectFont(id: FontId) {
    setFontId(id);
    applyFont(id);
    localStorage.setItem(FONT_STORAGE_KEY, id);
  }

  return (
    <>
      <button
        type="button"
        className={`theme-picker-toggle${loginMode ? " login-mode" : ""}`}
        onClick={() => setOpen((value) => !value)}
        title={t("appearanceSettings")}
        aria-label={t("appearanceSettings")}
        aria-expanded={open}
      >
        <svg className="theme-picker-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /><circle cx="9" cy="6" r="2" /><circle cx="15" cy="12" r="2" /><circle cx="8" cy="18" r="2" /></svg>
      </button>

      <button
        type="button"
        className={`language-picker-toggle${loginMode ? " login-mode" : ""}`}
        onClick={() => setLanguageOpen((value) => !value)}
        title={t("language")}
        aria-label={t("language")}
        aria-expanded={languageOpen}
      >
        <svg className="language-globe-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.5 3.6 5.5 3.6 9s-1.1 6.5-3.6 9c-2.5-2.5-3.6-5.5-3.6-9S9.5 5.5 12 3Z" /></svg>
      </button>
      {languageOpen && (
        <div className={`language-picker-menu${loginMode ? " login-mode" : ""}`} role="group" aria-label={t("language")}>
          {languageOptions.map((option) => (
            <button
              key={option.id}
              type="button"
              className={lang === option.id ? "active" : ""}
              onClick={() => {
                onLanguageChange(option.id);
                setLanguageOpen(false);
              }}
              aria-label={option.name}
              aria-pressed={lang === option.id}
              title={option.name}
            >
              <img src={option.flag} alt="" />
            </button>
          ))}
        </div>
      )}

      <div className={`theme-picker-backdrop ${open ? "visible" : ""}${loginMode ? " login-mode" : ""}`} onClick={() => setOpen(false)} aria-hidden={!open} />

      <aside className={`theme-picker-panel ${open ? "open" : ""}${loginMode ? " login-mode" : ""}`} aria-label={t("appearanceSettings")}>
        <div className="theme-picker-head">
          <h3>{t("appearanceSettings")}</h3>
          <p>{t("appearanceDesc")}</p>
          <button type="button" className="theme-picker-close" onClick={() => setOpen(false)} aria-label={t("cancel")}>
            ✕
          </button>
        </div>
        <h4 className="theme-picker-section-title">{t("colorPalettes")}</h4>
        <div className="theme-picker-grid">
          {themes.map((theme) => (
            <button
              key={theme.id}
              type="button"
              className={`theme-picker-card ${activeId === theme.id ? "active" : ""}`}
              onClick={() => selectTheme(theme.id)}
            >
              <span className="theme-picker-swatches" aria-hidden="true">
                {theme.preview.map((color) => (
                  <span key={color} style={{ background: color }} />
                ))}
              </span>
              <span className="theme-picker-label">
                {theme.emoji} {t(theme.nameKey)}
              </span>
              {activeId === theme.id && <span className="theme-picker-check">✓</span>}
            </button>
          ))}
        </div>
        <p className="theme-picker-foot">{t("themeActive")}: {t(getTheme(activeId).nameKey)}</p>
        <div className="theme-picker-fonts">
          <label htmlFor="global-font-select">{t("fontPicker")}</label>
          <select id="global-font-select" value={fontId} onChange={(event) => selectFont(event.target.value as FontId)}>
            {fonts.map((font) => <option key={font.id} value={font.id}>{t(font.nameKey)}</option>)}
          </select>
          <span className="theme-picker-font-preview" style={{ fontFamily: getFont(fontId).family }}>{t("fontPreview")}</span>
        </div>
      </aside>
    </>
  );
}
