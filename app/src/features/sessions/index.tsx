// Sessions: Home (the app opens here: a greeting, New chat and Talk, the tools and quick asks),
// Conversations (all of them, searchable; switch, rename or start a new one) and the drawer's recent
// conversations. Each opens the live chat through the shell (app.open) once one is picked or started.

import type { EventBus } from '../../core/events';
import { localEvent } from '../../core/events';
import type { FeatureModule } from '../../core/feature';
import { toast } from '../../ui/toast';
import { DrawerRecent } from './DrawerRecent';
import { HomeScreen, type HomeActions } from './HomeScreen';
import { createSessionsModel, type SessionsModel } from './model';
import { SessionsScreen } from './SessionsScreen';

let model: SessionsModel | null = null;
let actions: HomeActions | null = null;

/** What Home and Conversations ask of the shell: the chat (ready to type), or the full list. */
export function createHomeActions(bus: EventBus): HomeActions {
  return {
    openChat(type = false) {
      bus.publish(localEvent('app.open', { screen: 'live' }));
      // The chat's own link action: its box focused once it's drawn (not guarded: no mic or camera).
      if (type) bus.publish(localEvent('app.link', { screen: 'live', action: 'type', trusted: false }));
    },
    talk() {
      bus.publish(localEvent('app.open', { screen: 'live' }));
      // Our own button, so the guarded listen action is allowed (an outside link's is not).
      bus.publish(localEvent('app.link', { screen: 'live', action: 'listen', trusted: true }));
    },
    openAll() {
      bus.publish(localEvent('app.open', { screen: 'sessions' }));
    },
    openTools() {
      bus.publish(localEvent('app.open', { screen: 'tools' }));
    },
  };
}

function Home() {
  return model && actions ? <HomeScreen model={model} actions={actions} /> : null;
}

function Recent() {
  return model && actions ? <DrawerRecent model={model} actions={actions} /> : null;
}

function All() {
  return model ? <SessionsScreen model={model} openChat={actions ? () => actions?.openChat() : undefined} /> : null;
}

const sessions: FeatureModule = {
  id: 'sessions',
  screens: [
    { name: 'home', clearHeader: true, title: 'Home', component: Home, tab: true, icon: 'home-outline' },
    { name: 'sessions', title: 'Conversations', component: All, tab: true, icon: 'history' },
  ],
  panels: [{ slot: 'drawer', component: Recent }],
  setup: ({ bus, api }) => {
    const m = createSessionsModel(bus, api, toast);
    const a = createHomeActions(bus);
    model = m;
    actions = a;
    return () => {
      m.dispose();
      if (model === m) model = null;
      if (actions === a) actions = null;
    };
  },
};

export default sessions;
