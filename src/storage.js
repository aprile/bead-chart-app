// Everything about saving: localStorage, saved charts, and the backup file.

import { BEAD_SIZES } from './beads.js';
import { isStitch } from './stitches/index.js';
import { CHART_VERSION, upgradeChart } from './migrate.js';
import { countBeadsOf, replaceColorIn } from './chart-colors.js';

// All localStorage keys start with this, so they don't mix with anything else.
const PREFIX = 'bead-chart-app.';
const CHART_PREFIX = `${PREFIX}chart.`; // one key per chart: bead-chart-app.chart.<id>
// The picture under a chart's beads (chart-picture.js), kept apart from the
// chart because it's big: bead-chart-app.picture.<id>. Not in backups.
const PICTURE_PREFIX = `${PREFIX}picture.`;

export const STORAGE_KEYS = {
  stash: `${PREFIX}stash`,
  customColors: `${PREFIX}customColors`,
  overrides: `${PREFIX}colorOverrides`,
  familyOverrides: `${PREFIX}familyOverrides`, // my colour family changes for Miyuki colours
  calibration: `${PREFIX}calibration`,
  lastChoices: `${PREFIX}lastChoices`,
  view: `${PREFIX}view`, // zoom, grid lines, numbers
  panels: `${PREFIX}panels`, // which side panels are showing
  pictureExport: `${PREFIX}pictureExport`, // the PNG export options last used
  palette: `${PREFIX}palette`, // palette showing "My stash" or "All colours"
  mode: `${PREFIX}mode`, // "draw" or "work" (the switch in the top bar)
  currentChartId: `${PREFIX}currentChart`,
};

// ---------- Basic read/write ----------
// If localStorage fails (private window, storage full…), the app keeps
// working. save() returns false so we can tell you it didn't save.

export function load(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch (error) {
    console.warn(`Could not load ${key}:`, error);
    return null;
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.warn(`Could not save ${key}:`, error);
    return false;
  }
}

function allKeys() {
  try {
    return Object.keys(localStorage);
  } catch {
    return [];
  }
}

// ---------- Checking data is the right shape ----------
// Charts are upgraded (migrate.js) BEFORE they're checked, so these checks
// only need to know the newest shape.

const HEX = /^#[0-9a-f]{6}$/i;
const SIZE_NAMES = Object.keys(BEAD_SIZES);

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isPositiveNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

// Custom peyote/brick groups (see stitches/groups.js).
function isValidGroups(groups) {
  return (
    isObject(groups) &&
    typeof groups.firstShifted === 'boolean' &&
    Array.isArray(groups.sizes) &&
    groups.sizes.length <= 1000 &&
    groups.sizes.every((size) => Number.isInteger(size) && size > 0 && size <= 1000)
  );
}

export function isValidChart(chart) {
  return (
    isObject(chart) &&
    typeof chart.id === 'string' &&
    chart.version === CHART_VERSION &&
    typeof chart.name === 'string' &&
    (chart.notes === undefined || typeof chart.notes === 'string') &&
    (chart.groups === undefined || isValidGroups(chart.groups)) &&
    isStitch(chart.stitch) &&
    (chart.backgroundBead === null || typeof chart.backgroundBead === 'string') &&
    Object.hasOwn(BEAD_SIZES, chart.beadSize) &&
    isPositiveNumber(chart.widthMm) &&
    isPositiveNumber(chart.heightMm) &&
    Number.isInteger(chart.cols) && chart.cols > 0 &&
    Number.isInteger(chart.rows) && chart.rows > 0 &&
    Array.isArray(chart.beads) &&
    chart.beads.length === chart.rows &&
    chart.beads.every(
      (row) =>
        Array.isArray(row) &&
        row.length === chart.cols &&
        row.every((bead) => bead === null || typeof bead === 'string'),
    )
  );
}

function isValidStash(stash) {
  return (
    isObject(stash) &&
    SIZE_NAMES.every(
      (size) => stash[size] === undefined || (Array.isArray(stash[size]) && stash[size].every((id) => typeof id === 'string')),
    )
  );
}

export function isValidCustomColors(custom) {
  return (
    isObject(custom) &&
    Array.isArray(custom.colors) &&
    custom.colors.every(
      (color) =>
        isObject(color) &&
        /^custom-\d+$/.test(color.id) &&
        typeof color.name === 'string' &&
        HEX.test(color.hex) &&
        Array.isArray(color.sizes) &&
        color.sizes.length > 0 &&
        color.sizes.every((size) => SIZE_NAMES.includes(size)),
    )
  );
}

