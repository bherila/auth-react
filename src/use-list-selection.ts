import * as React from 'react';

import {
  emptyListSelection,
  listSelectionReducer,
  orderedSelection,
  type ListSelectionAction,
  type ListSelectionState,
} from './list-selection';

export interface UseListSelectionOptions {
  /** Item keys in display order. Selected keys that leave the list are dropped. */
  keys: readonly string[];
  /** Selection for the first render. */
  defaultSelectedKeys?: Iterable<string>;
  /** Called with the selected keys, in list order, whenever the selection changes. */
  onSelectionChange?: (keys: string[]) => void;
  /** Enter on the focused item. */
  onAction?: (key: string) => void;
  /** Delete or Backspace while items are selected, with those keys in list order. */
  onDelete?: (keys: string[]) => void;
}

type ListProps = React.HTMLAttributes<HTMLElement>;
type OptionProps = React.HTMLAttributes<HTMLElement> & { ref: (element: HTMLElement | null) => void };

export interface UseListSelectionResult {
  /** Selected keys in list order. */
  selectedKeys: string[];
  /** The item holding the tab stop, if any. */
  focusedKey: string | null;
  isSelected: (key: string) => boolean;
  /** Replace the selection. The focus moves to `focus`, or else to the first selected key. */
  setSelection: (keys: Iterable<string>, focus?: string | null) => void;
  selectAll: () => void;
  clearSelection: () => void;
  dispatch: (action: ListSelectionAction) => void;
  /** Spread on the list element (for example a `ul`). Pass your own handlers to have them merged. */
  getListProps: (props?: ListProps) => ListProps;
  /** Spread on each item. Pass your own handlers to have them merged. */
  getOptionProps: (key: string, props?: React.HTMLAttributes<HTMLElement>) => OptionProps;
}

/** Cmd on macOS, Ctrl elsewhere. Either is accepted so the list behaves the same in every browser. */
function toggleModifier(event: { metaKey: boolean; ctrlKey: boolean }): boolean {
  return event.metaKey || event.ctrlKey;
}

/** A click on a button, link or field inside the row belongs to that control, not to the row. */
function fromControl(event: React.SyntheticEvent<HTMLElement>): boolean {
  const target = event.target as Element | null;
  const control = target?.closest?.('button, a[href], input, select, textarea');
  return Boolean(control && control !== event.currentTarget && event.currentTarget.contains(control));
}

/**
 * Headless multi-select for a list, with no UI of its own.
 *
 * Mouse: click selects one item, Cmd/Ctrl-click toggles one, Shift-click selects a range from the
 * last item clicked, and Cmd/Ctrl+Shift-click adds that range.
 * Keyboard: arrows move and select, Shift+arrow extends, Cmd/Ctrl+arrow moves the focus only,
 * Space toggles the focused item (Shift+Space selects the range to it), Home/End jump to the ends,
 * Cmd/Ctrl+A selects all, Escape clears, Enter calls `onAction`, Delete/Backspace call `onDelete`.
 * The list is one tab stop (roving tabindex), marked up as an ARIA multi-select listbox.
 */
