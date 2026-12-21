// Home, the drawer's conversations and Conversations: the greeting by IST time, day groups, search;
// Home's New chat, tools, quick asks, Talk and Ask bar; the drawer's rows switch and open the chat;
// Conversations groups, filters and opens the chat once a switch is accepted.

import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

import type { Session } from '../../../core/api';
import { fakeContext, flush } from '../../../testing/fakes';
import { ToolsContext, type Tool } from '../../../core/feature';
import { DrawerRecent } from '../DrawerRecent';
import { filterSessions, greeting, groupByDay, homeTools, recent, sessionName } from '../home';
import { HomeScreen, type HomeActions } from '../HomeScreen';
import { createHomeActions } from '../index';
import { createSessionsModel } from '../model';
import { SessionsScreen } from '../SessionsScreen';

jest.mock('../../../ui/toast', () => ({ toast: jest.fn() }));
jest.setTimeout(30_000);

// 21 Dec 2026, 21:00 IST = 15:30 UTC.
const NOW = Date.UTC(2026, 11, 21, 15, 30) / 1000;
const HOUR = 3600;
const s = (id: string, title: string | null, hoursAgo: number, current = false): Session => ({ session_id: id, title, updated: NOW - hoursAgo * HOUR, current });

describe('greeting (IST)', () => {
  it.each([
    [Date.UTC(2026, 11, 21, 0, 0) / 1000, 'Good morning'], // 05:30 IST
    [Date.UTC(2026, 11, 21, 6, 29) / 1000, 'Good morning'], // 11:59 IST
    [Date.UTC(2026, 11, 21, 6, 30) / 1000, 'Good afternoon'], // 12:00 IST
    [Date.UTC(2026, 11, 21, 11, 30) / 1000, 'Good evening'], // 17:00 IST
    [Date.UTC(2026, 11, 20, 22, 0) / 1000, 'Good evening'], // 03:30 IST
  ])('%s → %s', (ts, words) => expect(greeting(ts)).toBe(words));
});

describe('conversations by day', () => {
  it('groups by the IST calendar day, newest first, leaving out empty groups', () => {
    const list = [s('old', 'Old one', 24 * 30), s('a', 'Today early', 20), s('b', 'Yesterday', 22), s('c', 'Now', 0.1), s('d', 'Last week', 24 * 5)];
    // 21:00 IST now: 20 h ago is 01:00 IST today; 22 h ago is 23:00 IST yesterday.
    expect(groupByDay(list, NOW).map((g) => [g.title, g.data.map((x) => x.session_id)])).toEqual([
      ['Today', ['c', 'a']],
      ['Yesterday', ['b']],
      ['Previous 7 days', ['d']],
      ['Older', ['old']],
    ]);
    expect(groupByDay([], NOW)).toEqual([]);
  });

  it('searches every word, any case, untitled ones by their id', () => {
    const list = [s('1a2b3c4d5e', null, 1), s('x', 'YouTube automation plan', 2), s('y', 'Cracker deploy', 3)];
    expect(filterSessions(list, '').map((x) => x.session_id)).toEqual(['1a2b3c4d5e', 'x', 'y']);
    expect(filterSessions(list, 'plan youtube').map((x) => x.session_id)).toEqual(['x']);
    expect(filterSessions(list, 'untitled 1a2b').map((x) => x.session_id)).toEqual(['1a2b3c4d5e']);
    expect(filterSessions(list, 'nothing')).toEqual([]);
    expect(sessionName(list[0]!)).toBe('Untitled · 1a2b3c4d');
    expect(recent(list, 2).map((x) => x.session_id)).toEqual(['1a2b3c4d5e', 'x']);
  });
});

function setup(list: Session[]) {
  const ctx = fakeContext();
  ctx.transport.on('GET /v1/sessions', { sessions: list });
  const model = createSessionsModel(ctx.bus, ctx.api, () => {});
  return { ctx, model };
}

const labelled = (r: ReactTestRenderer, label: string) => r.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0]!;
const texts = (r: ReactTestRenderer) => r.root.findAllByType(Text).map((t) => [t.props.children].flat().join(''));

const TOOLS: Tool[] = [
  { title: 'Commands', icon: 'console-line', detail: 'Slash commands and skills', screen: 'commands' },
  { title: 'Reminders', icon: 'alarm', detail: 'Set one in plain words', prompt: 'Remind me to ' },
  { title: 'Research', icon: 'book-search-outline', detail: 'Dig into a topic, with sources', prompt: 'Research: ' },
];