// Calibration (from PLAN.md): [{ beadSize, stitch, mmPerColumn, mmPerRow }, …]
// mmPerColumn / mmPerRow can be null: that direction uses the spec value.
export function isValidCalibrationList(list) {
  const isMm = (value) => value === null || isPositiveNumber(value);
  return (
    Array.isArray(list) &&
    list.every(
      (entry) =>
        isObject(entry) &&
        isStitch(entry.stitch) &&
        Object.hasOwn(BEAD_SIZES, entry.beadSize) &&
        isMm(entry.mmPerColumn) &&
        isMm(entry.mmPerRow),
    )
  );
}

export function isValidOverrides(overrides) {
  return isObject(overrides) && Object.values(overrides).every((hex) => HEX.test(hex));
}

// My colour family changes: { "miyuki-401": "black", … }
export function isValidFamilyOverrides(families) {
  return isObject(families) && Object.values(families).every((family) => typeof family === 'string' && family !== '');
}

// ---------- Saved charts ----------

// All saved charts, most recently changed first.
export function listSavedCharts() {
  return allKeys()
    .filter((key) => key.startsWith(CHART_PREFIX))
    .map((key) => upgradeChart(load(key)))
    .filter(isValidChart) // a damaged chart is skipped rather than crashing the app
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
}

export function loadSavedChart(id) {
  if (typeof id !== 'string') return null;
  const chart = upgradeChart(load(CHART_PREFIX + id));
  return isValidChart(chart) ? chart : null;
}

export function saveChart(chart) {
  return save(CHART_PREFIX + chart.id, chart);
}

export function deleteSavedChart(id) {
  try {
    localStorage.removeItem(CHART_PREFIX + id);
    localStorage.removeItem(PICTURE_PREFIX + id);
  } catch (error) {
    console.warn('Could not delete chart:', error);
  }
}

// ---------- The picture under a chart's beads ----------

export function loadChartPicture(id) {
  return load(PICTURE_PREFIX + id);
}

// Returns false if it couldn't be saved (e.g. storage full).
export function saveChartPicture(id, picture) {
  return save(PICTURE_PREFIX + id, picture);
}

export function deleteChartPicture(id) {
  try {
    localStorage.removeItem(PICTURE_PREFIX + id);
  } catch (error) {
    console.warn('Could not delete the picture:', error);
  }
}

export function getCurrentChartId() {
  return load(STORAGE_KEYS.currentChartId);
}

export function setCurrentChartId(id) {
  save(STORAGE_KEYS.currentChartId, id);
}

function countIn(chart, colorId) {
  return countBeadsOf(chart, colorId); // includes the background bead
}

// How many beads of a colour are in the saved charts (except one, usually the open chart).
export function countColorInSavedCharts(colorId, exceptId) {
  let beads = 0;
  let charts = 0;
  for (const chart of listSavedCharts()) {
    if (chart.id === exceptId) continue;
    const count = countIn(chart, colorId);
    if (count > 0) {
      beads += count;
      charts++;
    }
  }
  return { beads, charts };
}

export function replaceColorInSavedCharts(oldId, newId, exceptId) {
  for (const chart of listSavedCharts()) {
    if (chart.id === exceptId || countIn(chart, oldId) === 0) continue;
    replaceColorIn(chart, oldId, newId);
    chart.updatedAt = Date.now();
    saveChart(chart);
  }
}

// ---------- Backup file ----------

// Version 2 backups have version 2 charts. Version 1 backups still import:
// their charts are upgraded on the way in.
export const BACKUP_VERSION = 2;

export function makeBackup() {
  return {
    app: 'bead-chart-app',
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    currentChartId: getCurrentChartId(),
    charts: listSavedCharts(),
    stash: load(STORAGE_KEYS.stash) ?? {},
    customColors: load(STORAGE_KEYS.customColors) ?? { nextNumber: 1, colors: [] },
    colorOverrides: load(STORAGE_KEYS.overrides) ?? {},
    familyOverrides: load(STORAGE_KEYS.familyOverrides) ?? {},
    calibration: load(STORAGE_KEYS.calibration) ?? [],
  };
}

// e.g. bead-charts-backup-2026-11-11.json (today's date where you are)
function backupFileName(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `bead-charts-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`;
}

// Makes the browser download the backup as a file. Returns the backup.
export function downloadBackup() {
  const backup = makeBackup();
  const file = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = backupFileName();
  link.click();
  URL.revokeObjectURL(link.href);
  return backup;
}

