// Custom peyote: flat peyote where the columns go up and down in groups of
// any size, e.g. 2-drop, then 3-drop, then 2-drop. A peyote or two-drop
// peyote chart becomes custom when I add (or delete) a column in the middle:
// the new column joins the group beside it (see groups.js).
// See index.js for what each part means, and peyote2.js for two-drop.
//
// The groups are saved with the chart (chart.groups), counted from the
// RIGHT. The rightmost group is low (unless deleting changed that), and
// each group is shifted half a bead from the next.

import { rowLabel } from './reading-order.js';
import { isShiftedAt, isRegular } from './groups.js';

// Is this column in a low group? (Low = half a bead lower than a high one.)
function isLowColumn(col, { cols, groups }) {
  return !isShiftedAt(groups, cols - 1 - col);
}

export default {
  id: 'peyoteCustom',
  label: 'Custom peyote',
  custom: true, // only made from another stitch, never picked for a new chart
  plain: 'peyote', // what a new chart uses instead

  holes: 'horizontal',
  overhang: { across: 0, down: 0.5 },
  gridLines: false,
  calibrationAcross: 'columns across',
  calibrationDown: 'beads in one column',
  calibrationFrom: 'peyote',

  // The columns are in groups, counted from the right (see groups.js).
  grouped: { axis: 'cols', custom: 'peyoteCustom' },
  toGroups: (chart) => chart.groups ?? { sizes: [], firstShifted: false },
  // After a change: back to plain or two-drop peyote if it's regular again.
  simplest(groups, cols) {
    if (isRegular(groups, cols, 1)) return 'peyote';
    if (isRegular(groups, cols, 2)) return 'peyote2';
    return 'peyoteCustom';
  },

  cellOffset(row, col, size) {
    return { x: 0, y: isLowColumn(col, size) ? 0.5 : 0 };
  },

  // Like two-drop peyote. Rows 1 + 2 are picked up together (every bead of
  // the bottom chart row), towards the low end, so the last group strung
  // drops into row 1. Then each peyote row goes back along every other group:
  // the odd rows along the low groups, the even rows along the high groups.
  workRows(cols, rows, chart) {
    const size = { cols, groups: chart?.groups };
    const low = Array.from({ length: cols }, (_, col) => isLowColumn(col, size));
    const leftToRight = low[cols - 1]; // usually: the rightmost group is low
    const order = (reverse) => {
      const columns = Array.from({ length: cols }, (_, i) => i);
      return leftToRight !== reverse ? columns : columns.reverse();
    };
    const bottom = rows - 1;
    const zigZag = low.includes(true) && low.includes(false);
    const workRows = [{
      beads: order(false).map((col) => ({ row: bottom, col })),
      label: zigZag ? rowLabel(1, 2) : rowLabel(1),
      last: zigZag ? 2 : 1,
    }];
    for (let peyoteRow = 3; peyoteRow <= rows * 2; peyoteRow++) {
      const row = bottom - Math.floor((peyoteRow - 1) / 2);
      const lowRow = peyoteRow % 2 === 1;
      const beads = order(lowRow)
        .filter((col) => low[col] === lowRow)
        .map((col) => ({ row, col }));
      if (beads.length > 0) workRows.push({ beads, label: rowLabel(peyoteRow), last: peyoteRow });
    }
    return workRows;
  },
};
