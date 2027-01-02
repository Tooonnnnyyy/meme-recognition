# One Hole Off (差一格)

A beginner's LED stays dark, the code is right, and nobody is free to help. One photo of the breadboard, six taps,
and the page says which leg to move and shows why on the photo itself: the plastic turns to glass and the current
runs along the real wires until it stops.

Page: `breadboard.html`. Nothing leaves the device: no account, no server, no cloud model.

| Route | What it does |
| --- | --- |
| `#` | Two real photos that differ by one hole. Which lamp lights up? |
| `#check` | Check my own board: photo, six taps, one answer. Or look inside any board: touch a hole, see what it is joined to |
| `#practice` | Faults on a 3D board, to find by dragging legs. A hint is only given when it is true for that very fault |

So far it checks one circuit: one LED, one resistor, two wires to an Arduino. Which holes are joined it shows on any board.

## Who does what

- **The program** finds the board and every hole, reads the row numbers printed along its edges, cuts out the parts,
  follows wires and legs, computes the circuit and draws the X-ray.
- **The person** taps the six holes. Holes side by side are easy to mix up, so a small network looks at the same
  photo; where it is sure that the leg sits one row further, the page zooms in and asks "f26 or f27?".
- A leg nobody can see counts as right until somebody has looked. The page says so each time, and says where to look.
- With several legs wrong it goes from the pin on, one at a time, and says how many are left. When every leg was seen,
  no step puts the LED on the pin without its resistor. In a short circuit it first says to unplug the cable.
- Numbers that cannot be read: one question ("Is the hole in the yellow ring printed a20?"). If not, the person taps two
  holes by their number, or says what two ringed holes are called, and the page counts on from there. Some boards print 0
  on their second row; the first one is then called "the hole before a0". Others carry two sets of numbers that run against
  each other, one for each way to hold the board: there a hole goes by the number on its own side.
- Rails of long boards are sometimes cut in the middle. Where that decides the answer, the page asks. Rails that were not
  seen in the photo are not drawn; if their colours could not be read, the page says "the outer row of holes beside j" instead of "red".
- Where the holes do not fit, the person taps the four corner holes; the grid is then pulled onto the real holes.
- After the answer the person can say "It is not in f27". The page then asks where that leg really is.
- A wire is followed by its own colour. Two wires are not led to one and the same place; where a wire is lost, its line stops.
- **X-ray** works on any board, whatever is built on it: the plastic of the whole board turns to glass, and under the hole
  that is touched the metal lights up ("a26 to e26 are one piece of metal"). It shows which holes are joined, not whether the
  circuit is right. Whether a long rail is cut in the middle it cannot see, so it says to look.
- After the answer, and under X-ray, **3D** lifts the board out of the photo, to look at it from the side. Taken from the photo: the
  table, where the phone stood, every hole, the way of the two wires to where they leave the picture, and the colours of
  the parts. Made up: how high the wires run. Drawn from a model: the metal strips, the resistor and the lamp, standing in
  the holes that were marked. What the board hid stays dark. Where nobody marked any legs, the parts stay a flat picture and
  fade when the board is seen from the side.

## What was measured

All photos below were found on the web; none is in this repository and none was used for training. They were decoded by
Chromium, as the page does it.

**Ten photos labelled by hand.** The program finds all ten boards. On one it cannot read the row numbers and asks.

| Question | Result |
| --- | --- |
| Labelled holes that carry the name printed on the board | 157 of 157, on the nine boards whose numbers were read |
| Right marks that the second look questioned | 1 of 172. In the photo that hole is empty, so the label is probably wrong |
| Marks one row off that the second look noticed | 162 of 272 (60%), 161 times with the right hole named |

**Sixty photos nobody had looked at before**, 43 with a board and 17 without. At that time the program found 36 boards and
was sure of 27: 20 of these had every hole right, 6 missed or added rows at one end, 1 was wrong; rails included, 15 of the
27 were right in everything. It was sure of no picture without a board. What went wrong there was then repaired, so the
numbers of today are no fair test any more: on the same photos it now finds 38 boards and is sure of 34.

Those 34 were then looked at enlarged by a second AI agent that had not built the page:

| What the page shows on the 34 photos | Agrees with the photo |
| --- | --- |
| A ring on every hole of the strip that can be seen, and none beside a hole | 34 of 34 |
| Row numbers it claims to have read (on the other 7 photos it asks) | 27 of 27 |
| Rails it draws, out of 64 that are there | 58 of 58 |
| Colours of the rails it names | 49 of 49 |

**Changed copies of such photos**: turned, dark, blurred, small and so on, the program was sure of 210 of 220, and one of
the 210 was wrong. Seen from the side, 66 views: sure of 65, none wrong. Of 81 more pictures without a board it was sure of none.

**Older photos**, looked at many times while the program was built: 39 of 46 boards found (the other seven show the back of
a board, a ribbon of wires, a perforated board or are thumbnails), 0 of 21 pictures without a board taken for one. At
least 12 of the 46 come from one tutorial series, and ten are the labelled ones again.

Where the program is not sure, the page asks whether the dots fit; where it finds nothing, it asks for the four corners.

**The advice**, checked against a second, separately written circuit check:

| Boards | Result |
| --- | --- |
| 600 with one leg a row off and another leg hidden | 470 light up after the first advice, 96 ask for a look at the hidden leg, 34 need one more step |
| 88 usual circuits with two legs a row off | all end in light |
| 60,000 with random legs | no advice puts the LED on the pin without its resistor; on 25 it only says "more than one leg is off" |

Not measured yet: photos that beginners take of their own boards, in a real workshop. Until then treat the numbers
as a good sign, not as proof.

## What it cannot do

Say whether another circuit is right; chips; the end of a wire in the Arduino; a leg that is not pushed in; the long leg of an LED (it asks);
wrong code.

On a crowded board the last part of a wire's line can follow a neighbour. The advice does not depend on it: that is worked
out from the six holes alone.

Where an end of the board is hidden and no row number can be read, the page may count a few rows too many there: 4 times in 176
pictures with an end or the middle cut off or covered. The metal strips under the real holes are still right. Of the 43 boards
above it does not find 5 by itself, most of them steep or crowded; there the four corner holes have to be tapped.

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
