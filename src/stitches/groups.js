// Groups of columns (peyote) or rows (brick) that are shifted together.
//
// In peyote the columns go up and down in groups: plain peyote has groups
// of 1 column, two-drop peyote groups of 2. A custom stitch can mix them
// (e.g. 2-drop, then 3-drop). Brick stitch is the same with rows.
//
// Saved shape (chart.groups, only on custom stitches):
//   { sizes: [2, 3, 2, …], firstShifted: false }
// sizes:        how many columns (or rows) in each group, starting where the
//               stitch's pattern starts (peyote: the RIGHT edge; brick: the
//               BOTTOM row). Positions are counted from there too: position 0
//               is the rightmost column (or bottom row).
// firstShifted: whether the first group is the shifted one. After that the
//               groups take turns: shifted, not shifted, shifted…
// If the chart has more columns (or rows) than the sizes cover, the pattern
// carries on in groups of the usual size, so drawing never breaks.
//
// Every function here returns NEW groups and never changes the ones it's given
// (undo keeps the old ones).

// The usual group size: the most common one (1 if there are none).
export function unitOf(groups) {
  const counts = new Map();
  for (const size of groups?.sizes ?? []) counts.set(size, (counts.get(size) ?? 0) + 1);
  let unit = 1;
  let most = 0;
  for (const [size, count] of counts) {
    if (count > most || (count === most && size < unit)) [unit, most] = [size, count];
  }
  return unit;
}

// For quick drawing: for each groups object, whether each position is
// shifted (worked out once, then looked up).
const tables = new WeakMap();

// Is the column (or row) at this position in a shifted group?
export function isShiftedAt(groups, position) {
  const safe = groups ?? EMPTY;
  let table = tables.get(safe);
  if (!table || table.length <= position) {
    table = buildTable(safe, Math.max(position + 1, 64, (table?.length ?? 0) * 2));
    tables.set(safe, table);
  }
  return table[position] === 1;
}
const EMPTY = { sizes: [], firstShifted: false };

function buildTable(groups, length) {
  const table = new Uint8Array(length);
  const unit = unitOf(groups);
  let group = 0;
  let left = groups.sizes[0] ?? unit; // positions left in this group
  for (let p = 0; p < length; p++) {
    while (left === 0) {
      group++;
      left = groups.sizes[group] ?? unit;
    }
    table[p] = (group % 2 === 1) !== groups.firstShifted ? 1 : 0;
    left--;
  }
  return table;
}

// Which group the position is in (in sizes that cover it exactly).
function groupIndex(sizes, position) {
  let start = 0;
  for (let g = 0; g < sizes.length; g++) {
    if (position < start + sizes[g]) return g;
    start += sizes[g];
  }
  return -1;
}

// The sizes, made to cover exactly `count` positions: carried on in groups
// of the usual size, or cut short.
function covering(groups, count) {
  const unit = unitOf(groups);
  const sizes = [];
  let total = 0;
  for (const size of groups?.sizes ?? []) {
    if (total >= count) break;
    sizes.push(Math.min(size, count - total));
    total += sizes.at(-1);
  }
  while (total < count) {
    sizes.push(Math.min(unit, count - total));
    total += sizes.at(-1);
  }
  return sizes;
}

// Groups all of one size (a regular stitch, e.g. 1 for plain peyote, 2 for
// two-drop), counted from the start; the last group may be smaller.
export function regularGroups(size, count, firstShifted = false) {
  return { sizes: covering({ sizes: [size] }, count), firstShifted };
}

// Is this the regular pattern of `size` (e.g. every group 2, the last maybe 1)?
export function isRegular(groups, count, size, firstShifted = false) {
  if (groups.firstShifted !== firstShifted) return false;
  const sizes = covering(groups, count);
  return sizes.every((s, i) => s === size || (i === sizes.length - 1 && s < size));
}

// A new column (or row) next to `position`: it joins that one's group,
// so the group gets one wider and nothing else moves.
export function insertAt(groups, count, position) {
  const sizes = covering(groups, count);
  sizes[groupIndex(sizes, position)]++;
  return { sizes, firstShifted: Boolean(groups?.firstShifted) };
}

// Remove the positions from…to (inclusive). A group that becomes empty
// would make everything past it change places (high ↔ low), so instead:
// - in the middle: the groups on each side join up (they match);
// - the first group: the next group becomes first, and keeps its shift;
// - the last group: it's just gone.
export function removeRange(groups, count, from, to) {
  const sizes = covering(groups, count);
  let firstShifted = Boolean(groups?.firstShifted);
  for (let p = to; p >= from; p--) {
    const g = groupIndex(sizes, p);
    sizes[g]--;
    if (sizes[g] > 0) continue;
    if (g === 0) {
      sizes.shift();
      firstShifted = !firstShifted;
    } else if (g === sizes.length - 1) {
      sizes.pop();
    } else {
      sizes.splice(g - 1, 3, sizes[g - 1] + sizes[g + 1]);
    }
  }
  return { sizes, firstShifted };
}

// Columns (or rows) added or cut at either end, without moving the rest:
// atStart / atEnd: how many to add (or cut, if below 0) before position 0
// and after the last one. New ones come in groups of the usual size.
export function resizeEnds(groups, count, atStart, atEnd) {
  const unit = unitOf(groups);
  let result = { sizes: covering(groups, count), firstShifted: Boolean(groups?.firstShifted) };
  let total = count;
  if (atEnd < 0) {
    result = removeRange(result, total, total + atEnd, total - 1);
    total += atEnd;
  } else if (atEnd > 0) {
    result = { ...result, sizes: [...result.sizes, ...covering({ sizes: [unit] }, atEnd)] };
    total += atEnd;
  }
  if (atStart < 0) {
    result = removeRange(result, total, 0, -atStart - 1);
  } else if (atStart > 0) {
    // New groups in front: each one flips which group is first, so the old
    // groups keep their shift.
    const added = covering({ sizes: [unit] }, atStart).reverse(); // the odd-sized one on the outside
    result = { sizes: [...added, ...result.sizes], firstShifted: (added.length % 2 === 1) !== result.firstShifted };
  }
  return result;
}
