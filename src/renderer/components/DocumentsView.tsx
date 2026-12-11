import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import DocumentTree from './DocumentTree';
import ContextMenu, { ContextMenuEntry } from './ContextMenu';
import Icon from './Icon';
import { showConfirm, showAlert, showInput } from '../dialog';
import { isTypingTarget } from '../utils/dom';
import { onEscape, onRunKey } from '../utils/keys';
import { buildFilter, splitFilter, combineFilters, detectType, defaultOperator, OPERATORS_BY_TYPE, TYPE_COLORS, TYPE_LABELS, type Operator, type Condition, type FieldType } from '../utils/buildFilter';
import {
  cycleSort, buildSort, buildProjection, knownFields, toggleHidden,
  loadHiddenFields, saveHiddenFields, sortTooltip, SORT_DIR_LABEL, SORT_DIR_HINT,
  type SortKey, type SortDir,
  cellText, addSortKey, setSortKeyField, setSortKeyDir, moveSortKey, removeSortKey, parseSort,
} from '../utils/docTable';
import { prettyDoc, formatJson, validateJson, parseEditable, parseDoc, parseNewDocs, toText, formatText, convertText, type DocFormat } from '../utils/editableJson';
import { lineOfPath, lineAt } from '../utils/jsonLines';
import { oidTitle } from '../utils/objectId';
import QueryHistoryMenu, { useQueryHistory } from './QueryHistoryMenu';
import { useVirtualRows, VirtualSpacer } from './VirtualRows';
import BulkEditModal from './BulkEditModal';
import ExplainModal from './ExplainModal';
import { showToast } from '../toast';
import { previewLabel, type QueryEntry } from '../utils/queryHistory';
import { previewJson, queryLine } from '../utils/previewJson';
import MonacoJsonEditor, { type MonacoJsonEditorHandle } from './MonacoJsonEditor';
import type { MonacoThemeName } from './MonacoQueryEditor';
import { currentMonacoTheme } from './monacoTheme';
import { InlineValueEditor, ValueModal } from './ValueEditor';
import {
  valueKind, isContainer, containerSummary, editText, editBlock, dotted, getAt,
  setUpdate, removeUpdate, renameUpdate, addFieldPath, patchSet, patchRemove, patchRename,
  type Path,
} from '../utils/fieldEdit';

type ViewMode = 'table' | 'tree' | 'json';

// Which of the three views a collection opens in, remembered across tabs and runs.
const VIEW_MODE_KEY = 'docViewMode';
export const loadViewMode = (): ViewMode => {
  try {
    const v = localStorage.getItem(VIEW_MODE_KEY);
    return v === 'table' || v === 'json' ? v : 'tree';
  } catch { return 'tree'; }
};
const saveViewMode = (m: ViewMode) => { try { localStorage.setItem(VIEW_MODE_KEY, m); } catch {} };

/** How a value reads in a table cell: containers summarised, ids and dates without the wrappers. */
function cellDisplay(v: any): { text: string; cls: string } {
  if (v === undefined) return { text: '', cls: '' };
  switch (valueKind(v)) {
    case 'null': return { text: 'null', cls: 'tree-val-null' };
    case 'boolean': return { text: String(v), cls: 'tree-val-bool' };
    case 'number': return { text: String(v), cls: 'tree-val-num' };
    case 'objectId': return { text: `ObjectId("${v.$oid}")`, cls: 'tree-val-oid' };
    case 'date': return { text: cellText(v), cls: 'tree-val-date' };
    case 'object': case 'array': return { text: containerSummary(v), cls: 'tree-summary' };
    default: return { text: cellText(v), cls: '' };
  }
}

/** The page as one read-only JSON array, in the editor's shell dialect. */
function pageJson(docs: any[]): string {
  if (docs.length === 0) return '[]';
  return '[\n' + docs.map(d => prettyDoc(d).replace(/^/gm, '  ')).join(',\n') + '\n]';
}

interface DocumentsViewProps {
  connectionId: string;
  database: string;
  collection: string;
  /** False for a tab that is mounted but not on screen — see `MainContent`. */
  active?: boolean;
  /** Connection flag: every write is refused by the main process anyway, this
   *  only keeps the buttons from offering what will be rejected. */
  readOnly?: boolean;
}

/** Case-insensitive match stepping shared by the edit and view find bars. */
function stepMatch(text: string, query: string, idx: number, dir: 1 | -1): { idx: number; start: number } | null {
  if (!query) return null;
  const hay = text.toLowerCase();
  const needle = query.toLowerCase();
  const positions: number[] = [];
  let pos = 0;
  while ((pos = hay.indexOf(needle, pos)) !== -1) { positions.push(pos); pos++; }
  if (positions.length === 0) return null;
  const next = ((idx + dir) % positions.length + positions.length) % positions.length;
  return { idx: next, start: positions[next] };
}

/** "3 / 12" — which match is selected, out of how many. Typing selects the first,
 *  so idx is always a shown match; clamped because editing can drop matches under it. */
function findCountLabel(query: string, idx: number, count: number): string {
  if (!query) return '';
  if (count === 0) return 'No matches';
  return `${Math.min(idx, count - 1) + 1} / ${count}`;
}

function escapeRe(s: string) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

interface DiffEntry {
  path: string;
  type: 'added' | 'removed' | 'changed';
  oldVal?: any;
  newVal?: any;
}

function diffObjects(orig: any, curr: any, path = ''): DiffEntry[] {
  if (typeof orig !== 'object' || typeof curr !== 'object' || orig === null || curr === null || Array.isArray(orig) || Array.isArray(curr)) {
    if (JSON.stringify(orig) !== JSON.stringify(curr)) {
      return [{ path: path || '(root)', type: 'changed', oldVal: orig, newVal: curr }];
    }
    return [];
  }
  const results: DiffEntry[] = [];
  const allKeys = new Set([...Object.keys(orig), ...Object.keys(curr)]);
  for (const key of allKeys) {
    const p = path ? `${path}.${key}` : key;
    if (!(key in orig)) {
      results.push({ path: p, type: 'added', newVal: curr[key] });
    } else if (!(key in curr)) {
      results.push({ path: p, type: 'removed', oldVal: orig[key] });
    } else if (JSON.stringify(orig[key]) !== JSON.stringify(curr[key])) {
      const sub = diffObjects(orig[key], curr[key], p);
      results.push(...(sub.length > 0 ? sub : [{ path: p, type: 'changed' as const, oldVal: orig[key], newVal: curr[key] }]));
    }
  }
  return results;
}

function computeDiff(origText: string, currText: string, format: DocFormat): DiffEntry[] | null {
  try {
    const orig = parseDoc(origText, format);
    const curr = parseDoc(currText, format);
    return diffObjects(orig, curr);
  } catch { return null; }
}

function truncate(v: any, max = 60): string {
  const s = JSON.stringify(v);
  return s.length > max ? s.slice(0, max) + '…' : s;
}

const inv = (ch: string, ...a: any[]) => (window as any).electron.invoke(ch, ...a);

// Line numbers are a pure UI preference, so they live in localStorage next to
// `theme` / `sidebarWidth`, and they are shared by every JSON editor.
const LINE_NUMBERS_KEY = 'docLineNumbers';
export const loadLineNumbers = () => localStorage.getItem(LINE_NUMBERS_KEY) !== 'false';
export const saveLineNumbers = (on: boolean) => localStorage.setItem(LINE_NUMBERS_KEY, String(on));

const WRAP_KEY = 'docEditorWrap';
// Query panel width, dragged from its left edge and remembered like the
// sidebar's. Out-of-range or unreadable values fall back to the default.
const QB_WIDTH_KEY = 'queryPanelWidth';
export const QB_DEFAULT_WIDTH = 270;
export const QB_MIN_WIDTH = 220;
export const QB_MAX_WIDTH = 900;
const clampQbWidth = (w: number) => Math.min(QB_MAX_WIDTH, Math.max(QB_MIN_WIDTH, Math.round(w)));
export const loadQbWidth = () => {
  try {
    const n = Number(localStorage.getItem(QB_WIDTH_KEY));
    return n >= QB_MIN_WIDTH && n <= QB_MAX_WIDTH ? n : QB_DEFAULT_WIDTH;
  } catch { return QB_DEFAULT_WIDTH; }
};
const saveQbWidth = (w: number) => { try { localStorage.setItem(QB_WIDTH_KEY, String(w)); } catch {} };

export const loadWrap = () => localStorage.getItem(WRAP_KEY) === 'true';
export const saveWrap = (on: boolean) => localStorage.setItem(WRAP_KEY, String(on));

function idToString(id: any): string {
  if (id === null || id === undefined) return '';
  if (typeof id === 'object' && '$oid' in id) return id.$oid;
  return String(id);
}

let condId = 0;

// Starting guesses for the row heights of the two view modes, used only until a
// row of that kind has actually been on screen. Both are a collapsed row: a
// table row is one line of text, a tree row is its header plus the gap.
// Exported so the tests can fake a layout that matches, and the arithmetic in
// their assertions stays exact.
export const TABLE_ROW_ESTIMATE = 28;
export const TREE_ROW_ESTIMATE = 32;

