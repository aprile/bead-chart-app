// Custom brick: brick stitch where the rows are shifted in groups of any
// size, e.g. 2-drop rows, then a 3-drop row. A brick or two-drop brick chart
// becomes custom when I add (or delete) a row in the middle: the new row
// joins the group beside it (see groups.js).
// See index.js for what each part means, and brick2.js for two-drop.
//
// The groups are saved with the chart (chart.groups), counted from the
// BOTTOM. Each group is shifted half a bead sideways from the next.

import { rowLabel } from './reading-order.js';
import { isShiftedAt, isRegular } from './groups.js';

function isShiftedRow(row, { rows, groups }) {
  return isShiftedAt(groups, rows - 1 - row);
}

export default {
  id: 'brickCustom',
  label: 'Custom brick',
  custom: true, // only made from another stitch, never picked for a new chart
  plain: 'brick', // what a new chart uses instead

  holes: 'vertical',
  overhang: { across: 0.5, down: 0 },
  gridLines: false,
  calibrationAcross: 'beads in one row',
  calibrationFrom: 'brick',

  // The rows are in groups, counted from the bottom (see groups.js).
  grouped: { axis: 'rows', custom: 'brickCustom' },
  toGroups: (chart) => chart.groups ?? { sizes: [], firstShifted: false },
  // After a change: back to brick or two-drop brick if it's regular again.
  simplest(groups, rows) {
    if (isRegular(groups, rows, 1, (rows - 1) % 2 === 1)) return 'brick'; // plain brick: see brick.js
    if (isRegular(groups, rows, 2)) return 'brick2';
    return 'brickCustom';
  },

  cellOffset(row, col, size) {
    return { x: isShiftedRow(row, size) ? 0.5 : 0, y: 0 };
  },

  // Group by group, going up, alternating direction (the bottom group left
  // to right). Each group is one working row: each stitch adds its beads
  // stacked on top of each other, the top one picked up first.
  workRows(cols, rows, chart) {
    const size = { rows, groups: chart?.groups };
    const workRows = [];
    let bottom = rows - 1;
    while (bottom >= 0) {
      // The group: rows going up while the shift stays the same.
      let top = bottom;
      while (top > 0 && isShiftedRow(top - 1, size) === isShiftedRow(bottom, size)) top--;
      const leftToRight = workRows.length % 2 === 0;
      const beads = [];
      for (let i = 0; i < cols; i++) {
        const col = leftToRight ? i : cols - 1 - i;
        for (let row = top; row <= bottom; row++) beads.push({ row, col });
      }
      const first = rows - bottom; // row numbers count from 1 at the bottom
      const last = rows - top;
      workRows.push({ beads, label: rowLabel(first, last), last });
      bottom = top - 1;
    }
    return workRows;
  },
};
