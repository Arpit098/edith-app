// Typed App API client over the Transport port. Mirrors contracts/events.md, "App API (v1)".

import { toEvent, type ButtonRows, type EdithEvent, type Lane } from './events';
import { bool, buttonRows, num, str } from './guards';
import type { RequestOptions, Transport } from './ports';

/** A failed request. `status` is the HTTP status, or 0 when the server wasn't reached (or timed out). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Failures worth retrying: the server wasn't reached (0) or a gateway/overload answer. */
export const RETRY_STATUS: ReadonlySet<number> = new Set([0, 502, 503, 504]);

export function isRetryable(e: unknown): boolean {
  return e instanceof ApiError && RETRY_STATUS.has(e.status);
}

export interface Reply {
  text: string;
  buttons: ButtonRows;
}

export interface Session {
  session_id: string;
  title: string | null;
  updated: number; // unix seconds
  current: boolean;
}

export interface Run {
  ref: string;
  lane: Lane;
  seconds: number;
  step: string | null;
}

export interface Status {
  ts: number | null; // the server's clock when it answered (unix seconds); null from an older server
  main: 'busy' | 'idle';
  queued: number;
  runs: Run[];
  background: BackgroundJob[];
  subagents: Subagent[]; // without `last` (only the details carry it)
  tmux: 'running' | 'down';
  conversation: boolean;
  session: { id: string; title: string | null } | null;
}

/**
 * Work EDITH started in the background that still runs, maybe after her reply (contracts/status.md,
 * "Background"): a shell command or a subagent. `started` is unix seconds on the server's clock.
 */
export interface BackgroundJob {
  id: string;
  kind: 'shell' | 'agent';
  label: string;
  started: number | null;
}

export type SubagentState = 'running' | 'done' | 'failed' | 'stopped';

/**
 * One of EDITH's in-session subagents (contracts/status.md, "Subagents"): an Agent call, foreground
 * or background, running or finished in the last SUBAGENT_RETAIN seconds. Times are the server's.
 */
export interface Subagent {
  id: string; // the Agent tool_use id; a background one's is also its background job's id
  description: string;
  type: string; // subagent_type, e.g. "general-purpose"
  model: string | null;
  effort: string | null;
  background: boolean | null;
  state: SubagentState;
  started: number | null;
  ended: number | null;
  last: string | null; // its latest step while it runs (the details only)
}

/** How long the server keeps a finished subagent listed (seconds): the app fades it out over it. */
export const SUBAGENT_RETAIN = 30 * 60;

/** GET /v1/status/details (contracts/status.md): the status panel. Times are unix seconds. */
export interface StatusDetails {
  ts: number; // the server's clock when it answered
  edith: {
    state: 'idle' | 'thinking' | 'tool' | 'waiting_approval' | 'waiting';
    tool: string | null;
    step: string | null;
    since: number | null;
    ref: string | null;
    turn_started: number | null;
    tmux: 'running' | 'down';
    background: BackgroundJob[];
    subagents: Subagent[];
  };
  lanes: { side: { ref: string; seconds: number; step: string | null; summary: string | null }[]; max_side: number; queued: number; approvals: number };
  session: { id: string; title: string | null; started: number | null; messages: number | null; context_tokens: number | null } | null;
  agents: {
    name: string;
    dir: string;
    branch: string | null;
    state: 'busy' | 'idle' | 'blocked' | 'waiting'; // waiting: its turn is over, background work isn't
    blocked: 'permission' | 'usage_limit' | null;
    last: string | null;
    background: string | null; // while waiting: Claude's own word for it ("shell", "busy"…)
  }[];
  server: { tag: string | null; started: number; uptime: number };
}

export interface PendingPermission {
  id: string;
  tool: string;
  detail: string;
  ref: string | null;
  lane: Lane | null;
}

