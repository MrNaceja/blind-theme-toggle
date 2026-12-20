**Português** · [English](README.en.md)

# Blind theme toggle

Um experimento: e se trocar de tema fosse como puxar a cordinha de uma persiana? Quanto mais você puxa, mais luz vaza pela fresta no topo da página. Ao soltar depois do limite, o novo tema desce até embaixo.

**[Experimente no navegador](https://mrnaceja.github.io/blind-theme-toggle/)**

![Uma corda pendurada no topo da página é puxada duas vezes: no tema escuro a luz vaza pela fresta e o tema claro desce; depois acontece o inverso](docs/images/demo.gif)

| Puxando no escuro                                                                  | No meio da troca                                                                     | Puxando no claro                                                                                  |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| ![Tema escuro com luz branca vazando do topo da página](docs/images/pull-dark.png) | ![Tema claro descendo sobre o escuro, com a borda iluminada](docs/images/switch.png) | ![Tema claro com sombra saindo do topo, e a corda segurada pelo meio](docs/images/pull-light.png) |

## 🚀 Rodando

Com [pnpm](https://pnpm.io/):

```sh
pnpm install
pnpm dev
```

## 🪟 O que dá para fazer

- **Puxar e desistir:** antes do limite, a corda volta com mola e a luz se apaga.
- **Agarrar em qualquer altura:** pela ponta ou pelo meio, a mesma puxada dá a mesma luz.
- **Pegar a corda no meio da troca:** a transição é interrompida e o gesto continua.
- **Clicar, ou usar Enter e Espaço:** a corda dá um puxão sozinha e o tema troca.

## 🧠 Como funciona

**A luz segue a mão, não a corda.** A puxada é um número só, separado da simulação. A fresta, a luz, o limite e a troca leem apenas esse número, então o balanço da corda nunca faz a luz tremer.

**A corda é uma cadeia de 14 elos** com integração de Verlet e passo de tempo fixo. Ela estica acima do ponto segurado, pende solta abaixo dele e para de consumir quadros quando repousa.

**A descida usa a [View Transition API](https://developer.mozilla.org/docs/Web/API/View_Transition_API).** Ela começa na altura exata em que a fresta estava. O recorte do novo tema e a borda iluminada leem a mesma propriedade CSS animada (`--drop`). Animados em separado, eles saíam de passo e deixavam aparecer uma faixa do tema antigo.

**Nada passa pelo estado do React a cada quadro.** O controlador escreve direto no DOM, e o React só entra quando o tema muda.

## 🎛️ Ajustando a sensação

| O quê                                                        | Onde                                                                     |
| ------------------------------------------------------------ | ------------------------------------------------------------------------ |
| Limite, altura da fresta, mola, gravidade e rigidez da corda | topo de [`src/blind/physics.ts`](src/blind/physics.ts)                   |
| Alcance e intensidade da luz                                 | `readLight`, no mesmo arquivo                                            |
| Puxão automático, área de agarrar e vibração                 | topo de [`src/blind/blind-controller.ts`](src/blind/blind-controller.ts) |
| Duração e curva da descida                                   | `--travel-ms` e `--travel-ease` em [`src/app.css`](src/app.css)          |

## ⚠️ Limites

- É um protótipo, sem testes automatizados. Foi conferido no Chrome; Safari e Firefox não foram testados.
- Sem suporte a View Transitions, ou com movimento reduzido ativado no sistema, o tema troca na hora.
- Segurar Espaço até a tecla repetir não troca o tema; um toque normal, sim.
- A vibração ao passar do limite só existe no toque, em navegadores com a Vibration API.

## 🧩 Feito com

React, TypeScript, Tailwind CSS v4 e [Vite+](https://viteplus.dev/). A interface de demonstração usa componentes do [shadcn.io](https://www.shadcn.io/) sobre [Base UI](https://base-ui.com/) e ícones [Keyline](https://keylineicons.com/). A persiana não usa biblioteca de animação.

Inspirações: o [theme toggle do beUI](https://beui.dev/components/motion/theme-toggle) e o [Pull Cord do Kokonut UI](https://kokonutui.com/docs/components/pull-cord).
