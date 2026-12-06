// Lucide icons. In the HTML, <i data-lucide="panel-left"></i> is swapped for
// the real icon (an <svg>) when the app starts.
//
// Only the icons listed here are included in the app, to keep it small.
// To use a new icon: find its name on lucide.dev, add it here (in
// CamelCase, e.g. "panel-left" → PanelLeft), then use it in the HTML.

import {
  createIcons,
  ArrowLeftRight, ArrowRight, ArrowUpDown, Check, ChevronDown, ChevronUp, ClipboardPaste, Copy, Download, Eraser, FilePlus, FolderOpen, ImageDown,
  ImagePlus, ListChecks, Lock, Minus, PaintBucket, Paintbrush, Palette, PanelLeft, PanelRight, Pencil, Pipette, Plus,
  Redo2, RotateCcw, RotateCw, RotateCwSquare, Scan, Settings, SquareDashed, Trash2, TriangleAlert, Undo2, Upload, X,
} from 'lucide';

const icons = {
  ArrowLeftRight, ArrowRight, ArrowUpDown, Check, ChevronDown, ChevronUp, ClipboardPaste, Copy, Download, Eraser, FilePlus, FolderOpen, ImageDown,
  ImagePlus, ListChecks, Lock, Minus, PaintBucket, Paintbrush, Palette, PanelLeft, PanelRight, Pencil, Pipette, Plus,
  Redo2, RotateCcw, RotateCw, RotateCwSquare, Scan, Settings, SquareDashed, Trash2, TriangleAlert, Undo2, Upload, X,
};

export function showIcons() {
  createIcons({ icons });
}