export interface HistoryPage {
  session_id: string;
  events: EdithEvent[]; // oldest first; live-view events, each with data.cursor
  start: string; // cursor of the page's first entry: ask `before` it for older events
  cursor: string; // cursor after the page's last entry: ask `after` it for newer ones
  more: boolean;
  reset: boolean; // the cursor given was another conversation's: this is the newest page instead
}

/** GET /v1/push/config (contracts/push.md): what the phone subscribes to ntfy with. `token` is the read-only one. */
export interface PushConfig {
  url: string; // edith's ntfy over Tailscale, e.g. http://100.78.124.98:2586
  topic: string;
  token: string;
}

/** The update channels (contracts/app-updates.md §8): main's builds, or beta's (the beta branch). */
export type UpdateChannel = 'main' | 'beta';
export const UPDATE_CHANNELS: readonly UpdateChannel[] = ['main', 'beta'];

/** GET /v1/app/latest (contracts/app-updates.md §3). */
export interface AppRelease {
  versionName: string;
  versionCode: number;
  sha: string;
  built_at: number; // unix seconds
  runtimeVersion: string;
  size: number;
  sha256: string; // hex
  cert_sha256: string;
  notes: string; // plain text (older servers and builds: commit subjects)
  release_notes: ReleaseNotes | null; // null for builds from before release notes
  url: string; // path on the App API, e.g. /v1/app/apk/1042
}

/** What a build changed, in plain words (contracts/app-updates.md §2, `release_notes`). */
export interface ReleaseNotes {
  new: string[];
  fixes: string[];
  changes: string[]; // titles of PRs without a Release notes block
  details: string[]; // commit subjects, for "Technical details"
}

const NOTE_LISTS = ['new', 'fixes', 'changes', 'details'] as const;

export function releaseNotes(v: unknown): ReleaseNotes | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const list = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string' && s.trim() !== '') : []);
  return Object.fromEntries(NOTE_LISTS.map((k) => [k, list(o[k])])) as unknown as ReleaseNotes;
}

/** POST /v1/attachments (contracts/attachments.md). */
export interface Attachment {
  id: string;
  name: string; // saved name in edith's inbox
  type: string; // detected by the server from the bytes
  size: number;
  sha256: string;
}

export interface Command {
  name: string;
  description: string;
  usage: string;
  help: string;
}

export interface ActionResult {
  ref: string;
  toast: string | null;
  note: string | null;
  replies: Reply[];
}

const seg = encodeURIComponent;

function replies(v: unknown): Reply[] {
  return Array.isArray(v) ? v.map((r: Record<string, unknown>) => ({ text: str(r?.text), buttons: buttonRows(r?.buttons) })) : [];
}

function strOrNull(v: unknown): string | null {
  return v == null ? null : str(v);
}

function numOrNull(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function oneOf<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(v as T) ? (v as T) : fallback;
}

function list(v: unknown): Obj[] {
  return Array.isArray(v) ? v.filter((x): x is Obj => !!x && typeof x === 'object') : [];
}

/** A `background` list (GET /v1/status, the details, POST /v1/stop, `background.changed`); [] from older servers. */
export function backgroundFrom(v: unknown): BackgroundJob[] {
  return list(v).map((j) => ({ id: str(j.id), kind: j.kind === 'agent' ? 'agent' : 'shell', label: str(j.label), started: numOrNull(j.started) }));
}

/** A `subagents` list (GET /v1/status, the details, `subagents.changed`); [] from older servers. */
export function subagentsFrom(v: unknown): Subagent[] {
  return list(v)
    .filter((a) => typeof a.id === 'string' && a.id !== '')
    .map((a) => ({
      id: str(a.id),
      description: str(a.description) || 'Agent',
      type: str(a.type) || 'general-purpose',
      model: strOrNull(a.model),
      effort: strOrNull(a.effort),
      background: typeof a.background === 'boolean' ? a.background : null,
      state: oneOf(a.state, ['running', 'done', 'failed', 'stopped'] as const, 'running'),
      started: numOrNull(a.started),
      ended: numOrNull(a.ended),
      last: strOrNull(a.last),
    }));
}

