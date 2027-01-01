// The quick half of seeing: where is the board in this picture, and what do its
// blocks of holes look like, flat and evenly lit? Runs on every frame.
import { LAST_V } from '../core/board.js'
import { apply, poseFromHomography } from './homography.js'
import { cutSheet, railSheet, sheetFeatures, stripSheet } from './sheets.js'
import { BoardTracker, holePlace } from './tracker.js'

export const MIN_PITCH = 10          // fewer pixels between two holes: come closer
const STILL = 0.22                   // a move of this many holes between two frames blurs the picture

// From how many degrees beside and above the middle of the board the camera looks.
export function viewAngles(H, columns, width, height) {
  const { camera } = poseFromHomography(H, width, height), up = Math.max(1e-6, -camera[2]), deg = 180 / Math.PI
  return [Math.atan2(camera[0] - (columns - 1) / 2, up) * deg, Math.atan2(camera[1] - LAST_V / 2, up) * deg]
}

export class Watcher {
  constructor() { this.tracker = new BoardTracker(); this.before = null }
  reset() { this.tracker.reset(); this.before = null }
  turnRound() { this.tracker.turnRound(); this.before = null }

  // read: also cut the sheets, when the picture is good enough for it.
  // still: a photo, not a film; it is as sharp as it will ever be.
  look(frame, { read = false, still = false } = {}) {
    const seen = this.tracker.update(frame); if (!seen) { this.before = null; return null }
    const { H, columns, boardId, rails, generation, pitch } = seen, corners = [[0, 0], [columns - 1, 0], [columns - 1, LAST_V], [0, LAST_V]].map(([u, v]) => apply(H, u, v))
    const move = this.before && this.before.generation === generation ? corners.reduce((s, [x, y], k) => s + Math.hypot(x - this.before.corners[k][0], y - this.before.corners[k][1]), 0) / 4 / pitch : 9
    this.before = { corners, generation }
    const out = { H, columns, boardId, rails, generation, pitch, width: frame.width, height: frame.height, steady: still || move < STILL, close: pitch >= MIN_PITCH, view: viewAngles(H, columns, frame.width, frame.height), sure: seen.sure, spots: seen.spots }
    if (read && out.steady && out.close) {
      const cut = sheet => { const c = cutSheet(frame, H, sheet, seen.place); return { x: sheetFeatures(c), width: c.width, height: c.height, cols: sheet.cols, seen: c.seen } }
      out.sheets = { strip: cut(stripSheet(columns)) }
      for (const side of ['top', 'bottom']) if (rails[side]) out.sheets[side] = cut(railSheet(columns, ((rails[side].phase % 1) + 1) % 1, side === 'top' ? -(rails[side].near + 1) : LAST_V + rails[side].near))
    }
    return out
  }
}
export { holePlace }
