// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  emptyListSelection,
  listSelectionReducer,
  selectionRange,
  type ListSelectionAction,
  type ListSelectionState,
} from '../list-selection';
import { useListSelection, type UseListSelectionOptions, type UseListSelectionResult } from '../use-list-selection';

const keys = ['a', 'b', 'c', 'd', 'e'];

function run(actions: ListSelectionAction[], list: readonly string[] = keys, start: ListSelectionState = emptyListSelection) {
  return actions.reduce((state, action) => listSelectionReducer(state, action, list), start);
}

const selected = (state: ListSelectionState) => [...state.selected].sort();

describe('listSelectionReducer', () => {
  it('replaces the selection on a plain click', () => {
    const state = run([{ type: 'click', key: 'b' }, { type: 'click', key: 'd' }]);
    expect(selected(state)).toEqual(['d']);
    expect(state.anchor).toBe('d');
    expect(state.focused).toBe('d');
  });

  it('toggles single items with Cmd/Ctrl-click', () => {
    const state = run([
      { type: 'click', key: 'a' },
      { type: 'click', key: 'c', toggle: true },
      { type: 'click', key: 'e', toggle: true },
      { type: 'click', key: 'a', toggle: true },
    ]);
    expect(selected(state)).toEqual(['c', 'e']);
    expect(state.anchor).toBe('a');
  });

  it('selects a range from the anchor with Shift-click, in either direction', () => {
    expect(selected(run([{ type: 'click', key: 'b' }, { type: 'click', key: 'd', shift: true }]))).toEqual(['b', 'c', 'd']);
    expect(selected(run([{ type: 'click', key: 'd' }, { type: 'click', key: 'a', shift: true }]))).toEqual(['a', 'b', 'c', 'd']);
  });

  it('keeps the anchor so a second Shift-click re-draws the range', () => {
    const state = run([
      { type: 'click', key: 'c' },
      { type: 'click', key: 'e', shift: true },
      { type: 'click', key: 'a', shift: true },
    ]);
    expect(selected(state)).toEqual(['a', 'b', 'c']);
    expect(state.anchor).toBe('c');
  });

  it('adds a range to the selection with Cmd/Ctrl+Shift-click', () => {
    const state = run([
      { type: 'click', key: 'a' },
      { type: 'click', key: 'c', toggle: true },
      { type: 'click', key: 'e', shift: true, toggle: true },
    ]);
    expect(selected(state)).toEqual(['a', 'c', 'd', 'e']);
  });

  it('treats a Shift-click with no anchor as a single selection', () => {
    expect(selected(run([{ type: 'click', key: 'c', shift: true }]))).toEqual(['c']);
  });

  it('moves and selects with arrows, extends with Shift, and moves focus only with Cmd/Ctrl', () => {
    let state = run([{ type: 'move', key: 'b' }]);
    expect(selected(state)).toEqual(['b']);
    state = run([{ type: 'move', key: 'c', shift: true }, { type: 'move', key: 'd', shift: true }], keys, state);
    expect(selected(state)).toEqual(['b', 'c', 'd']);
    state = run([{ type: 'move', key: 'e', toggle: true }], keys, state);
    expect(selected(state)).toEqual(['b', 'c', 'd']);
    expect(state.focused).toBe('e');
    state = run([{ type: 'space', key: 'e' }], keys, state);
    expect(selected(state)).toEqual(['b', 'c', 'd', 'e']);
  });

  it('starts a Shift+arrow range at the row the focus leaves when nothing anchors it', () => {
    const focusedOnly: ListSelectionState = { selected: new Set(), anchor: null, focused: 'a' };
    const once = listSelectionReducer(focusedOnly, { type: 'move', key: 'b', shift: true }, keys);
    expect(selected(once)).toEqual(['a', 'b']);
    expect(selected(listSelectionReducer(once, { type: 'move', key: 'c', shift: true }, keys))).toEqual(['a', 'b', 'c']);
    // An unanchored Shift-click still selects just the row clicked.
    expect(selected(listSelectionReducer(focusedOnly, { type: 'click', key: 'c', shift: true }, keys))).toEqual(['c']);
  });

  it('selects the range to the focused item with Shift+Space', () => {
    const state = run([
      { type: 'click', key: 'a' },
      { type: 'move', key: 'c', toggle: true },
      { type: 'space', key: 'c', shift: true },
    ]);
    expect(selected(state)).toEqual(['a', 'b', 'c']);
  });

  it('selects all and clears', () => {
    expect(selected(run([{ type: 'selectAll' }]))).toEqual(keys);
    const cleared = run([{ type: 'selectAll' }, { type: 'clear' }]);
    expect(selected(cleared)).toEqual([]);
    expect(run([{ type: 'clear' }])).toBe(emptyListSelection);
  });

  it('ignores keys that are not listed', () => {
    const state = run([{ type: 'click', key: 'b' }]);
    expect(listSelectionReducer(state, { type: 'click', key: 'z' }, keys)).toBe(state);
    expect(selected(run([{ type: 'set', keys: ['b', 'z'] }]))).toEqual(['b']);
  });

  it('sets the selection and focuses the first selected key in list order', () => {
    const state = run([{ type: 'set', keys: ['d', 'b'] }]);
    expect(state.focused).toBe('b');
    expect(state.anchor).toBe('b');
    expect(run([{ type: 'set', keys: ['d'], focus: 'a' }]).focused).toBe('a');
  });

  it('prunes keys that left the list and keeps the state when nothing changed', () => {
    const state = run([{ type: 'click', key: 'b' }, { type: 'click', key: 'd', shift: true }]);
    const pruned = listSelectionReducer(state, { type: 'prune' }, ['a', 'c', 'd', 'e']);
    expect(selected(pruned)).toEqual(['c', 'd']);
    expect(pruned.anchor).toBeNull();
    expect(pruned.focused).toBe('d');
    expect(listSelectionReducer(pruned, { type: 'prune' }, ['a', 'c', 'd', 'e'])).toBe(pruned);
  });

  it('passes the focus of a pruned item to its nearest survivor, the next one first', () => {
    const state = run([{ type: 'click', key: 'c' }]);
    expect(listSelectionReducer(state, { type: 'prune', previous: keys }, ['a', 'b', 'e']).focused).toBe('e');
    expect(listSelectionReducer(state, { type: 'prune', previous: keys }, ['a', 'b']).focused).toBe('b');
    expect(listSelectionReducer(state, { type: 'prune', previous: keys }, []).focused).toBeNull();
    expect(listSelectionReducer(state, { type: 'prune' }, ['a', 'b']).focused).toBeNull();
  });

  it('computes ranges in list order', () => {
    expect(selectionRange(keys, 'd', 'b')).toEqual(['b', 'c', 'd']);
    expect(selectionRange(keys, null, 'b')).toEqual(['b']);
    expect(selectionRange(keys, 'a', 'z')).toEqual([]);
  });
});

