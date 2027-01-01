# Try One Hole Off with five people

中文一句话：五个人，每人两块预先插错的板子，一块用页面，一块不用，看灯能不能亮、花了几分钟。

**The question:** does the page help a beginner find the mistake in their own wiring? About 75 minutes for five people.

## Get ready

- Two Arduino boards that keep pin 13 on (the page has the code: "Copy the test code"), two half-size breadboards, two LEDs,
  two 220 Ω resistors, four wires, one phone with the page open.
- The right circuit: pin 13 to a10, resistor c10 and c15, LED long leg d15 and short leg d16, GND to a16. It lights up.
- Ask your instructor which ethics rules apply to tests in the course. Photos show boards and hands, no faces.
- Plant each mistake once yourself and check what the page says. Do not plant a short circuit.

| | Change in the right circuit | The page should say |
| --- | --- | --- |
| A | Resistor leg from c15 to c14 | Move the resistor leg from c14 to c15. |
| B | Swap the two legs of the LED | Turn the LED round. |
| C | GND wire from a16 to f16 | Move the GND wire from f16 to e16. |
| D | Short leg of the LED from d16 to e15 | Move the short leg of the LED from e15 to e16. |
| E | GND wire from a16 to the blue rail beside a | Move the GND wire from the blue rail beside a to a16. |

## The order

Every mistake is tried once with the page and once without, and not everybody starts with the page.

| Person | First board | Second board |
| --- | --- | --- |
| 1 | A with the page | B without |
| 2 | C without | B with the page |
| 3 | C with the page | D without |
| 4 | E without | D with the page |
| 5 | E with the page | A without |

## With each person

1. Before anything else, give them an empty board: "Show me two holes that are joined under the plastic, and two that are
   not." Write down if it was right.
2. "This lamp should light up and it does not. The code is right, the mistake is in the wiring. Please make it light up, and
   say aloud what you are thinking." Without the page they may search the web. Nobody helps.
3. Stop after 8 minutes.
4. After the second board, ask the question from step 1 again.

Write down for each board: lit or not, minutes, legs moved, and the sentence or button where they got stuck. Keep the photos they
took, with the true holes: they are the first photos by beginners and belong in the test set.
[Usability Copilot](usability-copilot.md) can note the moments while you watch.

## Decide before you start

- Go on if at least 4 of the 5 boards light up with the page, and more than without it.
- Otherwise fix the place where most people got stuck, and try again with five new people.

Five people show where the page fails. They do not prove how much it helps.
