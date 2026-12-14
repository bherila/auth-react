/**
 * Pure selection model for a multi-select list, following the platform file-manager convention:
 * a plain click or arrow key replaces the selection, Cmd/Ctrl toggles one item, and Shift selects
 * the range from the anchor. The hook in `use-list-selection` adds the DOM wiring.
 */

export interface ListSelectionState {
  /** Selected keys. Order carries no meaning: read them in list order through `orderedSelection`. */
  selected: ReadonlySet<string>;
  /** Where a Shift range starts: the last item clicked or toggled without Shift. */
  anchor: string | null;
  /** The item that holds the roving tab stop. */
  focused: string | null;
}

export interface ListSelectionModifiers {
  /** Shift: select the range from the anchor. */
  shift?: boolean;
  /** Cmd on macOS, Ctrl elsewhere: toggle one item, or add a range to the selection. */
  toggle?: boolean;
}

export type ListSelectionAction =
  | ({ type: 'click'; key: string } & ListSelectionModifiers)
  | ({ type: 'move'; key: string } & ListSelectionModifiers)
  | ({ type: 'space'; key: string } & ListSelectionModifiers)
  | { type: 'selectAll' }
  | { type: 'clear' }
  | { type: 'set'; keys: Iterable<string>; focus?: string | null }
  /**
   * Drop keys that left the list. With `previous`, the list before the change, a focused item that
   * left passes the focus to its nearest surviving neighbour, the next one first.
   */
  | { type: 'prune'; previous?: readonly string[] };

export const emptyListSelection: ListSelectionState = { selected: new Set(), anchor: null, focused: null };

/** The key nearest `gone` in `previous` that is still in `keys`, looking after it first. */
function survivor(previous: readonly string[], gone: string, keys: readonly string[]): string | null {
  const index = previous.indexOf(gone);
  if (index < 0) return null;
  const remaining = new Set(keys);
  for (let next = index + 1; next < previous.length; next++) {
    if (remaining.has(previous[next])) return previous[next];
  }
  for (let next = index - 1; next >= 0; next--) {
    if (remaining.has(previous[next])) return previous[next];
  }
  return null;
}

/** The keys between `from` and `to` inclusive, in list order. */
export function selectionRange(keys: readonly string[], from: string | null, to: string): string[] {
  const end = keys.indexOf(to);
  if (end < 0) return [];
  const start = from === null ? -1 : keys.indexOf(from);
  if (start < 0) return [to];
  return keys.slice(Math.min(start, end), Math.max(start, end) + 1);
}

/** The selected keys in list order, dropping any that are no longer listed. */
export function orderedSelection(keys: readonly string[], selected: ReadonlySet<string>): string[] {
  return keys.filter((key) => selected.has(key));
}

/**
 * Select from the anchor to `key`. With no anchor, a click starts at `key` itself; a keyboard
 * move (`fromFocus`) starts at the row the focus is leaving, so that row is part of the range.
 */
function withRange(state: ListSelectionState, keys: readonly string[], key: string, additive: boolean, fromFocus = false): ListSelectionState {
  const origin = fromFocus && state.focused !== null && keys.includes(state.focused) ? state.focused : key;
  const anchor = state.anchor !== null && keys.includes(state.anchor) ? state.anchor : origin;
  const range = selectionRange(keys, anchor, key);
  const selected = new Set(additive ? [...state.selected, ...range] : range);
  return { selected, anchor, focused: key };
}

function toggled(state: ListSelectionState, key: string): ListSelectionState {
  const selected = new Set(state.selected);
  if (selected.has(key)) selected.delete(key);
  else selected.add(key);
  return { selected, anchor: key, focused: key };
}

/**
 * Applies one action. `keys` is the list as currently rendered, in display order; an action on a
 * key that is not listed changes nothing.
 */
export function listSelectionReducer(
  state: ListSelectionState,
  action: ListSelectionAction,
  keys: readonly string[],
): ListSelectionState {
  switch (action.type) {
    case 'click':
      if (!keys.includes(action.key)) return state;
      if (action.shift) return withRange(state, keys, action.key, Boolean(action.toggle));
      if (action.toggle) return toggled(state, action.key);
      return { selected: new Set([action.key]), anchor: action.key, focused: action.key };

    case 'move':
      if (!keys.includes(action.key)) return state;
      if (action.shift) return withRange(state, keys, action.key, Boolean(action.toggle), true);
      // Cmd/Ctrl+arrow moves the focus only, so Space can then toggle a distant item.
      if (action.toggle) return { ...state, focused: action.key };
      return { selected: new Set([action.key]), anchor: action.key, focused: action.key };

    case 'space':
      if (!keys.includes(action.key)) return state;
      if (action.shift) return withRange(state, keys, action.key, Boolean(action.toggle));
      return toggled(state, action.key);

    case 'selectAll':
      return { ...state, selected: new Set(keys) };

    case 'clear':
      return state.selected.size === 0 ? state : { ...state, selected: new Set() };

    case 'set': {
      const selected = new Set([...action.keys].filter((key) => keys.includes(key)));
      const first = orderedSelection(keys, selected)[0] ?? null;
      const focused = action.focus !== undefined ? action.focus : (first ?? state.focused);
      return { selected, anchor: first, focused: focused !== null && keys.includes(focused) ? focused : null };
    }

    case 'prune': {
      const stale = [...state.selected].some((key) => !keys.includes(key));
      const anchor = state.anchor !== null && keys.includes(state.anchor) ? state.anchor : null;
      const focused = state.focused === null || keys.includes(state.focused) ? state.focused : survivor(action.previous ?? [], state.focused, keys);
      if (!stale && anchor === state.anchor && focused === state.focused) return state;
      return { selected: stale ? new Set(orderedSelection(keys, state.selected)) : state.selected, anchor, focused };
    }
  }
}