export default function DocumentsView({ connectionId, database, collection, active = true, readOnly = false }: DocumentsViewProps) {
  // Same detection as QueryTerminal/AggregationBuilder: App re-renders this
  // tree on theme change.
  const monacoTheme: MonacoThemeName = currentMonacoTheme();
  const [documents, setDocuments] = useState<any[]>([]);
  const [viewMode, setViewModeState] = useState<ViewMode>(loadViewMode);
  const setViewMode = (m: ViewMode) => { setViewModeState(m); saveViewMode(m); setEditingCell(null); };
  // Bumped on every load: the virtual lists drop their measured row heights
  // when it changes. Keyed on this rather than on `documents`, so that patching
  // one edited row in place does not throw away every other row's height.
  const [loadSeq, setLoadSeq] = useState(0);
  // The one value being edited in place, in whichever view is on screen.
  const [editingCell, setEditingCell] = useState<{ idx: number; path: Path } | null>(null);
  // Table only: the cell the keyboard acts on (arrows move it, Enter edits it).
  const [activeCell, setActiveCell] = useState<{ idx: number; col: number } | null>(null);
  const [fieldMenu, setFieldMenu] = useState<{ x: number; y: number; idx: number; path: Path; value: any } | null>(null);
  const [valueModal, setValueModal] = useState<{ idx: number; path: Path; add: boolean } | null>(null);
  // Closed by default: an empty builder took ~20% of the width to show a
  // placeholder. The toolbar Filter button opens it and carries the count.
  // Open by default: the filter is the first thing most visits to a collection need.
  const [showQB, setShowQB] = useState(true);
  const [qbWidth, setQbWidth] = useState(loadQbWidth);
  const startQbResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX, startW = qbWidth;
    let latest = startW;
    // The panel is on the right, so dragging its left edge leftwards widens it.
    const onMove = (ev: MouseEvent) => { latest = clampQbWidth(startW + startX - ev.clientX); setQbWidth(latest); };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      document.body.style.userSelect = '';
      saveQbWidth(latest);
    };
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };
  // A field from the tree is being dragged: the panel opens so there is
  // somewhere to drop it, and the drop zone lights up until the drag ends.
  const [fieldDragging, setFieldDragging] = useState(false);
  const [matchAll, setMatchAll] = useState(true);
  const [conditions, setConditions] = useState<Condition[]>([]);
  const [limit, setLimit] = useState(20);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  // Unfiltered totals come from collection metadata, so they are approximate.
  const [totalEstimated, setTotalEstimated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Multi-select
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const lastSelectedIdx = useRef<number | null>(null);
  // Edit/view modal
  const [editingDoc, setEditingDoc] = useState<any | null>(null);
  const [editJson, setEditJson] = useState('');
  const [originalEditJson, setOriginalEditJson] = useState('');
  // Shared by the add, edit and view modals; their text is held in this format.
  const [docFormat, setDocFormat] = useState<DocFormat>('json');
  const [editError, setEditError] = useState<string | null>(null);
  const [viewingDoc, setViewingDoc] = useState<any | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [expandTick, setExpandTick] = useState(0);
  const [expandTarget, setExpandTarget] = useState(false);
  const [docExpands, setDocExpands] = useState<Record<number, { tick: number; target: boolean }>>({});
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; idx: number } | null>(null);
  const [emptyCtxMenu, setEmptyCtxMenu] = useState<{ x: number; y: number } | null>(null);
  const [showQueryModal, setShowQueryModal] = useState(false);
  // The filter as JSON, editable: what Apply sends back into the builder.
  const [filterJson, setFilterJson] = useState('');
  const [filterJsonError, setFilterJsonError] = useState<string | null>(null);
  // The sort, edited next to the filter in the same modal.
  const [sortJson, setSortJson] = useState('');
  // A filter written as JSON that the builder cannot take apart (`$elemMatch`,
  // `$expr`, nested logic…). Kept whole and ANDed with the conditions.
  const [rawFilter, setRawFilter] = useState<any | null>(null);
  // Add document modal
  const [showAddDoc, setShowAddDoc] = useState(false);
  const [addJson, setAddJson] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const addEditorRef = useRef<MonacoJsonEditorHandle>(null);
  // Find in view modal
  const [viewFind, setViewFind] = useState('');
  const [showViewFind, setShowViewFind] = useState(false);
  // Find in edit modal
  const [editFind, setEditFind] = useState('');
  const [showEditFind, setShowEditFind] = useState(false);
  const [editFindIdx, setEditFindIdx] = useState(0);
  const editEditorRef = useRef<MonacoJsonEditorHandle>(null);
  const viewEditorRef = useRef<MonacoJsonEditorHandle>(null);
  const [viewFindIdx, setViewFindIdx] = useState(0);
  const viewFindRef = useRef<HTMLInputElement>(null);
  const editFindRef = useRef<HTMLInputElement>(null);
  // Line-number gutter, shared by the add and edit editors and remembered.
  const [lineNumbers, setLineNumbers] = useState(loadLineNumbers);
  // Soft-wrap, edit editor only, also remembered.
  const [editWrap, setEditWrap] = useState(loadWrap);
  // Edit modal fills the window while true; not persisted, resets per session.
  const [editMaximized, setEditMaximized] = useState(false);
  // Sort keys (in precedence order) and hidden fields. Both go to the server on
  // every load — see utils/docTable.ts. Sort resets per collection; the hidden
  // fields are remembered per collection in localStorage.
  const [sortKeys, setSortKeys] = useState<SortKey[]>([]);
  const [hiddenFields, setHiddenFields] = useState<string[]>([]);
  const [showFieldsMenu, setShowFieldsMenu] = useState(false);
  const [exportMenu, setExportMenu] = useState<{ x: number; y: number } | null>(null);
  const [showBulkEdit, setShowBulkEdit] = useState(false);
  const [showExplain, setShowExplain] = useState(false);

  useEffect(() => { saveLineNumbers(lineNumbers); }, [lineNumbers]);
  useEffect(() => { saveWrap(editWrap); }, [editWrap]);

  // Both view modes are windowed: a page limit of a few thousand used to put a
  // few thousand rows — or a few thousand `DocumentTree`s — in the DOM at once,
  // and laying that out is what locked the UI. Selection stays keyed by the
  // index into `documents`, never by what happens to be mounted, so select-all,
  // shift-ranges and the bulk bar count are unaffected by which rows exist.
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const tableBodyRef = useRef<HTMLTableSectionElement>(null);
  const tableWin = useVirtualRows({
    scrollerRef: tableScrollRef, listRef: tableBodyRef, count: documents.length,
    estimate: TABLE_ROW_ESTIMATE, resetKey: loadSeq,
  });
  const treeScrollRef = useRef<HTMLDivElement>(null);
  const treeListRef = useRef<HTMLDivElement>(null);
  const treeWin = useVirtualRows({
    scrollerRef: treeScrollRef, listRef: treeListRef, count: documents.length,
    estimate: TREE_ROW_ESTIMATE, resetKey: loadSeq,
  });

  // `keys`/`hidden` are explicit rather than read from state because every
  // caller that changes them loads in the same handler, before React has
  // re-rendered with the new value.
  const loadDocuments = async (filter: any, lim: number, pg: number, keys: SortKey[] = sortKeys, hidden: string[] = hiddenFields) => {
    setLoading(true); setError(null);
    try {
      const result = await inv(
        'get-documents', connectionId, database, collection, filter, lim, pg * lim,
        buildSort(keys), buildProjection(hidden),
      );
      setDocuments(result.docs);
      setLoadSeq(n => n + 1);
      setEditingCell(null); setActiveCell(null);
      setTotal(result.total);
      setTotalEstimated(!!result.estimated);
    } catch (err: any) { setError(err.message); }
    setLoading(false);
  };

  useEffect(() => {
    setConditions([]); setRawFilter(null); setSelectedIndices(new Set()); setDocExpands({});
    setPage(0); setTotal(0);
    const hidden = loadHiddenFields(connectionId, database, collection);
    setSortKeys([]); setHiddenFields(hidden); setShowFieldsMenu(false);
    loadDocuments({}, limit, 0, [], hidden);
  }, [connectionId, database, collection]);

  const history = useQueryHistory('filter', connectionId, database, collection);

  // The filter actually sent: the builder's conditions, ANDed with the custom
  // JSON filter when there is one. Arguments override state for the handlers
  // that load in the same tick as they set it.
  const currentFilter = (conds: Condition[] = conditions, all: boolean = matchAll, raw: any = rawFilter) =>
    combineFilters(raw, buildFilter(conds, all));

  // What the history remembers: conditions, plus the sort when there is one
  // (left out otherwise, so a sort-less entry reads exactly as it always did).
  const filterEntry = () => {
    const sort = buildSort(sortKeys);
    return {
      body: JSON.stringify({
        matchAll, conditions: conditions.map(({ id: _id, ...rest }) => rest),
        ...(sortKeys.length > 0 ? { sort: sortKeys } : {}),
        ...(rawFilter ? { raw: rawFilter } : {}),
      }),
      label: previewLabel(JSON.stringify(currentFilter()) + (sort ? ` sort ${JSON.stringify(sort)}` : '')),
    };
  };

  const applyFilter = () => {
    const filter = currentFilter();
    // An empty query is not worth remembering — it is what Reset does.
    if (conditions.length > 0 || sortKeys.length > 0 || rawFilter) {
      const entry = filterEntry();
      history.record(entry.body, entry.label);
    }
    setPage(0);
    loadDocuments(filter, limit, 0);
  };

  // A recalled filter carries no condition ids — they are per-session UI keys.
  const recallFilter = (entry: QueryEntry) => {
    let parsed: { matchAll: boolean; conditions: Omit<Condition, 'id'>[]; sort?: SortKey[]; raw?: any };
    try { parsed = JSON.parse(entry.body); } catch { return; }
    const restored = parsed.conditions.map(c => ({ ...c, id: ++condId }));
    const keys = Array.isArray(parsed.sort) ? parsed.sort : [];
    setConditions(restored);
    setMatchAll(parsed.matchAll);
    const raw = parsed.raw ?? null;
    setSortKeys(keys);
    setRawFilter(raw);
    setShowQB(true);
    setPage(0);
    loadDocuments(currentFilter(restored, parsed.matchAll, raw), limit, 0, keys);
  };
  // Reset clears the whole query panel, sort included.
  const resetFilter = () => { setConditions([]); setRawFilter(null); setSortKeys([]); setPage(0); loadDocuments({}, limit, 0, []); };

  // JSON editor for the filter. Apply takes the text apart into builder
  // conditions when it can; otherwise the whole thing stays as a custom JSON
  // filter rather than being trimmed to what the builder understands.
  const openFilterJson = () => {
    setFilterJson(prettyDoc(currentFilter()));
    setSortJson(JSON.stringify(buildSort(sortKeys) ?? {}, null, 2));
    setFilterJsonError(null);
    setShowQueryModal(true);
  };
  const applyFilterJson = () => {
    let parsed: any;
    try { parsed = parseEditable(filterJson.trim() || '{}'); } catch (e: any) { setFilterJsonError('Invalid JSON: ' + e.message); return; }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) { setFilterJsonError('A filter is a JSON object: { … }'); return; }
    let sortParsed: any;
    try { sortParsed = parseEditable(sortJson.trim() || '{}'); } catch (e: any) { setFilterJsonError('Invalid sort JSON: ' + e.message); return; }
    const sortRes = parseSort(sortParsed);
    if ('error' in sortRes) { setFilterJsonError(sortRes.error); return; }
    const keys = sortRes.keys;
    const split = splitFilter(parsed);
    const conds = split.conditions.map(c => ({ ...c, id: ++condId }));
    const all = split.conditions.length > 0 ? split.matchAll : matchAll;
    const raw = split.rest;
    setConditions(conds); setMatchAll(all); setRawFilter(raw); setSortKeys(keys);
    setShowQueryModal(false); setShowQB(true);
    setPage(0);
    loadDocuments(currentFilter(conds, all, raw), limit, 0, keys);
    if (raw) showToast(conds.length > 0
      ? 'Part of the filter kept as custom JSON — the builder cannot show it as conditions'
      : 'Kept as a custom JSON filter — the builder cannot show it as conditions');
  };
  const goToPage = (pg: number) => { setPage(pg); loadDocuments(currentFilter(), limit, pg); };

  // Sorting and hiding both re-run the query from page 0: the current page of a
  // differently-sorted result is a different set of documents, and a stale page
  // number would point past the end of nothing in particular.
  const applySort = (keys: SortKey[]) => {
    setSortKeys(keys); setPage(0); setSelectedIndices(new Set());
    loadDocuments(currentFilter(), limit, 0, keys);
  };
  const headerSort = (field: string, additive: boolean) => applySort(cycleSort(sortKeys, field, additive));
  const sortField = (field: string, dir: SortDir) => {
    const current = sortKeys.find(k => k.field === field);
    applySort(current && current.dir === dir ? sortKeys.filter(k => k.field !== field) : [{ field, dir }]);
  };

  const applyHidden = (hidden: string[]) => {
    setHiddenFields(hidden);
    saveHiddenFields(connectionId, database, collection, hidden);
    setPage(0);
    loadDocuments(currentFilter(), limit, 0, sortKeys, hidden);
  };

  // The fields popover is a plain absolutely-positioned div, not a modal, so it
  // needs its own outside-click handling; Escape rides the shared stack.
  const fieldsMenuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!showFieldsMenu) return;
    const onDown = (e: MouseEvent) => {
      if (!fieldsMenuRef.current?.contains(e.target as Node)) setShowFieldsMenu(false);
    };
    document.addEventListener('mousedown', onDown);
    const offEsc = onEscape(() => setShowFieldsMenu(false));
    return () => {
      document.removeEventListener('mousedown', onDown);
      offEsc();
    };
  }, [showFieldsMenu]);

  /**
   * The document as it is stored, not as the list shows it. While fields are
   * hidden the rows come back projected, and saving one of those would
   * `replaceOne` the hidden fields out of existence — so re-read the whole
   * document by `_id` before it reaches an editor or a viewer.
   */
  const fetchFull = async (doc: any): Promise<any> => {
    if (hiddenFields.length === 0) return doc;
    try {
      const res = await inv('get-documents', connectionId, database, collection, { _id: doc._id }, 1, 0, null, null);
      return res.docs?.[0] ?? doc;
    } catch { return doc; }
  };

  const openEdit = useCallback(async (doc: any) => {
    const full = await fetchFull(doc);
    const json = toText(full, docFormat);
    setEditingDoc(full);
    setEditJson(json);
    setOriginalEditJson(json);
    setEditError(null);
    setShowEditFind(false);
    setEditFind('');
  }, [hiddenFields, connectionId, database, collection]);

  const closeEdit = useCallback(async (skipConfirm = false) => {
    const isDirty = editJson !== originalEditJson;
    if (!skipConfirm && isDirty) {
      const ok = await showConfirm({ message: 'Close without saving changes?' });
      if (!ok) return;
    }
    setEditingDoc(null);
  }, [editJson, originalEditJson]);

  // Escape closes whatever is innermost. Registered per modal so the stack
  // order matches what the user sees; the find bar goes before its modal.
  useEffect(() => {
    if (!active || !editingDoc) return;
    return onEscape(() => {
      if (showEditFind) { setShowEditFind(false); setEditFind(''); return; }
      // Same path as the Cancel button: it asks before throwing away edits.
      closeEdit();
    });
  }, [active, editingDoc, showEditFind, closeEdit]);

  useEffect(() => {
    if (!active || !viewingDoc) return;
    return onEscape(() => {
      if (showViewFind) { setShowViewFind(false); setViewFind(''); return; }
      setViewingDoc(null);
    });
  }, [active, viewingDoc, showViewFind]);

  useEffect(() => active && showAddDoc ? onEscape(() => setShowAddDoc(false)) : undefined, [active, showAddDoc]);
  useEffect(() => active && showQueryModal ? onEscape(() => setShowQueryModal(false)) : undefined, [active, showQueryModal]);

  // Alt+Enter runs, from anywhere in the view — including from inside the
  // filter fields, which is where you are when you want to run. Ctrl+Enter in
  // the modals keeps its own meaning (save), so this only fires with no modal.
  useEffect(() => {
    if (!active || editingDoc || viewingDoc || showAddDoc || showQueryModal || showExplain) return;
    return onRunKey(e => { e.preventDefault(); applyFilter(); });
  }, [active, editingDoc, viewingDoc, showAddDoc, showQueryModal, showExplain, conditions, matchAll, limit, sortKeys, hiddenFields]);

  const openAddDoc = useCallback(() => {
    setAddJson(convertText('', docFormat, docFormat));
    setAddError(null);
    setShowAddDoc(true);
    const caret = docFormat === 'json' ? 4 : 0;
    setTimeout(() => addEditorRef.current?.selectOffsetRange(caret, caret), 50);
  }, [docFormat]);

  const handleAddSave = async () => {
    setAddError(null);
    let docs: any[];
    try { docs = parseNewDocs(addJson, docFormat); } catch (e: any) { setAddError('Invalid document: ' + e.message); return; }
    try {
      await inv('insert-documents', connectionId, database, collection, docs);
      setShowAddDoc(false);
      loadDocuments(currentFilter(), limit, page);
    } catch (err: any) { setAddError(err.message); }
  };

  const openView = useCallback(async (doc: any) => {
    setViewingDoc(await fetchFull(doc));
    setShowViewFind(false);
    setViewFind('');
  }, [hiddenFields, connectionId, database, collection]);

  // Multi-select click handler
  const handleDocClick = useCallback((idx: number, e: React.MouseEvent) => {
    if (e.ctrlKey || e.metaKey) {
      setSelectedIndices(prev => {
        const n = new Set(prev);
        if (n.has(idx)) n.delete(idx); else n.add(idx);
        return n;
      });
    } else if (e.shiftKey && lastSelectedIdx.current !== null) {
      const from = Math.min(lastSelectedIdx.current, idx);
      const to = Math.max(lastSelectedIdx.current, idx);
      setSelectedIndices(prev => {
        const n = new Set(prev);
        for (let i = from; i <= to; i++) n.add(i);
        return n;
      });
    } else {
      setSelectedIndices(new Set([idx]));
    }
    lastSelectedIdx.current = idx;
  }, []);

  const handleBulkDelete = useCallback(async () => {
    if (readOnly) return;
    if (selectedIndices.size === 0) return;
    const count = selectedIndices.size;
    const ok = await showConfirm({ message: `Delete ${count} document${count !== 1 ? 's' : ''}?`, danger: true, confirmText: 'Delete' });
    if (!ok) return;
    try {
      const toDelete = [...selectedIndices].map(i => documents[i]).filter(Boolean);
      await Promise.all(toDelete.map(doc =>
        inv('delete-document', connectionId, database, collection, idToString(doc._id))
      ));
      setSelectedIndices(new Set());
      loadDocuments(currentFilter(), limit, page);
    } catch (err: any) { setError(err.message); }
  }, [selectedIndices, documents, connectionId, database, collection, conditions, limit]);

  const handleBulkCopy = useCallback(() => {
    if (selectedIndices.size === 0) return;
    const docs = [...selectedIndices].sort((a, b) => a - b).map(i => documents[i]).filter(Boolean);
    const text = docs.length === 1 ? JSON.stringify(docs[0], null, 2) : JSON.stringify(docs, null, 2);
    navigator.clipboard.writeText(text);
  }, [selectedIndices, documents]);

  /**
   * One field across the selection. Typed confirmation is deliberately not
   * used here — this is reversible per field, unlike a drop — but the update
   * document is shown in the modal before it runs.
   */
  const applyBulkEdit = async (update: Record<string, any>, description: string) => {
    const ids = [...selectedIndices].map(i => documents[i]).filter(Boolean).map(d => idToString(d._id));
    if (!await showConfirm({ title: 'Edit field', message: `${description}?`, confirmText: 'Apply' })) return;
    try {
      const res = await inv('bulk-update-documents', connectionId, database, collection, ids, update);
      setShowBulkEdit(false);
      showToast({ message: `${res.modifiedCount} document${res.modifiedCount === 1 ? '' : 's'} updated`, kind: 'success' });
      loadDocuments(currentFilter(), limit, page);
    } catch (err: any) { setError(err.message); }
  };

  const handlePaste = useCallback(async () => {
    if (readOnly) return;
    try {
      const text = await navigator.clipboard.readText();
      let parsed: any;
      try { parsed = JSON.parse(text); } catch { setError('Clipboard does not contain valid JSON'); return; }
      const docs = Array.isArray(parsed) ? parsed : [parsed];
      // Remove _id from pasted docs to avoid duplicate key errors
      const cleaned = docs.map(({ _id: _, ...rest }: any) => rest);
      await inv('insert-documents', connectionId, database, collection, cleaned);
      loadDocuments(currentFilter(), limit, page);
    } catch (err: any) { setError('Paste failed: ' + err.message); }
  }, [connectionId, database, collection, conditions, limit]);

  const getKeys = (): string[] => {
    if (documents.length === 0) return [];
    const keys = new Set<string>();
    documents.forEach(doc => Object.keys(doc).forEach(k => keys.add(k)));
    return Array.from(keys);
  };

  const keys = getKeys();

  // Global keyboard shortcuts. Bound only by the tab on screen: every tab ever
  // opened stays mounted, so an unguarded handler would fire Ctrl+D once per
  // open documents tab.
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      // Escape is not handled here at all: it goes through the shared stack
      // below, so the innermost thing open is the one that closes.
      // Inside a text field these keys belong to the field: Ctrl+C/V/X are the
      // clipboard, Delete/Backspace delete characters — not documents.
      if (isTypingTarget(e.target)) return;
      // An open inline editor owns the keyboard: focus may be on its type
      // picker or buttons, which are not typing targets, and Delete there must
      // not turn into "delete the selected documents".
      if (showAddDoc || showExplain || valueModal || editingCell) return;
      if (editingDoc) {
        if (e.ctrlKey && e.key === 'f') { e.preventDefault(); setShowEditFind(v => !v); setTimeout(() => editFindRef.current?.focus(), 50); }
        if (e.ctrlKey && e.key === 'Enter') { e.preventDefault(); handleSave(); }
        return;
      }
      if (viewingDoc) {
        if (e.ctrlKey && e.key === 'f') { e.preventDefault(); setShowViewFind(v => !v); setTimeout(() => viewFindRef.current?.focus(), 50); }
        return;
      }
      if (e.ctrlKey && e.key === 'd') { e.preventDefault(); if (!readOnly) openAddDoc(); return; }
      if (e.ctrlKey && (e.key === 'a' || e.key === 'A')) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        if (documents.length > 0) setSelectedIndices(new Set(documents.map((_, i) => i)));
        return;
      }
      if (e.ctrlKey && e.key === 'c') {
        if (selectedIndices.size > 0) { e.preventDefault(); handleBulkCopy(); }
        return;
      }
      if (e.ctrlKey && e.key === 'v') {
        e.preventDefault(); handlePaste();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIndices.size > 0) {
        e.preventDefault();
        handleBulkDelete();
        return;
      }
      // Table cell cursor: arrows move it, Enter / F2 edit the value under it.
      if (viewMode === 'table' && activeCell && !editingCell && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const cols = keys.length;
        const move = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
        if (move) {
          e.preventDefault();
          const idx = Math.min(documents.length - 1, Math.max(0, activeCell.idx + move[0]));
          const col = Math.min(cols - 1, Math.max(0, activeCell.col + move[1]));
          setActiveCell({ idx, col });
          setSelectedIndices(new Set([idx])); lastSelectedIdx.current = idx;
          tableBodyRef.current?.querySelector(`[data-row="${idx}"]`)?.scrollIntoView({ block: 'nearest' });
          return;
        }
        if ((e.key === 'Enter' || e.key === 'F2') && keys[activeCell.col]) {
          e.preventDefault();
          const k = keys[activeCell.col];
          const doc = documents[activeCell.idx];
          if (k === '_id') { if (doc) (readOnly ? openView : openEdit)(doc); }
          else startEdit(activeCell.idx, [k]);
          return;
        }
      }
      const singleIdx = selectedIndices.size === 1 ? [...selectedIndices][0] : null;
      if (singleIdx === null) return;
      const doc = documents[singleIdx];
      if (!doc) return;
      if (e.ctrlKey && e.key === 'j') { e.preventDefault(); openEdit(doc); }
      if (e.key === 'F3') { e.preventDefault(); openView(doc); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, readOnly, selectedIndices, documents, editingDoc, viewingDoc, showAddDoc, showExplain, showEditFind, openEdit, openView, openAddDoc, handleBulkDelete, handleBulkCopy, handlePaste, viewMode, activeCell, editingCell, keys, valueModal]);

  // Find in the edit / view editors: step to the next (or previous) match and select it.
  const findInEdit = useCallback((dir: 1 | -1 = 1) => {
    const next = stepMatch(editJson, editFind, editFindIdx, dir);
    if (!next) return;
    setEditFindIdx(next.idx);
    editEditorRef.current?.selectOffsetRange(next.start, next.start + editFind.length);
  }, [editJson, editFind, editFindIdx]);

  const allFields = (): { field: string; type: FieldType }[] => {
    const map = new Map<string, FieldType>();
    documents.forEach(doc => {
      Object.entries(doc).forEach(([k, v]) => {
        if (!map.has(k)) map.set(k, detectType(v));
      });
    });
    return Array.from(map.entries()).map(([field, type]) => ({ field, type })).sort((a, b) => a.field.localeCompare(b.field));
  };

  const addCondition = (field: string, type: FieldType = 'string', value = '') => {
    setConditions(prev => [...prev, { id: ++condId, field, op: defaultOperator(type), value, type }]);
  };
  const addFilterFromTree = (field: string, type: FieldType, value: string) => {
    addCondition(field, type, value);
    setShowQB(true);
  };
  const onTreeFieldDrag = (dragging: boolean) => {
    setFieldDragging(dragging);
    if (dragging) setShowQB(true);
  };
  const updateCondition = (id: number, changes: Partial<Condition>) => {
    setConditions(prev => prev.map(c => {
      if (c.id !== id) return c;
      const updated = { ...c, ...changes };
      if (changes.type && changes.type !== c.type) {
        updated.op = defaultOperator(changes.type);
        updated.value = '';
      }
      if (changes.op && changes.op !== c.op) updated.value = '';
      return updated;
    }));
  };
  const removeCondition = (id: number) => {
    setConditions(prev => prev.filter(c => c.id !== id));
  };

  const handleDropField = (e: React.DragEvent) => {
    e.preventDefault(); setDragOver(false); setFieldDragging(false);
    const raw = e.dataTransfer.getData('qb-field');
    if (raw) {
      try {
        const { field, type, value } = JSON.parse(raw);
        addCondition(field, type as FieldType, value);
        return;
      } catch {}
    }
    const plain = e.dataTransfer.getData('field');
    if (plain) addCondition(plain);
  };

  const handleSave = async () => {
    setEditError(null);
    let parsed: any;
    try { parsed = parseDoc(editJson, docFormat); } catch (e: any) { setEditError(`Invalid ${docFormat.toUpperCase()}: ` + e.message); return; }
    try {
      await inv('update-document', connectionId, database, collection, idToString(editingDoc._id), parsed);
      setEditingDoc(null);
      loadDocuments(currentFilter(), limit, page);
    } catch (err: any) { setEditError(err.message); }
  };

  // ── In-place field edits ───────────────────────────────────────────────────
  // One `updateOne` with an update operator, then the row is patched locally
  // rather than the page re-fetched — see utils/fieldEdit.ts.
  const runFieldUpdate = async (idx: number, update: Record<string, any>, patch: (doc: any) => any) => {
    const doc = documents[idx];
    if (!doc) throw new Error('The document is no longer on this page');
    await inv('update-fields', connectionId, database, collection, doc._id, update);
    setDocuments(prev => prev.map((d, i) => (i === idx ? patch(d) : d)));
  };

  const startEdit = (idx: number, path: Path) => {
    if (readOnly) return;
    const why = editBlock(path);
    if (why) { showToast({ message: why, kind: 'error' }); return; }
    const value = getAt(documents[idx], path);
    // Objects and arrays need room, and so does a string with line breaks: an
    // <input> would silently drop them on the first keystroke.
    if (isContainer(value) || (typeof value === 'string' && /[\r\n]/.test(value))) {
      setValueModal({ idx, path, add: false }); return;
    }
    setEditingCell({ idx, path });
  };

  const commitEdit = async (idx: number, path: Path, value: any) => {
    await runFieldUpdate(idx, setUpdate(path, value), d => patchSet(d, path, value));
    setEditingCell(null);
  };

  const fieldAction = async (what: string, run: () => Promise<void>) => {
    try { await run(); } catch (err: any) { showToast({ message: `${what} failed: ${err.message}`, kind: 'error' }); }
  };

  const setFieldNull = (idx: number, path: Path) => fieldAction('Set to null', () =>
    runFieldUpdate(idx, setUpdate(path, null), d => patchSet(d, path, null)));

  const removeField = async (idx: number, path: Path) => {
    const doc = documents[idx];
    if (!await showConfirm({ message: `Remove field "${dotted(path)}" from document ${idToString(doc?._id)}?`, danger: true, confirmText: 'Remove' })) return;
    fieldAction('Remove field', () => runFieldUpdate(idx, removeUpdate(doc, path), d => patchRemove(d, path)));
  };

  const renameField = async (idx: number, path: Path) => {
    const doc = documents[idx];
    const current = String(path[path.length - 1]);
    const name = await showInput({ title: 'Rename field', message: `New name for "${dotted(path)}"`, defaultValue: current });
    if (name == null || name.trim() === current) return;
    fieldAction('Rename field', async () => {
      const update = renameUpdate(doc, path, name);
      await runFieldUpdate(idx, update, d => patchRename(d, path, name.trim()));
    });
  };

  const copyText = (text: string, what: string) => {
    navigator.clipboard.writeText(text).then(() => showToast(`${what} copied`), () => {});
  };

  const buildFieldItems = (idx: number, path: Path, value: any): ContextMenuEntry[] => {
    const blocked = readOnly || editBlock(path) !== null;
    const parent = path.slice(0, -1);
    const parentValue = parent.length ? getAt(documents[idx], parent) : documents[idx];
    const container = isContainer(value);
    const kindLabel = valueKind(value);
    const filterValue = kindLabel === 'objectId' ? value.$oid : kindLabel === 'date' ? String(value.$date) : value == null ? '' : String(value);
    return [
      { label: 'Edit value', icon: 'edit', shortcut: container || viewMode !== 'table' ? undefined : 'Enter', disabled: blocked, onClick: () => startEdit(idx, path) },
      { label: 'Edit value in dialog…', icon: 'expand', disabled: blocked, onClick: () => setValueModal({ idx, path, add: false }) },
      { label: 'Set to null', icon: 'clear', disabled: blocked || value === null, onClick: () => setFieldNull(idx, path) },
      { label: 'Rename field…', icon: 'wrench', disabled: blocked || Array.isArray(parentValue), onClick: () => renameField(idx, path) },
      { label: 'Remove field', icon: 'trash', disabled: blocked, onClick: () => removeField(idx, path) },
      { separator: true },
      { label: container ? 'Add field inside…' : 'Add field next to it…', icon: 'plus', disabled: readOnly,
        onClick: () => setValueModal({ idx, path: container ? path : parent, add: true }) },
      { separator: true },
      { label: 'Copy value', icon: 'copy', onClick: () => copyText(container ? prettyDoc(value) : editText(value), 'Value') },
      { label: 'Copy field path', icon: 'copy', onClick: () => copyText(dotted(path), 'Field path') },
      ...(!container ? [{ label: 'Filter on this value', icon: 'filter' as const, onClick: () => {
        const filterPath = path.filter(s => typeof s !== 'number').map(String).join('.');
        addFilterFromTree(filterPath, detectType(value), filterValue);
      } }] : []),
      { separator: true },
      ...buildCtxItems(idx),
    ];
  };

  const openFieldMenu = (e: React.MouseEvent, idx: number, path: Path, value: any) => {
    e.preventDefault(); e.stopPropagation();
    if (!selectedIndices.has(idx)) handleDocClick(idx, e);
    setFieldMenu({ x: e.clientX, y: e.clientY, idx, path, value });
  };

  const handleDelete = async (doc: any) => {
    if (!await showConfirm({ message: `Delete document ${idToString(doc._id)}?`, danger: true, confirmText: 'Delete' })) return;
    try {
      await inv('delete-document', connectionId, database, collection, idToString(doc._id));
      loadDocuments(currentFilter(), limit, page);
    } catch (err: any) { setError(err.message); }
  };

  const handleCopy = (doc: any) => {
    navigator.clipboard.writeText(JSON.stringify(doc, null, 2));
  };

  const handleExport = (doc: any) => {
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `doc_${idToString(doc._id)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  /**
   * Export through the main process: the documents never come back to the
   * renderer, they go from the cursor straight to the file the native dialog
   * picked. `scope: 'view'` is what the toolbar shows — same filter, same sort,
   * same visible fields; `'all'` ignores every one of them.
   */
  const exportDocuments = async (format: 'json' | 'ndjson' | 'csv', scope: 'view' | 'all') => {
    const isView = scope === 'view';
    try {
      const res = await inv('export-documents', {
        connectionId, dbName: database, collection, format,
        filter: isView ? currentFilter() : {},
        sort: isView ? buildSort(sortKeys) : null,
        projection: isView ? buildProjection(hiddenFields) : null,
        filtered: isView && conditions.length > 0,
      });
      if (res.canceled) return;
      await showAlert({
        title: 'Export complete',
        message: `${res.count} document${res.count === 1 ? '' : 's'} written.`,
        detail: res.filePath,
      });
    } catch (err: any) { setError(err.message); }
  };

  const exportItems = (): ContextMenuEntry[] => {
    const forScope = (scope: 'view' | 'all'): ContextMenuEntry[] =>
      (['json', 'ndjson', 'csv'] as const).map(f => ({
        label: f.toUpperCase(),
        icon: 'download' as const,
        onClick: () => exportDocuments(f, scope),
      }));
    return [
      { label: `Current view — filter, sort, ${hiddenFields.length > 0 ? 'visible fields only' : 'all fields'}`, icon: 'filter', disabled: true, onClick: () => {} },
      ...forScope('view'),
      { separator: true },
      { label: 'Whole collection', icon: 'collection', disabled: true, onClick: () => {} },
      ...forScope('all'),
    ];
  };

  const buildCtxItems = (idx: number): ContextMenuEntry[] => {
    const doc = documents[idx];
    return [
      { label: 'View', icon: 'eye', shortcut: 'F3', onClick: () => openView(doc) },
      { label: 'Edit', icon: 'edit', shortcut: 'Ctrl+J', disabled: readOnly, onClick: () => openEdit(doc) },
      { separator: true },
      { label: 'Expand all', icon: 'expandAll', onClick: () => setDocExpands(p => ({ ...p, [idx]: { tick: (p[idx]?.tick || 0) + 1, target: true } })) },
      { label: 'Collapse all', icon: 'collapseAll', onClick: () => setDocExpands(p => ({ ...p, [idx]: { tick: (p[idx]?.tick || 0) + 1, target: false } })) },
      { separator: true },
      { label: 'Copy', icon: 'copy', shortcut: 'Ctrl+C', onClick: () => handleCopy(doc) },
      { label: 'Export JSON', icon: 'save', onClick: () => handleExport(doc) },
      { separator: true },
      { label: 'Add field…', icon: 'plus', disabled: readOnly, onClick: () => setValueModal({ idx, path: [], add: true }) },
      { separator: true },
      { label: 'Delete', icon: 'trash', disabled: readOnly, onClick: () => handleDelete(doc) },
    ];
  };

  const fieldOptions = knownFields(documents, hiddenFields).sort((a, b) => a === '_id' ? -1 : b === '_id' ? 1 : a.localeCompare(b));
  let jsonValid: string | null = null;
  if (editingDoc) try { parseDoc(editJson, docFormat); } catch (e: any) { jsonValid = e.message; }
  const switchFormat = (to: DocFormat) => {
    if (to === docFormat) return;
    const convert = (text: string) => convertText(text, docFormat, to);
    setAddJson(convert);
    setEditJson(convert);
    setOriginalEditJson(convert);
    setDocFormat(to);
  };
  const formatTabs = (
    <div className="view-toggle" role="group" aria-label="Document format">
      {(['json', 'yaml'] as const).map(f => (
        <button key={f} className={docFormat === f ? 'active' : ''} aria-pressed={docFormat === f}
          onClick={() => switchFormat(f)}>{f.toUpperCase()}</button>
      ))}
    </div>
  );

  const findMatchCount = (text: string, query: string) => {
    if (!query) return 0;
    return (text.match(new RegExp(escapeRe(query), 'gi')) || []).length;
  };
  const editMatchCount = findMatchCount(editJson, editFind);
  const viewText = viewingDoc ? toText(viewingDoc, docFormat) : '';
  const viewMatchCount = findMatchCount(viewText, viewFind);
  const findInView = (dir: 1 | -1) => {
    const next = stepMatch(viewText, viewFind, viewFindIdx, dir);
    if (!next) return;
    setViewFindIdx(next.idx);
    viewEditorRef.current?.selectOffsetRange(next.start, next.start + viewFind.length);
  };
  // Typing in a find box jumps to the first match, keeping the focus in the box.
  // idx stays 0, so the next Enter moves on to the second one.
  const revealFirstMatch = (ref: typeof viewEditorRef, text: string, query: string) => {
    const first = stepMatch(text, query, -1, 1);
    if (first) ref.current?.selectOffsetRange(first.start, first.start + query.length, false);
  };
  const toggleViewFind = () => { setShowViewFind(v => !v); setTimeout(() => viewFindRef.current?.focus(), 50); };

  const hasSelection = selectedIndices.size > 0;
  // Only built while the JSON view is on: a page can hold thousands of documents.
  const jsonText = useMemo(() => (viewMode === 'json' ? pageJson(documents) : ''), [viewMode, documents]);

  return (
    <div className="docs-view">
      <div className="toolbar">
        <div className="view-toggle">
          <button className={viewMode === 'table' ? 'active' : ''} onClick={() => setViewMode('table')}>
            <span className="toolbar-label"><Icon name="menu" size={13} /> Table</span>
          </button>
          <button className={viewMode === 'tree' ? 'active' : ''} onClick={() => setViewMode('tree')}>
            <span className="toolbar-label"><Icon name="tree" size={13} /> Tree</span>
          </button>
          <button className={viewMode === 'json' ? 'active' : ''} onClick={() => setViewMode('json')}
            title="The page as JSON, read-only">
            <span className="toolbar-label"><Icon name="braces" size={13} /> JSON</span>
          </button>
        </div>
        <button
          className={`secondary${showQB ? ' active-secondary' : ''}`}
          onClick={() => setShowQB(v => !v)}
          title="Toggle query builder"
        >
          <span className="toolbar-label"><Icon name="filter" size={13} /> Filter{conditions.length > 0 ? ` (${conditions.length})` : ''}</span>
        </button>
        <button
          className="secondary"
          title="Export documents"
          onClick={e => {
            const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
            setExportMenu({ x: r.left, y: r.bottom + 4 });
          }}
        >
          <span className="toolbar-label"><Icon name="download" size={13} /> Export</span>
        </button>
        <QueryHistoryMenu
          history={history}
          onPick={recallFilter}
          current={filterEntry}
        />
        <div className="fields-menu-wrap" ref={fieldsMenuRef}>
          <button
            className={`secondary${showFieldsMenu ? ' active-secondary' : ''}`}
            onClick={() => setShowFieldsMenu(v => !v)}
            title="Show/hide fields and sort"
          >
            <span className="toolbar-label">
              <Icon name="columns" size={13} /> Fields{hiddenFields.length > 0 ? ` (${hiddenFields.length} hidden)` : ''}
            </span>
          </button>
          {showFieldsMenu && (
            <div className="fields-menu">
              <div className="fields-menu-head">
                <span>Fields</span>
                <span className="fields-menu-hint">ASC = A→Z, oldest first · shift-click a column header to add a second key</span>
              </div>
              <div className="fields-menu-list">
                {fieldOptions.length === 0 && <div className="fields-menu-empty">No fields yet</div>}
                {fieldOptions.map(field => {
                  const key = sortKeys.find(k => k.field === field);
                  const hidden = hiddenFields.includes(field);
                  return (
                    <div key={field} className="fields-menu-row">
                      <label className="fields-menu-name" title={field === '_id' ? '_id is always shown — edit and delete need it' : field}>
                        <input
                          type="checkbox"
                          checked={!hidden}
                          disabled={field === '_id'}
                          onChange={() => applyHidden(toggleHidden(hiddenFields, field))}
                        />
                        <span className={hidden ? 'fields-menu-hidden' : ''}>{field}</span>
                      </label>
                      <button
                        className={`fields-sort-btn${key?.dir === 1 ? ' active' : ''}`}
                        title={`Sort ${field} ascending — ${SORT_DIR_HINT[1]}${key?.dir === 1 ? ' (click again to remove)' : ''}`}
                        onClick={() => sortField(field, 1)}
                      ><Icon name="arrowUp" size={11} /> ASC</button>
                      <button
                        className={`fields-sort-btn${key?.dir === -1 ? ' active' : ''}`}
                        title={`Sort ${field} descending — ${SORT_DIR_HINT[-1]}${key?.dir === -1 ? ' (click again to remove)' : ''}`}
                        onClick={() => sortField(field, -1)}
                      ><Icon name="arrowDown" size={11} /> DESC</button>
                    </div>
                  );
                })}
              </div>
              <div className="fields-menu-foot">
                <button className="secondary btn-xs" disabled={hiddenFields.length === 0} onClick={() => applyHidden([])}>Show all</button>
                <button className="secondary btn-xs" disabled={sortKeys.length === 0} onClick={() => applySort([])}>Clear sort</button>
              </div>
            </div>
          )}
        </div>
        {sortKeys.length > 0 && (
          <div className="sort-chips">
            {sortKeys.map(k => (
              <button
                key={k.field}
                className="sort-chip"
                title={`Sorted ${SORT_DIR_LABEL[k.dir]} by ${k.field} (${SORT_DIR_HINT[k.dir]}).\nClick to remove this sort key.`}
                onClick={() => applySort(sortKeys.filter(s => s.field !== k.field))}
              >
                {k.field}
                <Icon name={k.dir === 1 ? 'arrowUp' : 'arrowDown'} size={10} />
                {k.dir === 1 ? 'ASC' : 'DESC'}
                <Icon name="close" size={10} />
              </button>
            ))}
          </div>
        )}
        <span className="toolbar-label toolbar-limit-label">Limit:</span>
        {/* Clamped to 1: `limit: 0` is "no limit" to MongoDB, so an emptied
            field used to fetch the whole collection. Big pages are fine now —
            the rows are windowed — but they are still one round trip. */}
        <input
          type="number" className="toolbar-limit-input" min={1} value={limit}
          title="Documents per page. Rows are windowed, so a few thousand scroll without freezing"
          onChange={e => setLimit(Math.max(1, Math.floor(Number(e.target.value)) || 1))}
        />
        <button onClick={applyFilter} disabled={loading}>{loading ? '…' : <><Icon name="play" size={12} /> Run</>}</button>
        <button className="secondary" onClick={resetFilter}><Icon name="refresh" size={13} /> Reset</button>
        <button
          className="secondary" onClick={() => setShowExplain(true)}
          title="Explain this filter — index usage, documents examined, timings"
        ><Icon name="plan" size={13} /> Explain</button>
        <button
          className="secondary" onClick={openAddDoc} disabled={readOnly}
          title={readOnly ? 'This connection is read-only' : 'Add document (Ctrl+D)'}
        ><Icon name="plus" size={13} /> Add</button>
        {/* Paste creates documents, so it belongs next to Add — it is the one
            bulk action that works with nothing selected. */}
        <button
          className="secondary" onClick={handlePaste} disabled={readOnly}
          title={readOnly ? 'This connection is read-only' : 'Paste from clipboard (Ctrl+V)'}
        ><Icon name="pin" size={13} /> Paste</button>
        {viewMode === 'tree' && (
          <>
            <div className="toolbar-divider" />
            <button className="secondary" title="Expand all" onClick={() => { setExpandTarget(true); setExpandTick(t => t + 1); }}><Icon name="expandAll" size={13} /></button>
            <button className="secondary" title="Collapse all" onClick={() => { setExpandTarget(false); setExpandTick(t => t + 1); }}><Icon name="collapseAll" size={13} /></button>
          </>
        )}
      </div>

      {error && <div className="docs-error">{error}</div>}

      <div className="docs-split">

        <div className="docs-main-wrap">
        <div
          className="docs-main"
          onContextMenu={e => { e.preventDefault(); setEmptyCtxMenu({ x: e.clientX, y: e.clientY }); }}
        >
          {documents.length === 0 && !loading && !error && (
            <div className="docs-empty">No documents</div>
          )}

          {viewMode === 'table' && keys.length > 0 && (
            <div className={`document-table${tableWin.windowed ? ' windowed' : ''}`} ref={tableScrollRef}>
              <table>
                <thead>
                  <tr>
                    <th className="doc-check-cell">
                      <input
                        type="checkbox"
                        checked={documents.length > 0 && selectedIndices.size === documents.length}
                        ref={el => { if (el) el.indeterminate = selectedIndices.size > 0 && selectedIndices.size < documents.length; }}
                        onChange={() => {
                          if (selectedIndices.size === documents.length) setSelectedIndices(new Set());
                          else setSelectedIndices(new Set(documents.map((_, i) => i)));
                        }}
                      />
                    </th>
                    {keys.map(k => {
                      const sk = sortKeys.find(s => s.field === k);
                      const rank = sortKeys.findIndex(s => s.field === k);
                      return (
                        <th
                          key={k}
                          className={`doc-th-sortable${sk ? ' sorted' : ''}`}
                          title={sortTooltip(k, sk?.dir ?? null)}
                          onClick={e => headerSort(k, e.shiftKey)}
                          // Shift-click on a header extends the text selection otherwise.
                          onMouseDown={e => { if (e.shiftKey) e.preventDefault(); }}
                        >
                          {k}
                          {sk && (
                            // Arrow *and* the word: an arrow alone leaves people
                            // guessing which end a date or a string sorts from.
                            <span className="doc-th-sort">
                              <Icon name={sk.dir === 1 ? 'arrowUp' : 'arrowDown'} size={11} />
                              {sk.dir === 1 ? 'ASC' : 'DESC'}
                              {sortKeys.length > 1 && <span className="doc-th-rank">{rank + 1}</span>}
                            </span>
                          )}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody ref={tableBodyRef}>
                  <VirtualSpacer height={tableWin.padTop} colSpan={keys.length + 1} />
                  {documents.slice(tableWin.start, tableWin.end).map((doc, i) => {
                    const idx = tableWin.start + i;
                    return (
                      <tr key={idx}
                        ref={tableWin.rowRef(idx)}
                        data-row={idx}
                        className={selectedIndices.has(idx) ? 'doc-row-selected' : ''}
                        onClick={e => handleDocClick(idx, e)}
                        onMouseDown={e => { if (e.shiftKey) e.preventDefault(); }}
                        onDoubleClick={() => openEdit(doc)}
                        onContextMenu={e => { e.preventDefault(); e.stopPropagation(); handleDocClick(idx, e); setCtxMenu({ x: e.clientX, y: e.clientY, idx }); }}
                      >
                        <td className="doc-check-cell" onClick={e => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedIndices.has(idx)}
                            onChange={() => {
                              setSelectedIndices(prev => {
                                const n = new Set(prev);
                                if (n.has(idx)) n.delete(idx); else n.add(idx);
                                return n;
                              });
                              lastSelectedIdx.current = idx;
                            }}
                          />
                        </td>
                        {keys.map((k, c) => {
                          const v = doc[k];
                          const d = cellDisplay(v);
                          const editing = editingCell?.idx === idx && editingCell.path.length === 1 && editingCell.path[0] === k;
                          const isActive = activeCell?.idx === idx && activeCell.col === c;
                          return (
                            <td
                              key={k}
                              className={`${d.cls}${isActive ? ' doc-cell-active' : ''}${editing ? ' doc-cell-editing' : ''}`}
                              title={oidTitle(v) ?? (k === '_id' ? 'Double-click to edit the document'
                                : readOnly ? undefined : 'Double-click to edit · right-click for more')}
                              onClick={() => setActiveCell({ idx, col: c })}
                              onDoubleClick={e => {
                                e.stopPropagation();
                                window.getSelection()?.removeAllRanges();
                                // The id is the document's identity: it opens the
                                // whole document rather than an edit of itself.
                                if (k === '_id') { if (!readOnly) openEdit(doc); else openView(doc); return; }
                                startEdit(idx, [k]);
                              }}
                              onContextMenu={e => { setActiveCell({ idx, col: c }); openFieldMenu(e, idx, [k], v); }}
                            >
                              {editing
                                ? <InlineValueEditor value={v} onCommit={val => commitEdit(idx, [k], val)} onCancel={() => setEditingCell(null)} />
                                : d.text}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                  <VirtualSpacer height={tableWin.padBottom} colSpan={keys.length + 1} />
                </tbody>
              </table>
            </div>
          )}

          {viewMode === 'tree' && (
            <div className="tree-view-container" ref={treeScrollRef}>
              {documents.length > 0 && (
                <div className="tree-grid-head tree-grid-row" aria-hidden="true">
                  <span className="tg-key">Key</span><span className="tg-val">Value</span><span className="tg-type">Type</span>
                </div>
              )}
              <div ref={treeListRef}>
                <VirtualSpacer height={treeWin.padTop} />
                {documents.slice(treeWin.start, treeWin.end).map((doc, i) => {
                  const idx = treeWin.start + i;
                  return (
                    // The wrapper is what gets measured, and `flow-root` (in
                    // index.css) keeps the item's bottom margin inside it —
                    // otherwise every row would measure 5px short and the
                    // scroll height would drift by that much per document.
                    <div key={idx} className="doc-tree-row" ref={treeWin.rowRef(idx)}>
                      <DocumentTree
                        doc={doc}
                        index={page * limit + idx + 1}
                        editingPath={editingCell?.idx === idx ? editingCell.path : null}
                        onStartEdit={readOnly ? undefined : p => startEdit(idx, p)}
                        onCommitEdit={(p, v) => commitEdit(idx, p, v)}
                        onCancelEdit={() => setEditingCell(null)}
                        onFieldContextMenu={(e, p, v) => openFieldMenu(e, idx, p, v)}
                        selected={selectedIndices.has(idx)}
                        onSelect={e => handleDocClick(idx, e)}
                        onContextMenu={e => { e.preventDefault(); e.stopPropagation(); handleDocClick(idx, e); setCtxMenu({ x: e.clientX, y: e.clientY, idx }); }}
                        expandTick={expandTick}
                        expandTarget={expandTarget}
                        docExpTick={docExpands[idx]?.tick ?? 0}
                        docExpTarget={docExpands[idx]?.target ?? true}
                        onAddFilter={addFilterFromTree}
                        onFieldDrag={onTreeFieldDrag}
                      />
                    </div>
                  );
                })}
                <VirtualSpacer height={treeWin.padBottom} />
              </div>
            </div>
          )}

          {viewMode === 'json' && documents.length > 0 && (
            <div className="json-view-container" onContextMenu={e => e.stopPropagation()}>
              <MonacoJsonEditor
                className="fill"
                value={jsonText}
                readOnly
                lineNumbers={lineNumbers}
                theme={monacoTheme}
              />
            </div>
          )}
        </div>
          {/* Bulk action bar — only while something is selected; with an empty
              selection every button in it was disabled anyway. Floats centred over
              the document list (not the query panel) and never moves the rows. */}
          {hasSelection && (
            <div className="bulk-action-bar bulk-action-bar--active bulk-action-bar--floating">
              <span>{selectedIndices.size} selected</span>
              <button className="secondary" onClick={handleBulkCopy} title="Copy selected (Ctrl+C)"><Icon name="copy" size={13} /> Copy</button>
              <button
                className="secondary" onClick={() => setShowBulkEdit(true)} disabled={readOnly}
                title={readOnly ? 'This connection is read-only' : 'Set, rename or unset a field on every selected document'}
              ><Icon name="edit" size={13} /> Edit field</button>
              <button
                className="danger" onClick={handleBulkDelete} disabled={readOnly}
                title={readOnly ? 'This connection is read-only' : 'Delete selected (Del)'}
              ><Icon name="trash" size={13} /> Delete</button>
              <button className="secondary" onClick={() => setSelectedIndices(new Set())}><Icon name="close" size={13} /> Deselect all</button>
            </div>
          )}
        </div>

        {/* Query Builder — right panel */}
        {showQB && (() => {
          const fieldList = allFields();
          const activeFilter = currentFilter();
          const activeSort = buildSort(sortKeys);
          const hasFilter = conditions.length > 0 || sortKeys.length > 0 || !!rawFilter;
          return (
            <>
            <div
              className="sidebar-resize-handle"
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize query panel"
              title="Drag to resize · double-click to reset"
              onMouseDown={startQbResize}
              onDoubleClick={() => { setQbWidth(QB_DEFAULT_WIDTH); saveQbWidth(QB_DEFAULT_WIDTH); }}
            />
            <div className="qb-panel" style={{ width: qbWidth }}>
              <div className="qb-panel-header">
                <span className="qb-panel-title">Query</span>
                <select
                  className="qb-match-select"
                  value={matchAll ? 'and' : 'or'}
                  onChange={e => setMatchAll(e.target.value === 'and')}
                >
                  <option value="and">Match all ($and)</option>
                  <option value="or">Match any ($or)</option>
                </select>
              </div>

              <div className="qb-conditions-list">
                {rawFilter && (
                  <div className="qb-cond-card qb-raw-card">
                    <div className="qb-cond-row1">
                      <span className="qb-raw-title">Custom JSON filter</span>
                      <button className="qb-del-btn" title="Edit as JSON" aria-label="Edit custom filter" onClick={openFilterJson}><Icon name="edit" size={13} /></button>
                      <button className="qb-del-btn" title="Remove the custom filter" aria-label="Remove custom filter"
                        onClick={() => { setRawFilter(null); setPage(0); loadDocuments(currentFilter(conditions, matchAll, null), limit, 0); }}><Icon name="trash" size={13} /></button>
                    </div>
                    <code className="qb-raw-preview">{previewJson(rawFilter)}</code>
                  </div>
                )}
                {conditions.map(c => {
                  const ops = OPERATORS_BY_TYPE[c.type] || OPERATORS_BY_TYPE.string;
                  const opDef = ops.find(o => o.value === c.op);
                  const noValue = opDef?.noValue ?? false;
                  return (
                    <div key={c.id} className="qb-cond-card">
                      <div className="qb-cond-row1">
                        <select
                          className="qb-field-select"
                          value={c.field}
                          onChange={e => {
                            const f = fieldList.find(x => x.field === e.target.value);
                            updateCondition(c.id, { field: e.target.value, type: f?.type ?? 'string' });
                          }}
                        >
                          <option value={c.field}>{c.field}</option>
                          {fieldList.filter(x => x.field !== c.field).map(x => (
                            <option key={x.field} value={x.field}>{x.field}</option>
                          ))}
                        </select>
                        <select
                          className="qb-op-select"
                          value={c.op}
                          onChange={e => updateCondition(c.id, { op: e.target.value as Operator })}
                        >
                          {ops.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                        <button className="qb-del-btn" onClick={() => removeCondition(c.id)}><Icon name="trash" size={13} /></button>
                      </div>
                      {!noValue && (
                        <div className="qb-cond-row2">
                          <span className="qb-type-badge" style={{ background: TYPE_COLORS[c.type] }}>
                            {TYPE_LABELS[c.type]}
                          </span>
                          <input
                            className="qb-val-input"
                            value={c.value}
                            placeholder={c.type === 'number' ? '0' : c.type === 'date' ? 'YYYY-MM-DD' : 'value'}
                            onChange={e => updateCondition(c.id, { value: e.target.value })}
                            onKeyDown={e => e.key === 'Enter' && applyFilter()}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}

                <div
                  className={`qb-drop-zone${dragOver ? ' drag-over' : ''}${fieldDragging ? ' drag-active' : ''}`}
                  onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={handleDropField}
                  onDoubleClick={() => {
                    if (fieldList.length > 0) addCondition(fieldList[0].field, fieldList[0].type);
                  }}
                >
                  + Drag a field here — from a document or the list below — or double-click
                </div>
              </div>

              <div className="qb-sort-section">
                <div className="qb-fields-title">Sort</div>
                {sortKeys.map((k, i) => (
                  <div key={k.field} className="qb-sort-row">
                    <span className="qb-sort-rank" title="Precedence: 1 sorts first, the next ones break ties">{i + 1}</span>
                    <select
                      className="qb-field-select"
                      aria-label={`Sort field ${i + 1}`}
                      value={k.field}
                      onChange={e => applySort(setSortKeyField(sortKeys, i, e.target.value))}
                    >
                      {(fieldOptions.includes(k.field) ? fieldOptions : [k.field, ...fieldOptions]).map(f => (
                        <option key={f} value={f}>{f}</option>
                      ))}
                    </select>
                    <button
                      className="fields-sort-btn active"
                      title={`${SORT_DIR_LABEL[k.dir]} (${SORT_DIR_HINT[k.dir]}) — click for ${SORT_DIR_LABEL[k.dir === 1 ? -1 : 1]}`}
                      onClick={() => applySort(setSortKeyDir(sortKeys, i, k.dir === 1 ? -1 : 1))}
                    ><Icon name={k.dir === 1 ? 'arrowUp' : 'arrowDown'} size={11} /> {k.dir === 1 ? 'ASC' : 'DESC'}</button>
                    <button className="qb-del-btn" title="Move up (sort by this first)" aria-label={`Move ${k.field} up`}
                      disabled={i === 0} onClick={() => applySort(moveSortKey(sortKeys, i, -1))}><Icon name="arrowUp" size={12} /></button>
                    <button className="qb-del-btn" title="Move down" aria-label={`Move ${k.field} down`}
                      disabled={i === sortKeys.length - 1} onClick={() => applySort(moveSortKey(sortKeys, i, 1))}><Icon name="arrowDown" size={12} /></button>
                    <button className="qb-del-btn" title="Remove this sort key" aria-label={`Remove sort on ${k.field}`}
                      onClick={() => applySort(removeSortKey(sortKeys, i))}><Icon name="trash" size={13} /></button>
                  </div>
                ))}
                <button
                  className="secondary btn-xs qb-sort-add"
                  disabled={fieldOptions.every(f => sortKeys.some(k => k.field === f))}
                  onClick={() => applySort(addSortKey(sortKeys, fieldOptions))}
                ><Icon name="plus" size={11} /> Add sort field</button>
              </div>

              {fieldList.length > 0 && (
                <div className="qb-fields-section">
                  <div className="qb-fields-title">Fields</div>
                  <div className="qb-fields-list">
                    {fieldList.map(({ field, type }) => (
                      <div
                        key={field}
                        className="qb-field-chip"
                        draggable
                        onDragStart={e => {
                          const val = documents[0]?.[field];
                          const strVal = val == null ? '' : (typeof val === 'object' && '$oid' in val) ? val.$oid
                            : (typeof val === 'object' && '$date' in val) ? String(val.$date) : String(val);
                          e.dataTransfer.setData('qb-field', JSON.stringify({ field, type, value: strVal }));
                        }}
                        onClick={() => addCondition(field, type)}
                        title={`${TYPE_LABELS[type]} — click or drag to add`}
                      >
                        <span className="qb-chip-dot" style={{ background: TYPE_COLORS[type] }} />
                        {field}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="qb-panel-footer">
                {hasFilter && (
                  <details className="qb-preview-details">
                    <summary className="qb-preview-summary">
                      <span>Query preview</span>
                      <span
                        className="qb-expand-btn"
                        onClick={e => { e.preventDefault(); openFilterJson(); }}
                      ><Icon name="expand" size={11} /> expand</span>
                    </summary>
                    <pre className="qb-preview" onClick={openFilterJson} title="Click to see the whole filter and sort">{previewJson(activeFilter, 2)}</pre>
                    {activeSort && <pre className="qb-preview" onClick={openFilterJson} title="Click to see the whole filter and sort">{`sort ${previewJson(activeSort)}`}</pre>}
                  </details>
                )}
                <div className="qb-footer-btns">
                  <button className="secondary btn-xs" onClick={resetFilter}>↺ Reset</button>
                  <button className="secondary btn-xs" onClick={openFilterJson} title="See, copy or edit the filter as JSON" aria-label="Filter as JSON"><Icon name="edit" size={11} /> JSON</button>
                  <button className="btn-xs grow" onClick={applyFilter} disabled={loading}>
                    {loading ? '…' : '▶ Run'}
                  </button>
                </div>
              </div>
            </div>
            </>
          );
        })()}
      </div>

      <div className="status-bar">
        <span title={totalEstimated ? 'Approximate count from collection metadata — exact counts require a full scan' : undefined}>
          {totalEstimated ? '≈' : ''}{total} total{hasSelection ? ` · ${selectedIndices.size} selected` : ''}
        </span>
        {(() => {
          const text = queryLine(conditions.length > 0 || rawFilter ? currentFilter() : null, buildSort(sortKeys));
          return text
            ? <button className="status-filter" onClick={openFilterJson} title="Click to see the whole filter and sort">{text}</button>
            : <span className="status-filter" />;
        })()}
        <div className="status-pager">
          <button className="page-btn" onClick={() => goToPage(0)} disabled={page === 0 || loading}>«</button>
          <button className="page-btn" onClick={() => goToPage(page - 1)} disabled={page === 0 || loading}>‹</button>
          <span className="status-range">
            {total === 0 ? '0 / 0' : `${page * limit + 1}–${Math.min((page + 1) * limit, total)} / ${total}`}
          </span>
          <button className="page-btn" onClick={() => goToPage(page + 1)} disabled={(page + 1) * limit >= total || loading}>›</button>
          <button className="page-btn" onClick={() => goToPage(Math.ceil(total / limit) - 1)} disabled={(page + 1) * limit >= total || loading}>»</button>
        </div>
        <span>{database}.{collection}</span>
      </div>

      {/* Doc context menu */}
      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x} y={ctxMenu.y}
          items={buildCtxItems(ctxMenu.idx)}
          onClose={() => setCtxMenu(null)}
        />
      )}

      {fieldMenu && (
        <ContextMenu
          x={fieldMenu.x} y={fieldMenu.y}
          items={buildFieldItems(fieldMenu.idx, fieldMenu.path, fieldMenu.value)}
          onClose={() => setFieldMenu(null)}
        />
      )}

      {valueModal && documents[valueModal.idx] && (() => {
        const { idx, path, add } = valueModal;
        const doc = documents[idx];
        const where = `${add ? 'In' : 'Field'} ${path.length ? dotted(path) : 'the document'} · document ${idToString(doc._id)}`;
        const target = (name: string) => (add ? addFieldPath(doc, path, name) : path);
        return (
          <ValueModal
            title={add ? 'Add field' : 'Edit value'}
            askName={add && !Array.isArray(path.length ? getAt(doc, path) : doc)}
            where={where}
            value={add ? '' : getAt(doc, path)}
            preview={(name, v) => setUpdate(target(name), v)}
            onSave={async (name, v) => {
              const p = target(name);
              await runFieldUpdate(idx, setUpdate(p, v), d => patchSet(d, p, v));
              setValueModal(null);
            }}
            onClose={() => setValueModal(null)}
          />
        );
      })()}

      {showBulkEdit && (
        <BulkEditModal
          count={selectedIndices.size}
          fields={fieldOptions}
          onApply={applyBulkEdit}
          onClose={() => setShowBulkEdit(false)}
        />
      )}

      {/* Same filter, sort and projection `get-documents` runs — explaining a
          different query than the list shows would answer the wrong question. */}
      {showExplain && (
        <ExplainModal
          what="filter"
          namespace={`${database}.${collection}`}
          load={() => inv(
            'explain-find', connectionId, database, collection,
            currentFilter(), buildSort(sortKeys), buildProjection(hiddenFields),
          )}
          onClose={() => setShowExplain(false)}
        />
      )}

      {/* Export menu, anchored under the toolbar button */}
      {exportMenu && (
        <ContextMenu
          x={exportMenu.x} y={exportMenu.y}
          items={exportItems()}
          onClose={() => setExportMenu(null)}
        />
      )}

      {/* Empty area context menu */}
      {emptyCtxMenu && (
        <ContextMenu
          x={emptyCtxMenu.x} y={emptyCtxMenu.y}
          items={[{ label: 'Add document', icon: 'plus', shortcut: 'Ctrl+D', disabled: readOnly, onClick: openAddDoc }]}
          onClose={() => setEmptyCtxMenu(null)}
        />
      )}

      {/* Filter as JSON: see, copy, edit — Apply feeds it back into the builder */}
      {showQueryModal && (() => {
        const filterErr = filterJson.trim() ? validateJson(filterJson) : null;
        const sortErr = sortJson.trim() ? validateJson(sortJson) : null;
        const jsonErr = filterErr ?? (sortErr ? 'Sort: ' + sortErr : null);
        return (
          <div className="modal-overlay" onClick={() => setShowQueryModal(false)}>
            <div className="modal modal-wide" onClick={e => e.stopPropagation()}>
              <div className="modal-header">
                <h3>Filter &amp; sort (JSON)</h3>
                <button className="icon-btn" onClick={() => setShowQueryModal(false)}><Icon name="close" size={14} /></button>
              </div>
              <div className="modal-body">
                <div className="modal-section-label">Filter</div>
                <MonacoJsonEditor
                  className={`short${filterErr ? ' invalid' : ''}`}
                  value={filterJson}
                  lineNumbers={lineNumbers}
                  wrap
                  theme={monacoTheme}
                  onChange={v => { setFilterJson(v); setFilterJsonError(null); }}
                  onSave={applyFilterJson}
                />
                <div className="modal-section-label">Sort</div>
                <MonacoJsonEditor
                  className={`mini${sortErr ? ' invalid' : ''}`}
                  value={sortJson}
                  lineNumbers={false}
                  wrap
                  theme={monacoTheme}
                  onChange={v => { setSortJson(v); setFilterJsonError(null); }}
                  onSave={applyFilterJson}
                />
                <div className="modal-hint">
                  Sort: {'{ field: 1 | -1 }'}, in priority order · ObjectId("…") and ISODate("…") work · Ctrl+Enter apply · Esc close. What the builder cannot show as conditions is kept as a custom JSON filter.
                </div>
                {(filterJsonError || jsonErr) && <div className="modal-error">{filterJsonError ?? jsonErr}</div>}
              </div>
              <div className="modal-footer">
                <button className="secondary" onClick={() => { navigator.clipboard.writeText(filterJson); showToast('Filter copied'); }}><Icon name="copy" size={13} /> Copy</button>
                <button className="secondary" onClick={() => setFilterJson(formatJson(filterJson))}>Format</button>
                <button className="secondary" onClick={() => setShowQueryModal(false)}>Cancel</button>
                <button onClick={applyFilterJson} disabled={!!jsonErr}>Apply</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Add document modal */}
      {showAddDoc && (() => {
        let addValid: string | null = null;
        try { parseNewDocs(addJson, docFormat); } catch (e: any) { addValid = e.message; }
        return (
          <div className="modal-overlay" onClick={() => setShowAddDoc(false)}>
            <div className="modal modal-wide" onClick={e => e.stopPropagation()}>
              <div className="modal-header">
                <h3>Add document</h3>
                <div className="modal-header-actions">
                  {formatTabs}
                  <button className="secondary btn-xs"
                    onClick={() => setAddJson(formatText(addJson, docFormat))}>Format</button>
                  <label className="editor-toggle" title="Show line numbers">
                    <input type="checkbox" checked={lineNumbers}
                      onChange={e => setLineNumbers(e.target.checked)} />
                    Line numbers
                  </label>
                  {addValid
                    ? <span className="json-status invalid" title={addValid}><Icon name="close" size={11} /> Invalid</span>
                    : <span className="json-status valid"><Icon name="check" size={11} /> Valid</span>}
                  <button className="icon-btn" onClick={() => setShowAddDoc(false)}><Icon name="close" size={14} /></button>
                </div>
              </div>
              <div className="modal-body">
                {(addError || addValid) && <div className="modal-error">{addError ?? `Invalid ${docFormat.toUpperCase()}: ${addValid}`}</div>}
                <MonacoJsonEditor
                  className={`tall${addValid ? ' invalid' : ''}`}
                  value={addJson}
                  language={docFormat}
                  ref={addEditorRef}
                  lineNumbers={lineNumbers}
                  theme={monacoTheme}
                  onChange={v => { setAddJson(v); setAddError(null); }}
                  onSave={handleAddSave}
                />
                <div className="modal-hint">
                  Ctrl+Enter save · Esc close · Paste an array or list to insert multiple
                </div>
              </div>
              <div className="modal-footer">
                <button className="secondary" onClick={() => setShowAddDoc(false)}>Cancel</button>
                <button onClick={handleAddSave} disabled={!!addValid}>Add</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Edit modal */}
      {editingDoc && (() => {
        const isDirty = editJson !== originalEditJson;
        const diff = isDirty ? computeDiff(originalEditJson, editJson, docFormat) : null;
        return (
          <div className="modal-overlay">
            <div className={`modal modal-wide${editMaximized ? ' modal-maximized' : ''}`}>
              {/* Double-click on the title bar toggles maximize, like a native window — not on its controls. */}
              <div className="modal-header"
                onDoubleClick={e => {
                  if ((e.target as HTMLElement).closest('button, input, label')) return;
                  window.getSelection()?.removeAllRanges();
                  setEditMaximized(m => !m);
                }}>
                <h3>
                  Edit — {idToString(editingDoc._id)}
                  {isDirty && <span className="edit-dirty-badge">● modified</span>}
                </h3>
                <div className="modal-header-actions">
                  {formatTabs}
                  <button className="icon-btn" title="Expand all" aria-label="Expand all"
                    onClick={() => editEditorRef.current?.unfoldAll()}><Icon name="expandAll" size={14} /></button>
                  <button className="icon-btn" title="Collapse all" aria-label="Collapse all"
                    onClick={() => editEditorRef.current?.foldAll()}><Icon name="collapseAll" size={14} /></button>
                  <button className="secondary btn-xs"
                    onClick={() => setEditJson(formatText(editJson, docFormat))}>Format</button>
                  <label className="editor-toggle" title="Show line numbers">
                    <input type="checkbox" checked={lineNumbers}
                      onChange={e => setLineNumbers(e.target.checked)} />
                    Line numbers
                  </label>
                  <label className="editor-toggle" title="Wrap long lines">
                    <input type="checkbox" checked={editWrap}
                      onChange={e => setEditWrap(e.target.checked)} />
                    Wrap
                  </label>
                  {jsonValid
                    ? <span className="json-status invalid" title={jsonValid}><Icon name="close" size={11} /> Invalid</span>
                    : <span className="json-status valid"><Icon name="check" size={11} /> Valid</span>}
                  <button className="icon-btn" title={editMaximized ? 'Restore size' : 'Maximize'}
                    onClick={() => setEditMaximized(m => !m)}><Icon name="expand" size={13} /></button>
                  <button className="icon-btn" title="Close" onClick={() => closeEdit()}><Icon name="close" size={14} /></button>
                </div>
              </div>
              {showEditFind && (
                <div className="find-bar">
                  <input ref={editFindRef} className="find-input" placeholder="Find…"
                    value={editFind}
                    onChange={e => { setEditFind(e.target.value); setEditFindIdx(0); revealFirstMatch(editEditorRef, editJson, e.target.value); }}
                    onKeyDown={e => {
                      if (e.key === 'Enter') findInEdit(e.shiftKey ? -1 : 1);
                      if (e.key === 'Escape') { setShowEditFind(false); setEditFind(''); }
                    }}
                  />
                  <span className="find-count">{findCountLabel(editFind, editFindIdx, editMatchCount)}</span>
                  <button className="find-nav" onClick={() => findInEdit(-1)}>↑</button>
                  <button className="find-nav" onClick={() => findInEdit(1)}>↓</button>
                  <button className="find-close" onClick={() => { setShowEditFind(false); setEditFind(''); }}><Icon name="close" size={14} /></button>
                </div>
              )}
              <div className="modal-body">
                {(editError || jsonValid) && <div className="modal-error">{editError ?? `Invalid ${docFormat.toUpperCase()}: ${jsonValid}`}</div>}
                <MonacoJsonEditor
                  className={`${diff && diff.length > 0 ? 'short' : 'tall'}${jsonValid ? ' invalid' : ''}`}
                  value={editJson}
                  language={docFormat}
                  ref={editEditorRef}
                  lineNumbers={lineNumbers}
                  wrap={editWrap}
                  theme={monacoTheme}
                  onChange={v => { setEditJson(v); setEditError(null); }}
                  onSave={handleSave}
                  onFindShortcut={() => { setShowEditFind(v => !v); setTimeout(() => editFindRef.current?.focus(), 50); }}
                />
                {diff && diff.length > 0 && (
                  <div className="edit-diff-panel">
                    <div className="edit-diff-title">Changes ({diff.length})</div>
                    {diff.map((d, i) => {
                      // The changed line itself: in the editor for added/changed, in the
                      // original for removed (it is no longer in the editor, so no jump).
                      const src = d.type === 'removed' ? originalEditJson : editJson;
                      // lineOfPath only reads the JSON dialect.
                      const lineNo = docFormat === 'json' ? lineOfPath(src, d.path) : null;
                      const line = lineNo ? lineAt(src, lineNo) : null;
                      return (
                      <div key={i} className={`diff-entry diff-${d.type}`}>
                        {lineNo && (d.type === 'removed'
                          ? <span className="diff-lineno" title="Line in the original document">L{lineNo}</span>
                          : <button className="diff-lineno" title="Go to this line"
                              onClick={() => line && editEditorRef.current?.selectOffsetRange(line.start, line.end)}>L{lineNo}</button>)}
                        <span className="diff-path">{d.path}</span>
                        <span className="diff-vals">
                          {d.type === 'removed' && <span className="diff-old">{truncate(d.oldVal)}</span>}
                          {d.type === 'added' && <span className="diff-new">+ {truncate(d.newVal)}</span>}
                          {d.type === 'changed' && (
                            <>
                              <span className="diff-old">{truncate(d.oldVal)}</span>
                              <span className="diff-arrow">→</span>
                              <span className="diff-new">{truncate(d.newVal)}</span>
                            </>
                          )}
                        </span>
                        {line && <span className="diff-line-text">{line.text}</span>}
                      </div>
                      );
                    })}
                  </div>
                )}
                <div className="modal-hint">
                  Ctrl+Enter save · Ctrl+F find · Esc clears search
                </div>
              </div>
              <div className="modal-footer">
                <button className="secondary" onClick={() => closeEdit()}>Cancel</button>
                <button onClick={handleSave} disabled={!!jsonValid}>Save</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* View modal */}
      {viewingDoc && (
        <div className="modal-overlay" onClick={() => setViewingDoc(null)}>
          <div className="modal modal-wide" onClick={e => e.stopPropagation()} onKeyDown={e => { if (e.key === 'Escape') setViewingDoc(null); }}>
            <div className="modal-header">
              <h3>View — {idToString(viewingDoc._id)}</h3>
              <div className="modal-header-actions">
                {formatTabs}
                <button className="icon-btn" title="Expand all" aria-label="Expand all"
                  onClick={() => viewEditorRef.current?.unfoldAll()}><Icon name="expandAll" size={14} /></button>
                <button className="icon-btn" title="Collapse all" aria-label="Collapse all"
                  onClick={() => viewEditorRef.current?.foldAll()}><Icon name="collapseAll" size={14} /></button>
                <button className="secondary btn-sm"
                  onClick={() => { openEdit(viewingDoc); setViewingDoc(null); }}>Edit (Ctrl+J)</button>
                <button className="icon-btn" onClick={() => setViewingDoc(null)}><Icon name="close" size={14} /></button>
              </div>
            </div>
            {showViewFind && (
              <div className="find-bar">
                <input
                  ref={viewFindRef}
                  className="find-input"
                  placeholder="Find…"
                  value={viewFind}
                  onChange={e => { setViewFind(e.target.value); setViewFindIdx(0); revealFirstMatch(viewEditorRef, viewText, e.target.value); }}
                  onKeyDown={e => {
                    if (e.key === 'Enter') findInView(e.shiftKey ? -1 : 1);
                    if (e.key === 'Escape') { setShowViewFind(false); setViewFind(''); }
                  }}
                />
                <span className="find-count">{findCountLabel(viewFind, viewFindIdx, viewMatchCount)}</span>
                <button className="find-nav" onClick={() => findInView(-1)}>↑</button>
                <button className="find-nav" onClick={() => findInView(1)}>↓</button>
                <button className="find-close" onClick={() => { setShowViewFind(false); setViewFind(''); }}><Icon name="close" size={14} /></button>
              </div>
            )}
            <div className="modal-body" onKeyDown={e => {
              if (e.ctrlKey && e.key === 'f') { e.preventDefault(); toggleViewFind(); }
            }} tabIndex={-1}>
              <MonacoJsonEditor
                className="tall"
                value={viewText}
                language={docFormat}
                ref={viewEditorRef}
                readOnly
                highlight={viewFind}
                lineNumbers={lineNumbers}
                wrap
                theme={monacoTheme}
                onFindShortcut={toggleViewFind}
              />
              <div className="modal-hint">
                Ctrl+F find · Enter / Shift+Enter next / previous match
              </div>
            </div>
            <div className="modal-footer">
              <button onClick={() => setViewingDoc(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
