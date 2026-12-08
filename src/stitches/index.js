// All the stitches the app knows. Everything stitch-specific lives in a
// stitch module; the rest of the app asks the module and never checks
// which stitch it is.
//
// Every stitch module has the same parts:
// - id, label           e.g. 'brick', 'Brick stitch'
// - holes               'horizontal' or 'vertical': which way the holes run.
//                       This sets the column width and row height (see specSpacing).
// - overhang            { across, down }: extra beads the piece sticks out by
//                       because of offsets, e.g. brick is half a bead wider.
// - gridLines           true if lines between rows and columns make sense
// - calibrationAcross   words for the calibration screen ("20 … = 41 mm")
// - calibrationDown     (optional) the same for the height; 'rows' if left out
// - calibrationFrom     (optional) another stitch's id: until I calibrate this
//                       stitch, it uses that stitch's values instead of the spec
// - cellOffset(row, col, { rows, cols })  how far bead (row, col) is shifted
//                       from the plain grid, in beads: { x, y }. Rows count from
//                       the TOP; the chart's size is there for counting from the
//                       bottom or the right.
// - workRows(cols, rows)  the rows as they're worked (working mode), from
//                       the bottom: [{ beads, label, last }, …]
//                       beads: that row's beads in pick-up order [{ row, col }, …]
//                       label: e.g. "Row 3", or "Rows 1 & 2" when worked together
//                       last:  the highest row number it covers (the last
//                       one's `last` is the total number of rows to stitch)
//                       One working row can be two chart rows (two-drop
//                       brick), or every other bead of one (peyote).
//                       chart: the whole chart, for custom stitches (groups).
//
// Stitches whose shifts come in groups of columns or rows (see groups.js) also have:
// - grouped             { axis: 'cols' or 'rows', custom: the custom stitch's id }
// - toGroups(chart)     its columns (or rows) as groups
// Custom stitches (made by adding or deleting a column or row) also have:
// - custom: true, plain  the stitch a NEW chart uses instead (custom ones
//                       aren't offered for a new chart)
// - simplest(groups, count)  the regular stitch these groups match, or its own id
// For custom stitches, cellOffset's size and workRows' chart include `groups`.
//
// To add a stitch: write its module and add it to the list below.

import { BEAD_SIZES } from '../beads.js';
import loom from './loom.js';
import square from './square.js';
import brick from './brick.js';
import brick2 from './brick2.js';
import peyote from './peyote.js';
import peyote2 from './peyote2.js';
import brickCustom from './brick-custom.js';
import peyoteCustom from './peyote-custom.js';
import { insertAt, removeRange, resizeEnds } from './groups.js';

// In the order they're shown in the "Stitch" choice. (The custom ones are
// only shown for a chart that already uses one.)
export const STITCHES = [loom, square, brick, brick2, brickCustom, peyote, peyote2, peyoteCustom];

export function getStitch(id) {
  return STITCHES.find((stitch) => stitch.id === id) ?? null;
}

export function isStitch(id) {
  return getStitch(id) !== null;
}

// Bead spacing from the published specs (see PLAN.md), in mm.
// Holes sideways: a column is as wide as the bead's thickness.
// Holes up and down: a column is as wide as the bead's diameter.
export function specSpacing(stitchId, beadSize) {
  const bead = BEAD_SIZES[beadSize];
  if (getStitch(stitchId).holes === 'horizontal') {
    return { columnWidth: bead.thickness, rowHeight: bead.diameter };
  }
  return { columnWidth: bead.diameter, rowHeight: bead.thickness };
}

// The beads that touch bead (row, col) along an edge, for any stitch.
// Worked out from where the stitch module places each bead: two beads are
// neighbours if their cells share an edge (not just a corner). So on loom
// it's up/down/left/right, and in brick or peyote a bead also touches the
// two half-shifted beads beside it. size = { rows, cols, groups? }.
export function neighbours(stitchId, row, col, size) {
  const stitch = getStitch(stitchId);
  const position = (r, c) => {
    const offset = stitch.cellOffset(r, c, size);
    return { x: c + offset.x, y: r + offset.y };
  };
  const here = position(row, col);
  const close = (a, b) => Math.abs(a - b) < 1e-6;
  const result = [];
  // Offsets are at most half a bead, so neighbours are always within one row/column.
  for (let r = row - 1; r <= row + 1; r++) {
    for (let c = col - 1; c <= col + 1; c++) {
      if ((r === row && c === col) || r < 0 || c < 0 || r >= size.rows || c >= size.cols) continue;
      const there = position(r, c);
      const dx = Math.abs(there.x - here.x);
      const dy = Math.abs(there.y - here.y);
      // Side by side (and overlapping up/down), or stacked (and overlapping sideways).
      const touching = (close(dx, 1) && dy < 1 - 1e-6) || (close(dy, 1) && dx < 1 - 1e-6);
      if (touching) result.push({ row: r, col: c });
    }
  }
  return result;
}

// ---------- Adding and deleting rows or columns ----------
//
// On loom or square stitch that just moves beads. But on peyote (columns) and
// brick (rows) the half-bead shifts come in groups, and a plain new column
// would swap high ↔ low for everything past it. So the change goes into the
// groups instead (see groups.js), and the chart becomes the custom stitch,
// or back to a regular one if the groups are regular again.
//
// chart: { stitch, rows, cols, groups? }. axis: 'rows' or 'cols'. change:
// - { type: 'insert', next }       a new line next to line `next` (it copies it)
// - { type: 'delete', from, to }   lines from…to (inclusive) removed
// - { type: 'resize', count, at }  `count` lines now, the old line 0 is at `at`
// Lines are chart indexes (rows from the top, columns from the left).
// Returns { stitch, groups }: groups is undefined for a regular stitch.
// simplify: false keeps the custom stitch even if it's regular again
// (resizing in the Chart form shouldn't change the stitch under you).
export function changeLines(chart, axis, change, { simplify = true } = {}) {
  const stitch = getStitch(chart.stitch);
  if (stitch.grouped?.axis !== axis) return { stitch: chart.stitch, groups: chart.groups };
  const custom = getStitch(stitch.grouped.custom);
  const count = chart[axis];
  // Groups count from the end (the right, or the bottom): position = count − 1 − index.
  const position = (index) => count - 1 - index;
  const before = stitch.toGroups(chart);
  let groups;
  let newCount;
  if (change.type === 'insert') {
    groups = insertAt(before, count, position(change.next));
    newCount = count + 1;
  } else if (change.type === 'delete') {
    groups = removeRange(before, count, position(change.to), position(change.from));
    newCount = count - (change.to - change.from + 1);
  } else {
    // Added (or cut) after the old last line, i.e. at the start of the groups,
    // and before the old line 0, i.e. at their end.
    groups = resizeEnds(before, count, change.count - (count + change.at), change.at);
    newCount = change.count;
  }
  const id = simplify || !stitch.custom ? custom.simplest(groups, newCount) : stitch.id;
  return { stitch: id, groups: getStitch(id).custom ? groups : undefined };
}
