# One Hole Off (差一格)

A beginner's LED stays dark, the code is right, and nobody is free to help. One photo of the breadboard, six taps,
and the page says which leg to move and shows why on the photo itself: the plastic turns to glass and the current
runs along the real wires until it stops.

Page: `breadboard.html`. Nothing leaves the device: no account, no server, no cloud model.

| Route | What it does |
| --- | --- |
| `#` | Two real photos that differ by one hole. Which lamp lights up? |
| `#check` | Check my own board: photo, six taps, one answer |
| `#practice` | Faults on a 3D board, to find by dragging legs |

So far it checks one circuit: one LED, one resistor, two wires to an Arduino.

## Who does what

- **The program** finds the board and every hole, reads the row numbers printed along its edges, cuts out the parts,
  follows wires and legs, computes the circuit and draws the X-ray.
- **The person** taps the six holes. Holes side by side are easy to mix up, so a small network looks at the same
  photo; where it is sure that the leg sits one row further, the page zooms in and asks "f26 or f27?".
- A leg nobody can see counts as right until somebody has looked. The page says so each time, and says where to look.
- With several legs wrong it goes from the pin on, one at a time, and says how many are left. When every leg was seen,
  no step puts the LED on the pin without its resistor. In a short circuit it first says to unplug the cable.
- Numbers that cannot be read: one question ("Is the hole in the yellow ring printed a20?").
- Rails of long boards are sometimes cut in the middle. Where that decides the answer, the page asks.
- Where the holes do not fit, the person taps the four corner holes; the grid is then pulled onto the real holes.
- After the answer, **3D** lifts the board out of the photo, to look at it from the side. Taken from the photo: the
  table, where the phone stood, every hole, the way of the two wires and the colours of the parts. Drawn from a model:
  the metal strips, the resistor and the lamp, standing in the holes that were marked. What the board hid stays dark.

## What was measured

**Labelled photos.** Ten photos by strangers, found on the web and labelled by hand, none of them used for training
(they are not in this repository). On eight of them the program is sure where the board is. On the ninth it asks the
person whether the holes fit, on the tenth it finds nothing and asks for the corners. On those eight:

| Question | Result |
| --- | --- |
| Right marks that were questioned | 0 of 133 |
| Marks one row off that were noticed | 142 of 212 (67%), always with the right hole named |
| Labelled holes that carry the name printed on the board | 141 of 141 |

**More photos from the web**, without labels, checked by eye:

| Question | Result |
| --- | --- |
| Real boards found | 36 of 46 for sure, 1 with a question, 9 not found (the page asks for the corners) |
| Row numbers read | 49 of 69 boards, all as printed. Not read: 11 small boards without rails and 9 others, 4 of them without print |
| Pictures without a breadboard taken for one | 0 of 21 |

These are not 69 independent boards: at least 12 come from one tutorial series, and some are the labelled photos again.
Most of them were looked at while the reader was being built.

**The advice**, checked against a second, separately written circuit check:

| Boards | Result |
| --- | --- |
| 600 with one leg a row off and another leg hidden | 470 light up after the first advice, 96 ask for a look at the hidden leg, 34 need one more step |
| 88 usual circuits with two legs a row off | all end in light |
| 60,000 with random legs | no advice puts the LED on the pin without its resistor; on 25 it only says "more than one leg is off" |

Not measured yet: photos that beginners take of their own boards, in a real workshop. Until then treat the numbers
as a good sign, not as proof.

## What it cannot do

Other circuits; chips; the end of a wire in the Arduino; a leg that is not pushed in; the long leg of an LED (it asks);
wrong code.

iPhone originals (HEIC): the page takes the file apart itself and hands the pieces to the browser's film decoder. Chrome on a
Mac has one, but nobody has tried it there yet. Where there is none, the page asks for a JPEG.

## Where things are

| Folder | Holds |
| --- | --- |
| `src/breadboard/core/` | The board, the circuit, lessons, faults, the diagnosis. No pixels. |
| `src/breadboard/vision/` | Finds the board and its holes; reads what is plugged in |
| `src/breadboard/photo/` | Careful reading of one photo, cut-out, lines along parts, the X-ray, the second look |
| `src/breadboard/scene/` | The 3D board of the practice page, and the one that stands up out of a photo |
| `scripts/breadboard-reader/` | How the network was trained, and how to train it again |
| `tests/breadboard-*.test.js` | `node --test tests/breadboard-*.test.js` |

The sample photo is "Multimeter probes on breadboard" by Zeroping, CC BY 4.0,
https://commons.wikimedia.org/wiki/File:Multimeter_probes_on_breadboard.jpg, with one leg moved by one hole.

## Next

1. A test set from a real room: 10 boards, 60 phone photos, faults known.
2. Five people with a board that does not work: do they find the fault, and how long does it take? The page to run it
   from: [one-hole-off-test.md](one-hole-off-test.md).
3. Then a second circuit.
