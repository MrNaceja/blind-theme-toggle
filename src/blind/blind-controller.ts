import {
  LIMIT,
  LINKS,
  advance,
  createBlind,
  distanceToRope,
  grab,
  isResting,
  nearestNode,
  pendantPosition,
  pendantTilt,
  readLight,
  resist,
  snapToRest,
  swing,
  unresist,
} from "./physics.ts";
import { EnumTheme, type EnumThemeValue } from "@/lib/enum/theme.ts";
import { oppositeTheme } from "./theme.ts";

// Feel: the programmatic tug (click, Enter, Space) and the hover nudge.
const AUTO_PULL = 108; // px, a bit past LIMIT
const AUTO_PULL_MS = 170;
const HOVER_NUDGE = 70; // px/s of initial speed
const TAP_SLOP = 6; // px of movement that still counts as a click
const GRAB_REACH = 12; // px around the cord that still grabs it (24px band)
const VIBRATE_MS = 8; // touch haptic when the pull crosses the limit
const HALO_HEIGHT = 380;
const LIGHT_REACH_ON_CORD = 1.35;
const MAX_FRAME_SECONDS = 0.05;

type Elements = {
  button: HTMLButtonElement;
  hit: SVGPathElement;
  edge: HTMLElement;
  slit: HTMLElement;
  halo: HTMLElement;
  rope: SVGPathElement;
  ropeLit: SVGPathElement;
  pendant: SVGGElement;
  pendantLit: SVGElement;
};

type Options = {
  getTheme: () => EnumThemeValue;
  // Applies the next theme; returns the running View Transition, if any.
  commit: (travel: number) => ViewTransition | null;
};

type Drag = {
  id: number;
  startX: number;
  startY: number;
  rawY: number;
  moved: boolean;
  touch: boolean;
  target: Element;
};

/**
 * Owns the animation loop and the pointer gesture. Every per-frame write goes
 * straight to the DOM (no React state); the loop stops when everything rests.
 */
