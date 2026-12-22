// The Home and Conversations screens' pure parts: the greeting by the time of day in IST, the
// conversations grouped by day (Today, Yesterday, Previous 7 days, Older; IST day boundaries) and
// the search filter. No React here, so it's tested on its own.

import type { Session } from '../../core/api';
import type { Tool } from '../../core/feature';

export const OWNER = 'Arpit';

const IST_OFFSET_S = 5.5 * 3600; // Asia/Kolkata: UTC+5:30 all year (no DST)
const DAY_S = 86400;

/** The IST calendar day a unix time falls on, as a day number (days since 1 Jan 1970, IST). */
const istDay = (ts: number) => Math.floor((ts + IST_OFFSET_S) / DAY_S);

/** "Good morning" (5:00–11:59 IST), "Good afternoon" (12:00–16:59), "Good evening" (17:00–4:59). */
export function greeting(now: number = Date.now() / 1000): string {
  const hour = Math.floor((((now + IST_OFFSET_S) % DAY_S) + DAY_S) % DAY_S / 3600);
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/** A conversation's name: its title, or "Untitled · 1a2b3c4d". */
export function sessionName(s: Session): string {
  return s.title || `Untitled · ${s.session_id.slice(0, 8)}`;
}

export interface SessionGroup {
  title: string;
  data: Session[];
}

const GROUPS = ['Today', 'Yesterday', 'Previous 7 days', 'Older'] as const;

/**
 * The conversations in day groups, newest first within each (the list arrives newest first; it's
 * sorted again here so a stale order can't split a group). Empty groups are left out. One pass.
 */
export function groupByDay(list: readonly Session[], now: number = Date.now() / 1000): SessionGroup[] {
  const today = istDay(now);
  const buckets: Session[][] = GROUPS.map(() => []);
  for (const s of [...list].sort((a, b) => b.updated - a.updated)) {
    const age = today - istDay(s.updated);
    buckets[age <= 0 ? 0 : age === 1 ? 1 : age <= 7 ? 2 : 3]!.push(s);
  }
  return GROUPS.map((title, i) => ({ title, data: buckets[i]! })).filter((g) => g.data.length > 0);
}

/** The conversations whose name has every word of `query` (any case, any order); all for an empty query. */
export function filterSessions(list: readonly Session[], query: string): Session[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [...list];
  return list.filter((s) => {
    const name = sessionName(s).toLowerCase();
    return words.every((w) => name.includes(w));
  });
}

/** One-tap requests on Home (they start the chat's message; nothing is sent until Arpit sends it). */
export const QUICK_ASKS: readonly Tool[] = [
  { title: 'Plan my day', icon: 'white-balance-sunny', prompt: 'Plan my day: my calendar, reminders and anything urgent in email.' },
  { title: 'Show changes', icon: 'source-branch', prompt: 'show changes' },
  { title: "What's running?", icon: 'lightning-bolt-outline', prompt: "What's running right now, and is anything waiting on me?" },
  { title: 'My reminders', icon: 'format-list-checks', prompt: 'List my reminders.' },
];

/**
 * The tools Home shows: the chat's quick tools (a prompt) first, in their order, then the screen
 * tools (Commands, Wake word), up to `count`. The Tools page has them all.
 */
export function homeTools(tools: readonly Tool[], count: number): Tool[] {
  return [...tools.filter((t) => t.prompt), ...tools.filter((t) => !t.prompt)].slice(0, count);
}

/** The few most recent conversations (the drawer), newest first. */
export function recent(list: readonly Session[], count: number): Session[] {
  return [...list].sort((a, b) => b.updated - a.updated).slice(0, count);
}