export function statusDetailsFrom(r: Obj): StatusDetails {
  const e = (r.edith ?? {}) as Obj;
  const lanes = (r.lanes ?? {}) as Obj;
  const session = r.session as Obj | null | undefined;
  const server = (r.server ?? {}) as Obj;
  return {
    ts: num(r.ts, Date.now() / 1000),
    edith: {
      state: oneOf(e.state, ['idle', 'thinking', 'tool', 'waiting_approval', 'waiting'] as const, 'idle'),
      tool: strOrNull(e.tool),
      step: strOrNull(e.step),
      since: numOrNull(e.since),
      ref: strOrNull(e.ref),
      turn_started: numOrNull(e.turn_started),
      tmux: e.tmux === 'running' ? 'running' : 'down',
      background: backgroundFrom(e.background),
      subagents: subagentsFrom(e.subagents),
    },
    lanes: {
      side: list(lanes.side).map((x) => ({ ref: str(x.ref), seconds: num(x.seconds), step: strOrNull(x.step), summary: strOrNull(x.summary) })),
      max_side: num(lanes.max_side),
      queued: num(lanes.queued),
      approvals: num(lanes.approvals),
    },
    session: session
      ? { id: str(session.id), title: strOrNull(session.title), started: numOrNull(session.started), messages: numOrNull(session.messages), context_tokens: numOrNull(session.context_tokens) }
      : null,
    agents: list(r.agents).map((a) => ({
      name: str(a.name),
      dir: str(a.dir),
      branch: strOrNull(a.branch),
      state: oneOf(a.state, ['busy', 'idle', 'blocked', 'waiting'] as const, 'idle'),
      blocked: a.blocked === 'permission' || a.blocked === 'usage_limit' ? a.blocked : null,
      last: strOrNull(a.last),
      background: strOrNull(a.background),
    })),
    server: { tag: strOrNull(server.tag), started: num(server.started), uptime: num(server.uptime) },
  };
}

function lane(v: unknown): Lane | null {
  return v === 'main' || v === 'side' ? v : null;
}

export function permissionFrom(p: Record<string, unknown>): PendingPermission {
  return { id: str(p.id), tool: str(p.tool), detail: str(p.detail), ref: p.ref == null ? null : str(p.ref), lane: lane(p.lane) };
}

/** A saved Claude login (contracts/accounts.md). Never carries a token. */
export interface ClaudeAccount {
  id: string;
  label: string;
  email: string | null;
  plan: string | null;
  active: boolean;
}

export type SwitchState = 'running' | 'done' | 'rolled_back' | 'failed';

/** An account switch's progress: GET /v1/accounts `switch` and the `accounts.switch` event. */
export interface AccountSwitch {
  run: string;
  target: string;
  previous: string | null;
  state: SwitchState;
  step: string | null;
  detail: string | null;
  started: number | null;
  ts: number | null;
  agents: string[];
}

export interface AccountsList {
  accounts: ClaudeAccount[];
  switch: AccountSwitch | null;
  login: { id: string; url: string } | null;
}

export function accountFrom(a: Record<string, unknown>): ClaudeAccount {
  return { id: str(a.id), label: str(a.label) || str(a.email) || str(a.id), email: strOrNull(a.email), plan: strOrNull(a.plan), active: a.active === true };
}

export function accountSwitchFrom(v: unknown): AccountSwitch | null {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  const state = o.state === 'running' || o.state === 'done' || o.state === 'rolled_back' || o.state === 'failed' ? o.state : null;
  if (!state) return null;
  return {
    run: str(o.run),
    target: str(o.target),
    previous: strOrNull(o.previous),
    state,
    step: strOrNull(o.step),
    detail: strOrNull(o.detail),
    started: numOrNull(o.started),
    ts: numOrNull(o.ts),
    agents: Array.isArray(o.agents) ? o.agents.filter((x): x is string => typeof x === 'string') : [],
  };
}

