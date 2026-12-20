const EnumTheme = {
  LIGHT: "light",
  DARK: "dark",
} as const;

type EnumThemeKey = keyof typeof EnumTheme;
type EnumThemeValue = (typeof EnumTheme)[EnumThemeKey];

export { EnumTheme, type EnumThemeKey, type EnumThemeValue };
