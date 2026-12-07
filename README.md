# pixel-hero

A Claude Code mod. A small pixel-art hero walks down a road in a side pane.
While Claude is working, the hero fights monsters; when the turn ends, the
hero celebrates and walks on.

![A turn in the pane: a walk, a fight, a question, a boss, a win](docs/preview.gif)

## What it does

| Claude is | The pane shows |
| --- | --- |
| idle | The hero walking, spear slung across the back |
| working | A fight: the hero thrusts, the monster lunges back, the hero springs aside |
| waiting on you | A guard: the hero raises a shield and the fight stands still until you answer |
| done with the turn | A short victory, then walking again |

![Walking, a fight with two allies, a guard, a boss, a victory](docs/states.png)

Left to right: walking, a fight with two subagents at work, a guard, a boss
late in a long turn, a victory.

- Three hits fell a monster, and the next drops in. Which one depends on what
  Claude is doing: a slime for a shell command, a bat for reading and
  searching, a ghost for writing files. Until a tool has had its say, they
  take turns. The label counts how many have fallen in this turn.
- A long turn brings bosses: after five monsters have fallen, the ones that
  follow wear a crown, and stand twice the size where the pane has room.
- Each subagent at work is an ally at the hero's side, a small mage in a
  pointed hat, up to three of them.
- The label under a guard says what is wanted: your permission, or an answer.
- When a tool call fails or is refused, the hero is struck and flashes red.
  Nothing else hurts the hero, so red always means something went wrong.
- The scene fills the pane, whatever its size.
- Drawn with half-block characters (`▀`), so it works in any terminal with
  24-bit color.

## Install

At the prompt of a Claude Code session:

```
/plugin install pixel-hero --marketplace bucky0112/pixel-hero
```

To run it from a clone instead, start Claude Code with
`claude --plugin-dir /path/to/pixel-hero`, or name the folder in
`CLAUDE_CODE_PLUGIN_DIRS` (in the `env` block of `~/.claude/settings.json`)
to load it in every session.

## Commands

| Command | What it does |
| --- | --- |
| `/hero` | Opens the pane |
| `/hero blocks` | Draws with half-block characters (the default) |
| `/hero image` | Draws a real picture, in terminals with the kitty graphics protocol |
| `/hero debug` | Says how frames are reaching the terminal |

The pane opens by itself in terminals 144 columns wide or more. In a narrower
one, run `/hero` once.

`/hero image` is smoother to look at but costly: where the terminal cannot
read the frame from a file, every frame is sent whole, several hundred
kilobytes four times a second, and may flicker.

## How it is built

| File | What is in it |
| --- | --- |
| `hooks/register.tsx` | The hooks: the pane, the `/hero` command, the clock |
| `hooks/hero-state.ts` | When the hero walks, fights and celebrates |
| `hooks/lineup.ts` | Which monster a tool brings on, and how many allies |
| `hooks/scene.ts` | The sprites, the landscape, and who stands where in each frame |
| `hooks/paint.ts` | The same scene as RGBA pixels, for `/hero image` |
| `hooks/projector.ts` | Getting a painted frame onto the terminal |

A sprite is a list of strings, one letter per color (`PALETTE` in
`scene.ts`), `.` for transparent. To change how the hero looks, edit the
strings.

## Develop

```
claude plugin validate .
claude plugin test .
```

The pictures on this page are drawn by the mod's own scenes. After a change
to how anything looks, draw them again (needs [Bun](https://bun.sh); the
second line, optional, makes the animation a third of the size):

```
bun scripts/preview.ts
gifsicle -O3 docs/preview.gif -o docs/preview.gif
```

## License

MIT