export function useListSelection({
  keys,
  defaultSelectedKeys,
  onSelectionChange,
  onAction,
  onDelete,
}: UseListSelectionOptions): UseListSelectionResult {
  const keysRef = React.useRef(keys);
  keysRef.current = keys;

  const [state, setState] = React.useState<ListSelectionState>(() =>
    defaultSelectedKeys ? listSelectionReducer(emptyListSelection, { type: 'set', keys: defaultSelectedKeys }, keys) : emptyListSelection,
  );
  const stateRef = React.useRef(state);
  stateRef.current = state;
  const dispatch = React.useCallback((action: ListSelectionAction) => {
    // A generator or iterator is read once: copy it so React may replay the update.
    const settled = action.type === 'set' ? { ...action, keys: [...action.keys] } : action;
    setState((previous) => listSelectionReducer(previous, settled, keysRef.current));
  }, []);

  const callbacks = React.useRef({ onSelectionChange, onAction, onDelete });
  callbacks.current = { onSelectionChange, onAction, onDelete };

  const reported = React.useRef(state.selected);
  React.useEffect(() => {
    if (reported.current === state.selected) return;
    reported.current = state.selected;
    callbacks.current.onSelectionChange?.(orderedSelection(keysRef.current, state.selected));
  }, [state.selected]);

  // Keyboard moves the DOM focus with the roving tab stop; clicks already focus their target.
  const elements = React.useRef(new Map<string, HTMLElement>());
  const refs = React.useRef(new Map<string, (element: HTMLElement | null) => void>());
  // The row a keyboard move asked to focus, or true for whichever row survives a removal. A
  // request the state never acts on (Home on the first row) can then never fire later.
  const focusPending = React.useRef<string | true | null>(null);
  // When the focused row leaves the list and takes the DOM focus with it, the focus passes to a
  // surviving neighbour so the keyboard keeps working. Focus held elsewhere is left alone.
  const previousKeys = React.useRef(keys);
  const signature = keys.join('\u0000');
  React.useEffect(() => {
    const previous = previousKeys.current;
    previousKeys.current = keysRef.current;
    const focused = stateRef.current.focused;
    if (focused !== null && !keysRef.current.includes(focused)) {
      const active = typeof document === 'undefined' ? undefined : document.activeElement;
      if (active === null || active === document.body) focusPending.current = true;
    }
    dispatch({ type: 'prune', previous });
  }, [signature, dispatch]);
  React.useEffect(() => {
    const pending = focusPending.current === true || focusPending.current === state.focused;
    focusPending.current = null;
    if (state.focused === null) return;
    const element = elements.current.get(state.focused);
    if (!element) return;
    // A keyboard move, or any change of the focused row (setSelection included) while another
    // row of this list holds the DOM focus. Focus held outside the list is never taken.
    const active = typeof document === 'undefined' ? null : document.activeElement;
    const inList = active !== element && [...elements.current.values()].includes(active as HTMLElement);
    if (!pending && !inList) return;
    element.focus();
    element.scrollIntoView?.({ block: 'nearest' });
  }, [state.focused]);

  const selectedKeys = orderedSelection(keys, state.selected);
  const tabStop = state.focused ?? selectedKeys[0] ?? keys[0] ?? null;

  const onListKeyDown = React.useCallback((event: React.KeyboardEvent<HTMLElement>) => {
    const list = keysRef.current;
    const current = [...elements.current].find(([, element]) => element === event.target)?.[0];
    // Keys typed into a control inside a row (a button, an input) are left alone.
    if (current === undefined || list.length === 0) return;
    const index = list.indexOf(current);
    const modifiers = { shift: event.shiftKey, toggle: toggleModifier(event) };
    const moveTo = (key: string | undefined) => {
      if (key === undefined) return;
      event.preventDefault();
      focusPending.current = key;
      dispatch({ type: 'move', key, ...modifiers });
    };

    switch (event.key) {
      case 'ArrowDown':
        return moveTo(list[Math.min(index + 1, list.length - 1)]);
      case 'ArrowUp':
        return moveTo(list[Math.max(index - 1, 0)]);
      case 'Home':
        return moveTo(list[0]);
      case 'End':
        return moveTo(list[list.length - 1]);
      case ' ':
        event.preventDefault();
        return dispatch({ type: 'space', key: current, ...modifiers });
      case 'Escape':
        if (stateRef.current.selected.size === 0) return;
        event.preventDefault();
        return dispatch({ type: 'clear' });
      case 'Enter':
        if (!callbacks.current.onAction) return;
        event.preventDefault();
        return callbacks.current.onAction(current);
      case 'Delete':
      case 'Backspace': {
        const chosen = orderedSelection(list, stateRef.current.selected);
        if (!callbacks.current.onDelete || chosen.length === 0) return;
        event.preventDefault();
        return callbacks.current.onDelete(chosen);
      }
      default:
        if (event.key.toLowerCase() === 'a' && modifiers.toggle && !event.shiftKey && !event.altKey) {
          event.preventDefault();
          dispatch({ type: 'selectAll' });
        }
    }
  }, [dispatch]);

  const getListProps = (props: ListProps = {}): ListProps => ({
    ...props,
    role: 'listbox',
    'aria-multiselectable': true,
    onKeyDown: (event) => {
      props.onKeyDown?.(event);
      if (!event.defaultPrevented) onListKeyDown(event);
    },
  });

  const refFor = (key: string) => {
    let ref = refs.current.get(key);
    if (!ref) {
      ref = (element) => {
        if (element) elements.current.set(key, element);
        else elements.current.delete(key);
      };
      refs.current.set(key, ref);
    }
    return ref;
  };

  const getOptionProps = (key: string, props: React.HTMLAttributes<HTMLElement> = {}): OptionProps => {
    const selected = state.selected.has(key);
    return {
      ...props,
      ref: refFor(key),
      role: 'option',
      'aria-selected': selected,
      tabIndex: key === tabStop ? 0 : -1,
      ...({ 'data-selected': selected ? '' : undefined } as object),
      onMouseDown: (event) => {
        props.onMouseDown?.(event);
        // Keeps Shift-click from also selecting the text between the two rows.
        if (event.shiftKey && !event.defaultPrevented && !fromControl(event)) event.preventDefault();
      },
      onFocus: (event) => {
        props.onFocus?.(event);
        // Tabbing in or clicking keeps the tab stop on the row that has the DOM focus.
        if (event.target === event.currentTarget && stateRef.current.focused !== key) dispatch({ type: 'move', key, toggle: true });
      },
      onClick: (event) => {
        props.onClick?.(event);
        if (event.defaultPrevented || fromControl(event)) return;
        dispatch({ type: 'click', key, shift: event.shiftKey, toggle: toggleModifier(event) });
        elements.current.get(key)?.focus();
      },
    };
  };

  return {
    selectedKeys,
    focusedKey: state.focused,
    isSelected: (key) => state.selected.has(key),
    setSelection: (next, focus) => dispatch({ type: 'set', keys: next, focus }),
    selectAll: () => dispatch({ type: 'selectAll' }),
    clearSelection: () => dispatch({ type: 'clear' }),
    dispatch,
    getListProps,
    getOptionProps,
  };
}