/** The backup AI's state (contracts/backup.md, "API"): GET /v1/backup and backup.changed. */
export interface BackupState {
  mode: 'auto' | 'on' | 'off';
  active: boolean;
  reason: string | null; // usage_limit | login | billing | manual
  resets: number | null; // when Claude's limit resets (unix seconds, server clock)
  provider: string | null; // the label of the provider that answered last
  queued: number; // tasks waiting for Claude
}

export function backupFrom(v: unknown): BackupState {
  const o = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>;
  const mode = o.mode === 'on' || o.mode === 'off' ? o.mode : 'auto';
  return { mode, active: o.active === true, reason: strOrNull(o.reason), resets: numOrNull(o.resets), provider: strOrNull(o.provider), queued: num(o.queued) };
}

type Obj = Record<string, unknown>;

export function createApi(t: Transport) {
  return {
    /** Send text to the main lane (or a side lane when busy). The turn's events arrive with `ref`. */
    async send(
      text: string,
      opts: { voice?: boolean; queue?: boolean; attachments?: string[]; replyingTo?: { text: string; from: 'edith' | 'arpit' | null } } = {},
    ): Promise<{ ref: string; lane: string }> {
      const { attachments, replyingTo, ...rest } = opts;
      const r = await t.request<Obj>('POST', '/v1/messages', {
        text,
        ...rest,
        ...(attachments?.length ? { attachments } : {}),
        // The message Arpit swiped to reply to: the server quotes it in Claude's prompt (contracts/events.md).
        ...(replyingTo ? { replying_to: { text: replyingTo.text, ...(replyingTo.from ? { from: replyingTo.from } : {}) } } : {}),
      });
      return { ref: str(r.ref), lane: str(r.lane) };
    },

    /**
     * Upload one file for a message (contracts/attachments.md): the raw bytes, streamed. The id goes
     * in send({attachments}); it stays valid for 7 days. 404 means edith doesn't have this route yet.
     */
    async uploadAttachment(
      file: { uri: string; mime: string; name: string; size: number },
      opts: { onProgress?: (sent: number, total: number) => void; signal?: AbortSignal } = {},
    ): Promise<Attachment> {
      // 30 s plus 1 s per 100 KB: generous for Tailscale on mobile data, bounded at 10 minutes.
      // The caller stats the file first (attachments.ts): a size is required, so this is never "30 s for anything".
      if (!(file.size > 0)) throw new ApiError(0, 'unknown file size');
      const timeoutMs = Math.min(600_000, 30_000 + Math.ceil(file.size / 100_000) * 1000);
      const r = await t.uploadRaw<Obj>('/v1/attachments', file, { timeoutMs, ...opts });
      return { id: str(r.id), name: str(r.name), type: str(r.type), size: num(r.size), sha256: str(r.sha256) };
    },

    /** Stops the running turns; `background` is what still runs (a stop doesn't cancel it). */
    async stop(): Promise<{ running: number; dropped: string[]; background: BackgroundJob[]; ts: number | null }> {
      const r = await t.request<Obj>('POST', '/v1/stop');
      return {
        running: num(r.running),
        dropped: Array.isArray(r.dropped) ? r.dropped.map((d) => str(d)) : [],
        background: backgroundFrom(r.background),
        ts: typeof r.ts === 'number' ? r.ts : null, // the server's clock (older servers: none)
      };
    },

    async status(opts?: RequestOptions): Promise<Status> {
      const r = await t.request<Obj>('GET', '/v1/status', undefined, opts);
      const session = r.session as Obj | null | undefined;
      return {
        ts: typeof r.ts === 'number' ? r.ts : null,
        main: r.main === 'busy' ? 'busy' : 'idle',
        queued: num(r.queued),
        runs: (Array.isArray(r.runs) ? r.runs : []).map((x: Obj) => ({
          ref: str(x.ref),
          lane: lane(x.lane) ?? 'main',
          seconds: num(x.seconds),
          step: x.step == null ? null : str(x.step),
        })),
        background: backgroundFrom(r.background),
        subagents: subagentsFrom(r.subagents),
        tmux: r.tmux === 'running' ? 'running' : 'down',
        conversation: bool(r.conversation),
        session: session ? { id: str(session.id), title: session.title == null ? null : str(session.title) } : null,
      };
    },

    async statusDetails(opts?: RequestOptions): Promise<StatusDetails> {
      return statusDetailsFrom(await t.request<Obj>('GET', '/v1/status/details', undefined, opts));
    },

    /** The saved Claude logins, a switch in progress (or just finished) and an open sign-in. */
    async accounts(): Promise<AccountsList> {
      const r = await t.request<Obj>('GET', '/v1/accounts');
      const login = r.login as Obj | null | undefined;
      return {
        accounts: (Array.isArray(r.accounts) ? r.accounts : []).filter((a): a is Obj => typeof a === 'object' && a !== null).map(accountFrom),
        switch: accountSwitchFrom(r.switch),
        login: login && typeof login.id === 'string' && typeof login.url === 'string' ? { id: login.id, url: login.url } : null,
      };
    },

    /** Starts a switch (409 with the reason when something is busy); progress comes as accounts.switch. */
    async switchAccount(id: string): Promise<{ run: string }> {
      const r = await t.request<Obj>('POST', `/v1/accounts/${seg(id)}/switch`);
      return { run: str(r.run) };
    },

    /** Starts Claude's sign-in on the server: the link to open on the phone. */
    async startLogin(): Promise<{ id: string; url: string }> {
      const r = await t.request<Obj>('POST', '/v1/accounts/login', {}, { timeoutMs: 45_000 });
      return { id: str(r.id), url: str(r.url) };
    },

    /** Pastes the code the sign-in page showed; the saved account. */
    async finishLogin(loginId: string, code: string, label?: string): Promise<ClaudeAccount | null> {
      const r = await t.request<Obj>('POST', `/v1/accounts/login/${seg(loginId)}`, { code, ...(label ? { label } : {}) }, { timeoutMs: 120_000 });
      return r.account && typeof r.account === 'object' ? accountFrom(r.account as Obj) : null;
    },

    async cancelLogin(loginId: string): Promise<void> {
      await t.request<Obj>('DELETE', `/v1/accounts/login/${seg(loginId)}`);
    },

    /** Renames a saved account (its label only; 1–40 characters after trimming). The account as saved. */
    async renameAccount(id: string, label: string): Promise<ClaudeAccount | null> {
      const r = await t.request<Obj>('PATCH', `/v1/accounts/${seg(id)}`, { label });
      return r.account && typeof r.account === 'object' ? accountFrom(r.account as Obj) : null;
    },

    async removeAccount(id: string): Promise<void> {
      await t.request<Obj>('DELETE', `/v1/accounts/${seg(id)}`);
    },

    async backup(): Promise<BackupState> {
      return backupFrom(await t.request<Obj>('GET', '/v1/backup'));
    },

    async sessions(): Promise<Session[]> {
      const r = await t.request<Obj>('GET', '/v1/sessions');
      return (Array.isArray(r.sessions) ? r.sessions : []).map((s: Obj) => ({
        session_id: str(s.session_id),
        title: s.title == null ? null : str(s.title),
        updated: num(s.updated),
        current: bool(s.current),
      }));
    },

    /** Starts a switch; the outcome arrives as command.reply with this `ref` (plus session.changed). */
    async resume(sessionId: string): Promise<{ ref: string }> {
      const r = await t.request<Obj>('POST', `/v1/sessions/${seg(sessionId)}/resume`);
      return { ref: str(r.ref) };
    },

    /**
     * A page of the conversation's live-view events, oldest first (contracts/events.md, "History").
     * No cursor: the newest page. `after`: what followed it. `before`: what came before it.
     */
    async history(sessionId: string, q: { after?: string; before?: string; limit?: number } = {}): Promise<HistoryPage> {
      const query = Object.entries(q)
        .filter(([, v]) => v !== undefined && v !== '')
        .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
        .join('&');
      const r = await t.request<Obj>('GET', `/v1/sessions/${seg(sessionId)}/history${query ? `?${query}` : ''}`);
      return {
        session_id: str(r.session_id),
        events: (Array.isArray(r.events) ? r.events : []).map(toEvent).filter((e): e is EdithEvent => e !== null),
        start: str(r.start),
        cursor: str(r.cursor),
        more: bool(r.more),
        reset: bool(r.reset),
      };
    },

    async newSession(): Promise<'ok' | 'busy'> {
      const r = await t.request<Obj>('POST', '/v1/sessions/new');
      return r.result === 'busy' ? 'busy' : 'ok';
    },

    async rename(sessionId: string, title: string): Promise<{ session_id: string; title: string }> {
      const r = await t.request<Obj>('PATCH', `/v1/sessions/${seg(sessionId)}`, { title });
      return { session_id: str(r.session_id), title: str(r.title) };
    },

    async permissions(): Promise<PendingPermission[]> {
      const r = await t.request<Obj>('GET', '/v1/permissions');
      return (Array.isArray(r.pending) ? r.pending : []).map(permissionFrom);
    },

    /** Allow or deny. Throws ApiError 404 when the request has already expired. */
    async answer(id: string, allow: boolean): Promise<{ id: string; decision: string }> {
      const r = await t.request<Obj>('POST', `/v1/permissions/${seg(id)}`, { allow });
      return { id: str(r.id), decision: str(r.decision) };
    },

    /** Press a reply button. */
    async press(action: string): Promise<ActionResult> {
      const r = await t.request<Obj>('POST', '/v1/actions', { action });
      return { ref: str(r.ref), toast: r.toast ? str(r.toast) : null, note: r.note ? str(r.note) : null, replies: replies(r.replies) };
    },

    /** edith's ntfy, its topic and the phone's read-only token, for turning push on. */
    async pushConfig(): Promise<PushConfig> {
      const r = await t.request<Obj>('GET', '/v1/push/config');
      return { url: str(r.url), topic: str(r.topic), token: str(r.token) };
    },

    /** The newest APK edith offers on an update channel (contracts/app-updates.md §8), or null when it has none yet (404). */
    async appLatest(channel: UpdateChannel = 'main'): Promise<AppRelease | null> {
      let r: Obj;
      try {
        // main without a query, as before channels (an older server answers it the same).
        r = await t.request<Obj>('GET', channel === 'main' ? '/v1/app/latest' : `/v1/app/latest?channel=${channel}`);
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return null;
        throw e;
      }
      const sha256 = str(r.sha256).toLowerCase();
      const url = str(r.url);
      // Only a well-formed answer is usable: the download is checked against this sha256.
      if (!/^[0-9a-f]{64}$/.test(sha256) || !url.startsWith('/v1/app/apk/')) throw new ApiError(502, 'edith sent a malformed app release');
      return {
        versionName: str(r.versionName),
        versionCode: num(r.versionCode),
        sha: str(r.sha),
        built_at: num(r.built_at),
        runtimeVersion: str(r.runtimeVersion),
        size: num(r.size),
        sha256,
        cert_sha256: str(r.cert_sha256),
        notes: str(r.notes),
        release_notes: releaseNotes(r.release_notes),
        url,
      };
    },

    async commands(): Promise<Command[]> {
      const r = await t.request<Obj>('GET', '/v1/commands');
      return (Array.isArray(r.commands) ? r.commands : []).map((c: Obj) => ({
        name: str(c.name),
        description: str(c.description),
        usage: str(c.usage),
        help: str(c.help),
      }));
    },

    /** Run a command; later replies arrive as command.reply with the returned `ref`. */
    async run(name: string, args = ''): Promise<{ ref: string; replies: Reply[] }> {
      const r = await t.request<Obj>('POST', `/v1/commands/${seg(name)}`, args ? { args } : {});
      return { ref: str(r.ref), replies: replies(r.replies) };
    },
  };
}

export type Api = ReturnType<typeof createApi>;