describe('Home', () => {
  async function mount(list: Session[]) {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const { ctx, model } = setup(list);
    await model.refresh();
    const actions: HomeActions & { calls: string[] } = {
      calls: [],
      openChat: (type) => actions.calls.push(type ? 'chat:type' : 'chat'),
      talk: () => actions.calls.push('talk'),
      openAll: () => actions.calls.push('all'),
      openTools: () => actions.calls.push('tools'),
    };
    const used: string[] = [];
    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(
        <ToolsContext.Provider value={{ tools: TOOLS, use: (t) => used.push(t.title) }}>
          <HomeScreen model={model} actions={actions} />
        </ToolsContext.Provider>,
      );
    });
    return { ctx, model, r, actions, used };
  }

  it('greets Arpit and shows New chat, the tools and quick asks, but no conversations', async () => {
    const { r } = await mount([s('a', 'Cracker deploy', 1, true), s('b', 'IPO allotment', 30)]);
    const shown = texts(r);
    expect(shown.some((t) => /^Good (morning|afternoon|evening), Arpit$/.test(t))).toBe(true);
    expect(shown).toEqual(expect.arrayContaining(['How can I help you today?', 'New chat', 'Tools', 'Reminders', 'Research', 'Commands', 'Quick asks', 'Plan my day', 'Ask EDITH anything…']));
    expect(shown).not.toContain('Cracker deploy');
    expect(shown).not.toContain('Continue');
    // The chat's tools (a prompt) come before the screen tools.
    expect(shown.indexOf('Reminders')).toBeLessThan(shown.indexOf('Commands'));
  });

  it('New chat starts one and opens the chat ready to type; a busy EDITH keeps Home', async () => {
    const { ctx, r, actions } = await mount([]);
    ctx.transport.on('POST /v1/sessions/new', { result: 'busy' });
    await act(async () => labelled(r, 'New chat').props.onPress());
    await act(flush);
    expect(actions.calls).toEqual([]);
    ctx.transport.on('POST /v1/sessions/new', { result: 'ok' });
    await act(async () => labelled(r, 'New chat').props.onPress());
    await act(flush);
    expect(actions.calls).toEqual(['chat:type']);
  });

  it('a tool card and a quick ask use the tool; Talk, the Ask bar and See all do their thing', async () => {
    const { r, actions, used } = await mount([]);
    await act(async () => labelled(r, 'Reminders: Set one in plain words').props.onPress());
    await act(async () => labelled(r, 'Plan my day').props.onPress());
    expect(used).toEqual(['Reminders', 'Plan my day']);
    await act(async () => labelled(r, 'Ask EDITH anything').props.onPress());
    await act(async () => r.root.findAll((n) => n.props.accessibilityLabel === 'Talk to EDITH' && typeof n.props.onPress === 'function')[0]!.props.onPress());
    await act(async () => labelled(r, 'See all tools').props.onPress());
    expect(actions.calls).toEqual(['chat:type', 'talk', 'tools']);
  });

  it('homeTools puts the prompt tools first and keeps a few', () => {
    expect(homeTools(TOOLS, 2).map((t) => t.title)).toEqual(['Reminders', 'Research']);
    expect(homeTools(TOOLS, 9).map((t) => t.title)).toEqual(['Reminders', 'Research', 'Commands']);
  });

  it('opening the chat goes through the shell (app.open); Talk asks it to listen', () => {
    const { ctx } = setup([]);
    const seen: string[] = [];
    ctx.bus.on('app.open', (e) => seen.push(`open:${String(e.data.screen)}`), 'test');
    ctx.bus.on('app.link', (e) => seen.push(`link:${String(e.data.action)}:${String(e.data.trusted)}`), 'test');
    const a = createHomeActions(ctx.bus);
    a.openChat();
    a.openChat(true);
    a.talk();
    a.openAll();
    a.openTools();
    expect(seen).toEqual(['open:live', 'open:live', 'link:type:false', 'open:live', 'link:listen:true', 'open:sessions', 'open:tools']);
  });
});

describe('the drawer\'s recent conversations', () => {
  it('lists the recent ones; the current opens the chat, another switches first; New chat and All conversations', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const { ctx, model } = setup([s('a', 'Cracker deploy', 1, true), s('b', 'IPO allotment', 30)]);
    await model.refresh();
    const calls: string[] = [];
    const actions: HomeActions = { openChat: (t) => calls.push(t ? 'chat:type' : 'chat'), talk: () => {}, openAll: () => calls.push('all'), openTools: () => {} };
    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(<DrawerRecent model={model} actions={actions} />);
    });
    expect(texts(r)).toEqual(expect.arrayContaining(['Recent', 'New chat', 'Cracker deploy', 'IPO allotment', 'Now', 'All conversations']));
    await act(async () => labelled(r, 'Cracker deploy, current conversation').props.onPress());
    ctx.transport.on('POST /v1/sessions/b/resume', { ref: 'app:switch:1' });
    await act(async () => labelled(r, 'IPO allotment, 1d ago').props.onPress());
    await act(flush);
    expect(ctx.transport.calls.some((c) => c.path === '/v1/sessions/b/resume')).toBe(true);
    ctx.transport.on('POST /v1/sessions/new', { result: 'ok' });
    await act(async () => labelled(r, 'New chat').props.onPress());
    await act(flush);
    await act(async () => labelled(r, 'All conversations').props.onPress());
    expect(calls).toEqual(['chat', 'chat', 'chat:type', 'all']);
  });
});

describe('Conversations', () => {
  it('groups by day, filters by the search box and opens the chat after a switch', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const now = Date.now() / 1000;
    const list = [
      { session_id: 'a', title: 'Cracker deploy', updated: now - 60, current: true },
      { session_id: 'b', title: 'IPO allotment', updated: now - 40 * 86400, current: false },
    ];
    const { ctx, model } = setup(list);
    await model.refresh();
    const opened: string[] = [];
    let r!: ReactTestRenderer;
    await act(async () => {
      r = create(<SessionsScreen model={model} openChat={() => opened.push('chat')} />);
    });
    expect(texts(r)).toEqual(expect.arrayContaining(['Today', 'Older', 'Cracker deploy', 'IPO allotment', 'New chat']));
    const search = r.root.find((n) => n.props.accessibilityLabel === 'Search conversations' && n.props.onChangeText);
    await act(async () => search.props.onChangeText('ipo'));
    expect(texts(r)).not.toContain('Cracker deploy');
    expect(texts(r)).toContain('IPO allotment');
    ctx.transport.on('POST /v1/sessions/b/resume', { ref: 'app:switch:2' });
    const row = r.root.findAll((n) => n.props.accessibilityHint === 'Switch to this conversation' && typeof n.props.onPress === 'function')[0]!;
    await act(async () => row.props.onPress());
    await act(flush);
    expect(opened).toEqual(['chat']);
    await act(async () => search.props.onChangeText('zzz'));
    expect(texts(r)).toContain('No conversations match');
    act(() => r.unmount()); // the list's own timers end with it
  });
});
