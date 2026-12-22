// The enabled features, in tab order. Adding or removing a feature is one line here.
// The shell adds its own Tools (the grid of features' `tool` tiles) and Settings tabs after these.

import type { FeatureModule } from '../core/feature';
import appearance from './appearance';
import appUpdate from './app-update';
import approvals from './approvals';
import backup from './backup';
import claudeAccounts from './claude-accounts';
import commands from './commands';
import liveSession from './live-session';
import liveStatus from './live-status';
import notifications from './notifications';
import push from './push';
import quickTools from './quick-tools';
import sessions from './sessions';
import wakeword from './wakeword';
import widgets from './widgets';

export const features: FeatureModule[] = [
  sessions, // Home first: the app opens on it; then Conversations
  liveSession,
  quickTools, // Reminders, Research, Email…: cards on Home that start the chat
  approvals,
  backup, // the backup AI's pill while Claude is at its limit
  commands,
  appUpdate,
  appearance, // Settings → Background
  claudeAccounts,
  liveStatus,
  notifications,
  push, // Phase 5: pushes with the app closed (ntfy)
  // Phase 3: voice, assistant, widget
  widgets, // the home-screen EDITH bar and last-message widget
  wakeword, // Phase 4: training and settings now; the detector later
];