function plural(count, word) {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

// A short description, e.g. "12 charts, 85 stash colours (11/0: 60, 15/0: 25), …"
export function describeData(data) {
  const perSize = SIZE_NAMES.map((size) => `${size}: ${data.stash[size]?.length ?? 0}`).join(', ');
  const stashTotal = SIZE_NAMES.reduce((sum, size) => sum + (data.stash[size]?.length ?? 0), 0);
  return [
    plural(data.charts.length, 'chart'),
    `${plural(stashTotal, 'stash colour')} (${perSize})`,
    plural(data.customColors.colors.length, 'custom colour'),
    plural(Object.keys(data.colorOverrides).length, 'colour edit'),
    plural(Object.keys(data.familyOverrides ?? {}).length, 'family change'),
    plural(data.calibration?.length ?? 0, 'calibration'),
  ].join(', ');
}

export function describeCurrentData() {
  return describeData(makeBackup());
}

// Checks a backup file's contents. Returns { ok: true, summary } or { ok: false, error }.
export function checkBackup(data) {
  if (!isObject(data) || data.app !== 'bead-chart-app') {
    return { ok: false, error: "This isn't a Bead Chart backup file." };
  }
  if (!Number.isInteger(data.version) || data.version < 1) {
    return { ok: false, error: 'This backup has no valid version number.' };
  }
  if (data.version > BACKUP_VERSION) {
    return { ok: false, error: 'This backup was made by a newer version of the app.' };
  }
  if (!Array.isArray(data.charts)) return { ok: false, error: 'The backup has no chart list.' };
  const broken = data.charts.findIndex((chart) => !isValidChart(upgradeChart(chart)));
  if (broken !== -1) return { ok: false, error: `Chart number ${broken + 1} in the backup is damaged.` };
  if (!isValidStash(data.stash)) return { ok: false, error: 'The stash in the backup is damaged.' };
  if (!isValidCustomColors(data.customColors)) return { ok: false, error: 'The custom colours in the backup are damaged.' };
  if (!isValidOverrides(data.colorOverrides)) return { ok: false, error: 'The colour edits in the backup are damaged.' };
  // Older backups have no family changes or calibration: that's fine.
  if (data.familyOverrides !== undefined && !isValidFamilyOverrides(data.familyOverrides)) {
    return { ok: false, error: 'The colour family changes in the backup are damaged.' };
  }
  if (data.calibration !== undefined && !isValidCalibrationList(data.calibration)) {
    return { ok: false, error: 'The calibration in the backup is damaged.' };
  }
  return { ok: true, summary: describeData(data) };
}

// Screen preferences, not data: importing a backup keeps them.
const KEPT_ON_IMPORT = [STORAGE_KEYS.lastChoices, STORAGE_KEYS.view, STORAGE_KEYS.panels, STORAGE_KEYS.pictureExport, STORAGE_KEYS.palette];

// Replace all my data with a (checked) backup. Returns true if it worked.
// If it fails halfway (e.g. storage full), the old data is put back.
export function restoreBackup(data) {
  // Pictures aren't in backups: keep the ones for charts that are in this backup.
  const keptPictures = new Set(data.charts.map((chart) => PICTURE_PREFIX + chart.id));
  const keysToReplace = allKeys().filter(
    (key) => key.startsWith(PREFIX) && !KEPT_ON_IMPORT.includes(key) && !keptPictures.has(key),
  );
  const oldValues = keysToReplace.map((key) => [key, localStorage.getItem(key)]);

  try {
    keysToReplace.forEach((key) => localStorage.removeItem(key));
    for (const chart of data.charts) {
      localStorage.setItem(CHART_PREFIX + chart.id, JSON.stringify(upgradeChart(chart)));
    }
    localStorage.setItem(STORAGE_KEYS.stash, JSON.stringify(data.stash));
    localStorage.setItem(STORAGE_KEYS.customColors, JSON.stringify(data.customColors));
    localStorage.setItem(STORAGE_KEYS.overrides, JSON.stringify(data.colorOverrides));
    localStorage.setItem(STORAGE_KEYS.familyOverrides, JSON.stringify(data.familyOverrides ?? {}));
    localStorage.setItem(STORAGE_KEYS.calibration, JSON.stringify(data.calibration ?? []));
    const current = data.charts.some((chart) => chart.id === data.currentChartId)
      ? data.currentChartId
      : data.charts[0]?.id ?? null;
    localStorage.setItem(STORAGE_KEYS.currentChartId, JSON.stringify(current));
    return true;
  } catch (error) {
    console.warn('Import failed, putting the old data back:', error);
    try {
      allKeys()
        .filter((key) => key.startsWith(PREFIX) && !KEPT_ON_IMPORT.includes(key) && !keptPictures.has(key))
        .forEach((key) => localStorage.removeItem(key));
      oldValues.forEach(([key, value]) => localStorage.setItem(key, value));
    } catch (restoreError) {
      console.error('Could not put the old data back:', restoreError);
    }
    return false;
  }
}
