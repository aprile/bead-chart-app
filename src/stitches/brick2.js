// Two-drop brick stitch: like brick stitch, but worked two rows at a time.
// Each pair of rows is stacked straight, and each pair is shifted half a
// bead from the next. See index.js for what each part means.

import { rowLabel } from './reading-order.js';
import { regularGroups } from './groups.js';

export default {
  id: 'brick2',
  label: 'Two-drop brick',

  // Holes run up and down, like brick stitch.
  holes: 'vertical',

  // The shifted pairs stick out half a bead, so the width includes it.
  overhang: { across: 0.5, down: 0 },

  gridLines: false,
  calibrationAcross: 'beads in one row',

  // Until I measure two-drop brick, it uses my brick stitch values.
  calibrationFrom: 'brick',

  // Its rows as pairs (see groups.js), counted from the bottom. Adding or
  // deleting a row in the middle turns the chart into custom brick.
  grouped: { axis: 'rows', custom: 'brickCustom' },
  toGroups: ({ rows }) => regularGroups(2, rows),

  // Pairs are counted from the BOTTOM, where work starts (rows 1 + 2 are
  // the first pair). With an odd number of rows, the top pair is a single row.
  // The bottom pair sits straight; every other pair is shifted right half a bead.
  cellOffset(row, col, { rows }) {
    const pair = Math.floor((rows - 1 - row) / 2); // 0 = bottom pair
    return { x: pair % 2 === 1 ? 0.5 : 0, y: 0 };
  },

  // Pair by pair, going up, alternating direction: the bottom pair left to
  // right, the next right to left, and so on. Each pair is one working row.
  // Each stitch adds two beads stacked on top of each other: the top one is
  // picked up first.
  workRows(cols, rows) {
    const workRows = [];
    for (let bottom = rows - 1, pair = 0; bottom >= 0; bottom -= 2, pair++) {
      const top = bottom - 1; // -1 means this "pair" is a single row (top of the chart)
      const leftToRight = pair % 2 === 0;
      const beads = [];
      for (let i = 0; i < cols; i++) {
        const col = leftToRight ? i : cols - 1 - i;
        if (top >= 0) beads.push({ row: top, col });
        beads.push({ row: bottom, col });
      }
      const first = rows - bottom; // row numbers count from 1 at the bottom
      const last = top >= 0 ? first + 1 : first;
      workRows.push({ beads, label: rowLabel(first, last), last });
    }
    return workRows;
  },
};
