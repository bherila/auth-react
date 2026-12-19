// @vitest-environment jsdom
import * as React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { InvitationTree, invitationRows } from '../invitation-tree';

const members = [
  { id: 1, label: 'First', parent: null },
  { id: 2, label: 'Second', parent: 1 },
  { id: 3, label: 'Third', parent: 2 },
  { id: 4, label: 'Fourth', parent: 1 },
  { id: 5, label: 'Missing parent', parent: 99 },
];

it('counts direct and indirect referrals without including an unrelated branch', () => {
  expect(invitationRows(members).map(r => [r.depth, r.direct, r.descendants])).toEqual([
    [0,2,3], [1,1,1], [2,0,0], [1,0,0], [0,0,0],
  ]);
  render(<InvitationTree members={members} details={m => <span>{m.id} credits</span>} />);
  fireEvent.change(screen.getByRole('searchbox'), {target:{value:'SECOND'}});
  expect(screen.getAllByRole('listitem')).toHaveLength(1);
  expect(screen.getByText('2 credits')).toBeTruthy();
  expect(screen.getByText(/1 invited directly/)).toBeTruthy();
});

it('handles deep chains, cycles and duplicate identifiers safely', () => {
  const chain = Array.from({length:10000}, (_, id) => ({id, parent:id ? id - 1 : 9999, label:String(id)}));
  const rows = invitationRows(chain);
  expect(rows).toHaveLength(chain.length);
  expect(rows[0].descendants).toBe(9999);
  expect(() => invitationRows([...members, members[0]])).toThrow(/Duplicate/);
});
