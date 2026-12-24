/** True when no element holds the focus, as after the focused one was removed. */
export function isFocusLost(): boolean {
  const active = document.activeElement;
  return active === null || active === document.body;
}
