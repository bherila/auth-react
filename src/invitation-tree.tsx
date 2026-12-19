import * as React from 'react';

export interface InvitationMember {
  id: string | number;
  parent: string | number | null;
  label: string;
}

/** Build a flat display order. Keep missing parents and malformed cycles visible without recursion. */
export function invitationRows<T extends InvitationMember>(members: readonly T[]) {
  const people = new Map(members.map(person => [person.id, person]));
  if (people.size !== members.length) throw new Error('Duplicate invitation member');
  const children = new Map<InvitationMember['id'], T[]>();
  const roots: T[] = [];
  for (const person of members) {
    if (person.parent === null || !people.has(person.parent)) roots.push(person);
    else {
      const list = children.get(person.parent) ?? [];
      list.push(person);
      children.set(person.parent, list);
    }
  }
  const rows: Array<{ member: T; depth: number; direct: number; descendants: number }> = [];
  const seen = new Set<InvitationMember['id']>();
  for (const root of [...roots, ...members]) {
    if (seen.has(root.id)) continue;
    const stack = [{ member: root, depth: 0 }];
    while (stack.length) {
      const { member, depth } = stack.pop()!;
      if (seen.has(member.id)) continue;
      seen.add(member.id);
      const list = children.get(member.id) ?? [];
      rows.push({ member, depth, direct: 0, descendants: 0 });
      for (let i = list.length - 1; i >= 0; i--) stack.push({ member: list[i], depth: depth + 1 });
    }
  }
  const path: typeof rows = [];
  for (const row of rows) {
    path[row.depth] = row;
    if (row.depth) path[row.depth - 1].direct++;
  }
  const sizes: number[] = [];
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i];
    row.descendants = sizes[row.depth] ?? 0;
    sizes[row.depth] = 0;
    if (row.depth) sizes[row.depth - 1] = (sizes[row.depth - 1] ?? 0) + row.descendants + 1;
  }
  return rows;
}

/** Pass only members visible to this viewer. No remote requests or inline styles. */
export function InvitationTree<T extends InvitationMember>({ members, details }: {
  members: readonly T[];
  details?: (member: T) => React.ReactNode;
}) {
  const rows = React.useMemo(() => invitationRows(members), [members]);
  const [query, setQuery] = React.useState('');
  const term = query.trim().toLowerCase();
  const matches = term ? rows.filter(({ member }) => member.label.toLowerCase().includes(term)) : rows;
  return <section aria-label="Invitation tree">
    <label>Find a member <input type="search" value={query} onChange={e => setQuery(e.target.value)} /></label>
    <p role="status">{matches.length} of {rows.length} members</p>
    <ul>
      {matches.map(({ member, depth, direct, descendants }) =>
        <li key={typeof member.id + ':' + member.id}>
          {depth > 0 && <><span aria-hidden="true">{'　'.repeat(Math.min(8, depth - 1))}↳ </span><small>Level {depth + 1} · </small></>}
          <bdi>{member.label}</bdi>{' '}{details?.(member)}
          {direct > 0 && <small> · {direct} invited directly · {descendants} total referrals</small>}
        </li>)}
    </ul>
  </section>;
}
