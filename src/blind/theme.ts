import { EnumTheme, type EnumThemeValue } from "@/lib/enum/theme.ts";

const THEME_KEY = "theme";

function oppositeTheme(theme: EnumThemeValue): EnumThemeValue {
  return theme === EnumTheme.DARK ? EnumTheme.LIGHT : EnumTheme.DARK;
}

// The inline script in index.html already set the class before first paint.
function readTheme(): EnumThemeValue {
  return document.documentElement.classList.contains("dark") ? EnumTheme.DARK : EnumTheme.LIGHT;
}

function writeTheme(theme: EnumThemeValue) {
  document.documentElement.classList.toggle("dark", theme === EnumTheme.DARK);
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Private mode or blocked storage: the theme still changes for this visit.
  }
}

function prefersReducedMotion() {
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Applies the theme through a View Transition that reveals it from the top.
 * `travel` is the distance, in px, from the slit to the bottom of the viewport:
 * the CSS reveal and the luminous edge both read it. Without View Transition
 * support, or with reduced motion, the switch is immediate (returns null).
 */
function switchTheme(apply: () => void, travel: number) {
  const root = document.documentElement;
  // Component color transitions would run on the new snapshot; keep them off during the switch.
  const applyQuietly = () => {
    root.classList.add("theme-switching");
    apply();
  };

  if (!document.startViewTransition || prefersReducedMotion()) {
    applyQuietly();
    root.getBoundingClientRect(); // flush styles so no transition starts
    root.classList.remove("theme-switching");
    return null;
  }
  root.style.setProperty("--travel", `${travel}px`);
  const transition = document.startViewTransition(applyQuietly);
  // Grabbing the cord skips the transition, which rejects `ready`: expected, not an error.
  transition.ready.catch(() => {});
  void transition.finished.finally(() => root.classList.remove("theme-switching"));
  return transition;
}

export { oppositeTheme, readTheme, switchTheme, writeTheme };
