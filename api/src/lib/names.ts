/**
 * A real person's name, not an email, UPN or bare username. Entra sometimes puts
 * the username ("jfraser") in a name claim, which mustn't win over the real name.
 */
export function isRealName(name: string | null | undefined, email: string): name is string {
  const n = name?.trim();
  if (!n || n.includes('@')) return false;
  const username = (email.split('@')[0] ?? '').toLowerCase();
  return n.toLowerCase() !== username;
}
