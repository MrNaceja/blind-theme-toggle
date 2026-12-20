import { Moon, Sun } from "@keyline-icons/react";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { createBlindController } from "./blind-controller.ts";
import { EnumTheme, type EnumThemeValue } from "@/lib/enum/theme.ts";
import { oppositeTheme, readTheme, switchTheme, writeTheme } from "./theme.ts";

const CORD_BOX = { width: 160, height: 340 };

function BlindToggle() {
  const [theme, setTheme] = useState<EnumThemeValue>(readTheme);
  const themeRef = useRef(theme);

  const buttonRef = useRef<HTMLButtonElement>(null);
  const edgeRef = useRef<HTMLDivElement>(null);
  const slitRef = useRef<HTMLDivElement>(null);
  const haloRef = useRef<HTMLDivElement>(null);
  const hitRef = useRef<SVGPathElement>(null);
  const ropeRef = useRef<SVGPathElement>(null);
  const ropeLitRef = useRef<SVGPathElement>(null);
  const handleRef = useRef<SVGGElement>(null);
  const handleLitRef = useRef<SVGGElement>(null);

  useEffect(() => {
    const destroy = createBlindController(
      {
        button: buttonRef.current!,
        hit: hitRef.current!,
        edge: edgeRef.current!,
        slit: slitRef.current!,
        halo: haloRef.current!,
        rope: ropeRef.current!,
        ropeLit: ropeLitRef.current!,
        handle: handleRef.current!,
        handleLit: handleLitRef.current!,
      },
      {
        getTheme: () => themeRef.current,
        commit: (travel) =>
          switchTheme(() => {
            const next = oppositeTheme(themeRef.current);
            themeRef.current = next;
            writeTheme(next);
            // The new DOM must exist by the time the transition captures it.
            flushSync(() => setTheme(next));
          }, travel),
      },
    );
    return destroy;
  }, []);

  const action = theme === EnumTheme.DARK ? "Switch to light theme" : "Switch to dark theme";

  return (
    <>
      <div ref={edgeRef} className="edge" aria-hidden>
        <div ref={haloRef} className="edge-halo" />
        <div ref={slitRef} className="edge-slit" />
      </div>
      <div className="cord" style={{ width: CORD_BOX.width, height: CORD_BOX.height }}>
        <svg
          width={CORD_BOX.width}
          height={CORD_BOX.height}
          viewBox={`0 0 ${CORD_BOX.width} ${CORD_BOX.height}`}
          aria-hidden
        >
          <defs>
            <linearGradient
              id="cord-light"
              gradientUnits="userSpaceOnUse"
              x1="0"
              y1="0"
              x2="0"
              y2="300"
            >
              <stop offset="0" stopColor="#fff" />
              <stop offset="0.5" stopColor="#fff" stopOpacity="0.4" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <g transform={`translate(${CORD_BOX.width / 2} 0)`}>
            <path ref={ropeRef} className="cord-line" />
            <path ref={ropeLitRef} className="cord-line cord-line-lit" />
            <g ref={handleRef}>
              <circle className="handle-face" cx="0" cy="11" r="11" />
              <g ref={handleLitRef} className="handle-lit">
                <circle cx="0" cy="11" r="11" />
              </g>
              <g className="handle-icon" transform="translate(-7 4)">
                {theme === EnumTheme.DARK ? <Moon size={14} /> : <Sun size={14} />}
              </g>
            </g>
          </g>
        </svg>
      </div>
      {/* Invisible 24px band along the cord, to grab it anywhere. Unnamed: named elements are not hit-testable mid-transition. */}
      <svg className="cord-hit" width={CORD_BOX.width} height={CORD_BOX.height} aria-hidden>
        <g transform={`translate(${CORD_BOX.width / 2} 0)`}>
          <path ref={hitRef} className="cord-hit-line" />
        </g>
      </svg>
      {/* Outside the named cord: elements captured by a view transition are not hit-testable. */}
      <button ref={buttonRef} type="button" className="cord-handle" aria-label={action} />
    </>
  );
}

export { BlindToggle };
