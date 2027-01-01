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

- **The program** finds the board and every hole, cuts out the parts, follows wires and legs, computes the circuit
  and draws the X-ray.
- **The person** taps the six holes. Holes side by side are easy to mix up, so a small network looks at the same
  photo; where it is sure that the leg sits one row further, the page zooms in and asks "f26 or f27?".
- A leg nobody can see stays open: the page says where to look instead of guessing.
- With several legs wrong it goes from the pin on, one at a time, and says how many are left.
- Where the holes do not fit, the person taps the four corner holes; the grid is then pulled onto the real holes.

## What was measured

Ten photos by strangers, found on the web and labelled by hand, none of them used for training (they are not in this
repository). On eight of them the program was sure where the board is; the first three numbers are from those eight.
On the ninth it asks the person whether the holes fit, on the tenth it finds nothing and asks for the corners.

| Question | Result |
| --- | --- |
| Right marks that were questioned | 0 of 133 |
| Marks one row off that were noticed | 142 of 212 (67%), always with the right hole named |
| Row numbers as printed | 6 of 8 photos; in 2 a covered end of the board shifted them by 6 to 8 rows ("Something off?" corrects it) |
| Pictures without a breadboard taken for one | 0 of 22 (14 everyday pictures; 8 drawn: windows, perforated boards, a keyboard, noise) |

Not measured yet: photos that beginners take of their own boards, in a real workshop. Until then treat the numbers
as a good sign, not as proof.

## What it cannot do

Other circuits; chips; the end of a wire in the Arduino; a leg that is not pushed in; the long leg of an LED (it asks);
wrong code. HEIC files do not open in Chrome.

## Where things are

| Folder | Holds |
| --- | --- |
| `src/breadboard/core/` | The board, the circuit, lessons, faults, the diagnosis. No pixels. |
| `src/breadboard/vision/` | Finds the board and its holes; reads what is plugged in |
| `src/breadboard/photo/` | Careful reading of one photo, cut-out, lines along parts, the X-ray, the second look |
| `src/breadboard/scene/` | The 3D board of the practice page |
| `scripts/breadboard-reader/` | How the network was trained, and how to train it again |
| `tests/breadboard-*.test.js` | `node --test tests/breadboard-*.test.js` |

The sample photo is "Multimeter probes on breadboard" by Zeroping, CC BY 4.0,
https://commons.wikimedia.org/wiki/File:Multimeter_probes_on_breadboard.jpg, with one leg moved by one hole.

## Next

1. A test set from a real room: 10 boards, 60 phone photos, faults known.
2. Five people with a board that does not work: do they find the fault, and how long does it take?
3. Then a second circuit.