function createBlindController(els: Elements, options: Options) {
  const blind = createBlind();
  const motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
  const fineHover = matchMedia("(hover: hover) and (pointer: fine)");

  let frame = 0;
  let lastTime = 0;
  let drag: Drag | null = null;
  let auto: { startTime: number; startDy: number } | null = null;
  let transition: ViewTransition | null = null;
  let edgeFrozen = false;
  let lightsCord = false;
  let engages = 0;

  function syncEdgeTarget() {
    const target = oppositeTheme(options.getTheme());
    els.edge.dataset.to = target;
    lightsCord = target === EnumTheme.LIGHT;
  }

  function render() {
    const pendant = pendantPosition(blind);
    // Smooth curve through the nodes: quadratic segments between link midpoints.
    const { xs, ys } = blind;
    let path = `M${xs[0]} ${ys[0]}`;
    for (let i = 1; i < LINKS; i++) {
      path += `Q${xs[i].toFixed(2)} ${ys[i].toFixed(2)} ${((xs[i] + xs[i + 1]) / 2).toFixed(2)} ${((ys[i] + ys[i + 1]) / 2).toFixed(2)}`;
    }
    path += `L${xs[LINKS].toFixed(2)} ${ys[LINKS].toFixed(2)}`;
    els.rope.setAttribute("d", path);
    els.ropeLit.setAttribute("d", path);
    els.hit.setAttribute("d", path);
    els.pendant.setAttribute(
      "transform",
      `translate(${pendant.x.toFixed(2)} ${pendant.y.toFixed(2)}) rotate(${pendantTilt(blind).toFixed(2)})`,
    );
    els.button.style.transform = `translate(${pendant.x}px, ${pendant.y}px)`;

    const light = readLight(blind);
    const litStrength = lightsCord ? light.intensity : 0;
    const pendantFalloff = Math.max(0, 1 - pendant.y / (light.reach * LIGHT_REACH_ON_CORD));
    els.ropeLit.style.opacity = String(litStrength * 0.9);
    els.pendantLit.style.opacity = String(litStrength * pendantFalloff);

    if (!edgeFrozen) {
      els.slit.style.transform = `scaleY(${light.open})`;
      els.halo.style.transform = `translateY(${light.slit}px) scaleY(${light.reach / HALO_HEIGHT})`;
      els.halo.style.opacity = String(light.intensity);
    }
  }

  function tick(now: number) {
    const seconds = Math.min(MAX_FRAME_SECONDS, (now - lastTime) / 1000);
    lastTime = now;
    blind.reduced = motionQuery.matches;
    if (auto) driveAuto(now);
    advance(blind, seconds);
    if (blind.engageCount !== engages) {
      engages = blind.engageCount;
      if (drag?.touch && !blind.reduced) navigator.vibrate?.(VIBRATE_MS);
    }
    render();

    if (!blind.held && isResting(blind)) {
      snapToRest(blind);
      render();
      frame = 0;
      return;
    }
    frame = requestAnimationFrame(tick);
  }

  function wake() {
    if (frame) return;
    lastTime = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function endTravel() {
    transition = null;
    edgeFrozen = false;
    syncEdgeTarget();
    render();
    wake();
  }

  function skipTransition() {
    if (!transition) return;
    transition.skipTransition();
    endTravel();
  }

  function commit() {
    const bottom = readLight(blind).slit;
    edgeFrozen = true;
    const running = options.commit(innerHeight - bottom);
    if (!running) {
      endTravel();
      return;
    }
    transition = running;
    // The callback is asynchronous: a grab before it runs read the old theme.
    void running.updateCallbackDone.then(() => {
      if (transition !== running) syncEdgeTarget();
    });
    void running.finished.finally(() => {
      if (transition === running) endTravel();
    });
  }

  function release(canCommit: boolean) {
    const committing = canCommit && blind.targetDy >= LIMIT;
    blind.held = false;
    drag = null;
    auto = null;
    delete els.button.dataset.grabbing;
    delete els.hit.dataset.grabbing;
    if (committing) commit();
    wake();
  }

  // Pointer position in anchor coordinates (the cord hangs from the top-center of its svg).
  function toLocal(event: PointerEvent) {
    const box = els.rope.ownerSVGElement!.getBoundingClientRect();
    return { x: event.clientX - (box.left + box.width / 2), y: event.clientY - box.top };
  }

  function startAuto() {
    skipTransition();
    syncEdgeTarget();
    grab(blind, LINKS);
    auto = { startTime: performance.now(), startDy: blind.dy };
    wake();
  }

  function driveAuto(now: number) {
    if (!auto) return;
    const progress = Math.min(1, (now - auto.startTime) / AUTO_PULL_MS);
    blind.targetDy = auto.startDy + (AUTO_PULL - auto.startDy) * progress;
    blind.targetDx = 0;
    if (progress >= 1) release(true);
  }

  // Holds the cord where it was touched (the pendant area holds the pendant), without a jump.
  function beginGrab(event: PointerEvent, target: Element, onPendant: boolean) {
    if (!event.isPrimary || event.button !== 0 || drag) return;
    skipTransition();
    syncEdgeTarget();
    auto = null;
    const point = toLocal(event);
    grab(blind, onPendant ? LINKS : nearestNode(blind, point.x, point.y).node);
    target.setPointerCapture(event.pointerId);
    (target as HTMLElement | SVGElement).dataset.grabbing = "";
    drag = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      rawY: unresist(blind.dy),
      moved: false,
      touch: event.pointerType === "touch",
      target,
    };
    wake();
  }

  function onPointerMove(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.id) return;
    if (event.buttons === 0 && event.pointerType === "mouse") {
      release(false);
      return;
    }
    const moveX = event.clientX - drag.startX;
    const moveY = event.clientY - drag.startY;
    blind.targetDy = resist(drag.rawY + moveY);
    blind.targetDx = swing(moveX);
    if (Math.hypot(moveX, moveY) > TAP_SLOP) drag.moved = true;
  }

  function onPointerUp(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.id) return;
    const isTap = !drag.moved;
    if (isTap) {
      release(false);
      startAuto();
    } else {
      release(true);
    }
  }

  // Cancel never commits.
  function onPointerCancel(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.id) return;
    release(false);
  }

  function onHidden() {
    if (document.hidden && drag) release(false);
  }

  function onPointerEnter() {
    if (!fineHover.matches || blind.held || transition || Math.abs(blind.dy) > 1) return;
    blind.vy += HOVER_NUDGE;
    wake();
  }

  // Holding Enter or Space repeats keydown (and click); one tug per press.
  let keyRepeat = false;
  const onKeyDown = (event: KeyboardEvent) => {
    keyRepeat = event.repeat;
  };

  // Keyboard and assistive tech click with detail 0; pointer clicks are handled above.
  function onClick(event: MouseEvent) {
    const repeated = keyRepeat;
    keyRepeat = false;
    if (event.detail === 0 && !drag && !auto && !repeated) startAuto();
  }

  // While a view transition runs, the page is not hit-testable: presses land on <html>.
  // Catch the ones that land on the pendant or the cord and treat them as a grab (which skips the transition).
  function onPressDuringTransition(event: PointerEvent) {
    if (!transition || event.target === button || event.target === els.hit) return;
    const box = button.getBoundingClientRect();
    const onPendant =
      event.clientX >= box.left &&
      event.clientX <= box.right &&
      event.clientY >= box.top &&
      event.clientY <= box.bottom;
    const point = toLocal(event);
    if (onPendant || distanceToRope(blind, point.x, point.y) <= GRAB_REACH) {
      beginGrab(event, onPendant ? button : els.hit, onPendant);
    }
  }

  const { button } = els;
  const onButtonDown = (event: PointerEvent) => beginGrab(event, button, true);
  const onCordDown = (event: PointerEvent) => beginGrab(event, els.hit, false);
  const grabbable = [button, els.hit] as const;

  window.addEventListener("pointerdown", onPressDuringTransition, true);
  button.addEventListener("pointerdown", onButtonDown);
  els.hit.addEventListener("pointerdown", onCordDown);
  for (const element of grabbable) {
    element.addEventListener("pointermove", onPointerMove as EventListener);
    element.addEventListener("pointerup", onPointerUp as EventListener);
    element.addEventListener("pointercancel", onPointerCancel as EventListener);
    element.addEventListener("lostpointercapture", onPointerCancel as EventListener);
  }
  button.addEventListener("pointerenter", onPointerEnter);
  button.addEventListener("click", onClick);
  button.addEventListener("keydown", onKeyDown);
  document.addEventListener("visibilitychange", onHidden);

  syncEdgeTarget();
  render();

  return function destroy() {
    cancelAnimationFrame(frame);
    frame = 0;
    window.removeEventListener("pointerdown", onPressDuringTransition, true);
    button.removeEventListener("pointerdown", onButtonDown);
    els.hit.removeEventListener("pointerdown", onCordDown);
    for (const element of grabbable) {
      element.removeEventListener("pointermove", onPointerMove as EventListener);
      element.removeEventListener("pointerup", onPointerUp as EventListener);
      element.removeEventListener("pointercancel", onPointerCancel as EventListener);
      element.removeEventListener("lostpointercapture", onPointerCancel as EventListener);
    }
    button.removeEventListener("pointerenter", onPointerEnter);
    button.removeEventListener("click", onClick);
    button.removeEventListener("keydown", onKeyDown);
    document.removeEventListener("visibilitychange", onHidden);
  };
}

export { createBlindController };
export type { Elements };