function List(props: Partial<UseListSelectionOptions> & { items?: string[]; onChange?: (keys: string[]) => void; expose?: (selection: UseListSelectionResult) => void }) {
  const { items = keys, onChange, expose, ...options } = props;
  const selection = useListSelection({ keys: items, onSelectionChange: onChange, ...options });
  expose?.(selection);
  return (
    <>
      <ul {...selection.getListProps({ 'aria-label': 'Letters' })}>
        {items.map((key) => (
          <li key={key} {...selection.getOptionProps(key)}>
            {key.toUpperCase()}
            <button type="button">Edit {key}</button>
          </li>
        ))}
      </ul>
      <output>{selection.selectedKeys.join(',')}</output>
      <button type="button" onClick={() => selection.setSelection(['e'])}>Pick E</button>
      <button type="button" onClick={() => selection.setSelection((function* pick() { yield 'c'; yield 'd'; })())}>Pick from a generator</button>
    </>
  );
}

const option = (name: string) => screen.getByRole('option', { name: new RegExp(`^${name}`) });
const output = () => screen.getByRole('status').textContent;

describe('useListSelection', () => {
  afterEach(cleanup);

  it('marks up a multi-select listbox with one tab stop', () => {
    render(<List />);
    const list = screen.getByRole('listbox', { name: 'Letters' });
    expect(list.getAttribute('aria-multiselectable')).toBe('true');
    expect(screen.getAllByRole('option').map((element) => element.tabIndex)).toEqual([0, -1, -1, -1, -1]);
    expect(option('A').getAttribute('aria-selected')).toBe('false');
  });

  it('selects with click, Cmd-click, Ctrl-click and Shift-click', () => {
    const onChange = vi.fn();
    render(<List onChange={onChange} />);
    fireEvent.click(option('B'));
    expect(output()).toBe('b');
    fireEvent.click(option('D'), { metaKey: true });
    expect(output()).toBe('b,d');
    fireEvent.click(option('E'), { ctrlKey: true });
    expect(output()).toBe('b,d,e');
    fireEvent.click(option('A'));
    fireEvent.click(option('C'), { shiftKey: true });
    expect(output()).toBe('a,b,c');
    expect(option('B').getAttribute('aria-selected')).toBe('true');
    expect(option('B').hasAttribute('data-selected')).toBe(true);
    expect(onChange).toHaveBeenLastCalledWith(['a', 'b', 'c']);
    expect(document.activeElement).toBe(option('C'));
  });

  it('prevents text selection on Shift-mousedown only', () => {
    render(<List />);
    expect(fireEvent.mouseDown(option('B'), { shiftKey: true })).toBe(false);
    expect(fireEvent.mouseDown(option('B'))).toBe(true);
  });

  it('leaves Shift-mousedown on a control inside a row to the control', () => {
    render(<List />);
    expect(fireEvent.mouseDown(screen.getByRole('button', { name: 'Edit b' }), { shiftKey: true })).toBe(true);
  });

  it('leaves clicks on controls inside a row to the control', () => {
    render(<List />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit c' }));
    expect(output()).toBe('');
  });

  it('drives selection and focus from the keyboard', () => {
    render(<List />);
    option('A').focus();
    fireEvent.keyDown(option('A'), { key: 'ArrowDown' });
    expect(output()).toBe('b');
    expect(document.activeElement).toBe(option('B'));
    expect(option('B').tabIndex).toBe(0);
    fireEvent.keyDown(option('B'), { key: 'ArrowDown', shiftKey: true });
    expect(output()).toBe('b,c');
    fireEvent.keyDown(option('C'), { key: 'ArrowDown', ctrlKey: true });
    fireEvent.keyDown(option('D'), { key: 'ArrowDown', ctrlKey: true });
    expect(document.activeElement).toBe(option('E'));
    expect(output()).toBe('b,c');
    fireEvent.keyDown(option('E'), { key: ' ' });
    expect(output()).toBe('b,c,e');
    fireEvent.keyDown(option('E'), { key: 'Home', shiftKey: true });
    expect(output()).toBe('a,b,c,d,e');
    fireEvent.keyDown(option('A'), { key: 'Escape' });
    expect(output()).toBe('');
    fireEvent.keyDown(option('A'), { key: 'a', metaKey: true });
    expect(output()).toBe('a,b,c,d,e');
    fireEvent.keyDown(option('A'), { key: 'End' });
    expect(output()).toBe('e');
    expect(document.activeElement).toBe(option('E'));
  });

  it('stops at the ends of the list', () => {
    render(<List />);
    fireEvent.keyDown(option('A'), { key: 'ArrowUp' });
    expect(output()).toBe('a');
  });

  it('calls onAction on Enter and onDelete with the selection on Delete or Backspace', () => {
    const onAction = vi.fn();
    const onDelete = vi.fn();
    render(<List onAction={onAction} onDelete={onDelete} />);
    fireEvent.keyDown(option('B'), { key: 'Delete' });
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(option('B'));
    fireEvent.click(option('D'), { shiftKey: true });
    fireEvent.keyDown(option('D'), { key: 'Backspace' });
    expect(onDelete).toHaveBeenCalledWith(['b', 'c', 'd']);
    fireEvent.keyDown(option('D'), { key: 'Enter' });
    expect(onAction).toHaveBeenCalledWith('d');
  });

  it('ignores keys typed in a control inside a row', () => {
    render(<List />);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Edit b' }), { key: 'ArrowDown' });
    fireEvent.keyDown(screen.getByRole('button', { name: 'Edit b' }), { key: ' ' });
    expect(output()).toBe('');
  });

  it('moves the DOM focus with a programmatic selection while a row has it', () => {
    let current: UseListSelectionResult | null = null;
    render(<List expose={(selection) => { current = selection; }} />);
    fireEvent.click(option('A'));
    act(() => current?.setSelection(['b']));
    expect(document.activeElement).toBe(option('B'));
    fireEvent.keyDown(option('B'), { key: 'ArrowDown' });
    expect(document.activeElement).toBe(option('C'));

    // Focus held outside the list is left there.
    const elsewhere = screen.getByRole('button', { name: 'Pick E' });
    elsewhere.focus();
    act(() => current?.setSelection(['a']));
    expect(document.activeElement).toBe(elsewhere);
  });

  it('never takes focus back for a keyboard move that went nowhere', () => {
    let current: UseListSelectionResult | null = null;
    render(<List expose={(selection) => { current = selection; }} />);
    fireEvent.click(option('A'));
    fireEvent.keyDown(option('A'), { key: 'Home' });
    const elsewhere = screen.getByRole('button', { name: 'Pick E' });
    elsewhere.focus();
    act(() => current?.setSelection(['c']));
    expect(document.activeElement).toBe(elsewhere);
  });

  it('sets the selection programmatically and moves the tab stop to it', () => {
    render(<List />);
    fireEvent.click(screen.getByRole('button', { name: 'Pick E' }));
    expect(output()).toBe('e');
    expect(option('E').tabIndex).toBe(0);
  });

  it('takes the selection from a generator under Strict Mode', () => {
    render(<React.StrictMode><List /></React.StrictMode>);
    fireEvent.click(screen.getByRole('button', { name: 'Pick from a generator' }));
    expect(output()).toBe('c,d');
  });

  it('moves the focus to a surviving neighbour when the focused row is removed', () => {
    const { rerender } = render(<List />);
    fireEvent.click(option('C'));
    expect(document.activeElement).toBe(option('C'));
    rerender(<List items={['a', 'b', 'd', 'e']} />);
    expect(document.activeElement).toBe(option('D'));
    expect(option('D').tabIndex).toBe(0);
    fireEvent.keyDown(option('D'), { key: 'ArrowDown' });
    expect(document.activeElement).toBe(option('E'));
  });

  it('leaves the focus alone when it is outside the list as the focused row goes', () => {
    const { rerender } = render(<List />);
    fireEvent.click(option('C'));
    const elsewhere = screen.getByRole('button', { name: 'Pick E' });
    elsewhere.focus();
    rerender(<List items={['a', 'b', 'd', 'e']} />);
    expect(document.activeElement).toBe(elsewhere);
  });

  it('keeps the tab stop on a row focused by tabbing in', () => {
    render(<List defaultSelectedKeys={['b']} />);
    act(() => option('D').focus());
    expect(option('D').tabIndex).toBe(0);
    expect(output()).toBe('b');
  });

  it('starts from defaultSelectedKeys and drops keys that leave the list', () => {
    const onChange = vi.fn();
    const { rerender } = render(<List defaultSelectedKeys={['b', 'c']} onChange={onChange} />);
    expect(output()).toBe('b,c');
    expect(option('B').tabIndex).toBe(0);
    rerender(<List defaultSelectedKeys={['b', 'c']} items={['a', 'c', 'd']} onChange={onChange} />);
    expect(output()).toBe('c');
    expect(onChange).toHaveBeenLastCalledWith(['c']);
  });
});
