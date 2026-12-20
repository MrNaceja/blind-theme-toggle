[Português](README.pt-BR.md) · **English**

# Blind theme toggle

An experiment: what if switching themes felt like pulling the cord of a window blind? The further you pull, the more light leaks through the gap at the top of the page. Let go past the limit and the new theme drops all the way down.

**[Try it in your browser](https://mrnaceja.github.io/blind-theme-toggle/)**

![A cord hanging from the top of the page is pulled twice: in the dark theme light leaks through the gap and the light theme drops down; then the reverse happens](docs/images/demo.gif)

| Pulling in the dark                                                                        | Halfway through                                                                    | Pulling in the light                                                                                          |
| ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| ![Dark theme with white light leaking from the top of the page](docs/images/pull-dark.png) | ![Light theme dropping over the dark one, with a lit edge](docs/images/switch.png) | ![Light theme with a shadow coming from the top, and the cord held by the middle](docs/images/pull-light.png) |

## 🚀 Running it

With [pnpm](https://pnpm.io/):

```sh
pnpm install
pnpm dev
```

## 🪟 What you can do

- **Pull and change your mind:** before the limit, the cord springs back and the light fades.
- **Grab it at any height:** by the tip or the middle, the same pull gives the same light.
- **Catch the cord mid-switch:** the transition is interrupted and the gesture carries on.
- **Click, or use Enter and Space:** the cord tugs itself and the theme switches.

## 🧠 How it works

**The light follows your hand, not the cord.** The pull is a single number, separate from the simulation. The gap, the light, the limit and the switch read only that number, so the swing of the cord never makes the light flicker.

**The cord is a chain of 14 links** with Verlet integration and a fixed time step. It stretches above the point you hold, hangs loose below it, and stops using frames once it rests.

**The drop uses the [View Transition API](https://developer.mozilla.org/docs/Web/API/View_Transition_API).** It starts at the exact height the gap was. The clip of the new theme and the lit edge read the same animated CSS property (`--drop`). Animated separately, they drifted apart and let a strip of the old theme show.

**Nothing goes through React state on each frame.** The controller writes straight to the DOM, and React only steps in when the theme changes.

## 🎛️ Tuning the feel

| What                                                         | Where                                                                   |
| ------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Limit, gap height, spring, gravity and stiffness of the cord | top of [`src/blind/physics.ts`](src/blind/physics.ts)                   |
| Reach and intensity of the light                             | `readLight`, in the same file                                           |
| Automatic tug, grab area and vibration                       | top of [`src/blind/blind-controller.ts`](src/blind/blind-controller.ts) |
| Duration and curve of the drop                               | `--travel-ms` and `--travel-ease` in [`src/app.css`](src/app.css)       |

## ⚠️ Limits

- It is a prototype, with no automated tests. It was checked in Chrome; Safari and Firefox were not tested.
- Without View Transitions support, or with reduced motion enabled in the system, the theme switches instantly.
- Holding Space until the key repeats does not switch the theme; a normal press does.
- The vibration past the limit only happens on touch, in browsers with the Vibration API.

## 🧩 Built with

React, TypeScript, Tailwind CSS v4 and [Vite+](https://viteplus.dev/). The demo interface uses [shadcn.io](https://www.shadcn.io/) components on [Base UI](https://base-ui.com/) and [Keyline](https://keylineicons.com/) icons. The blind uses no animation library.

Inspired by the [beUI theme toggle](https://beui.dev/components/motion/theme-toggle) and the [Kokonut UI Pull Cord](https://kokonutui.com/docs/components/pull-cord).
