// Quick tools (Arpit, 21 Dec: "show me tools which I can utilise like reminders, research"): the
// things EDITH can already do on the server, each a card on Home and in the drawer. A card opens the
// chat with the request started in the message box, for Arpit to finish (or just send).
// The prompts end where Arpit's own words go: "Remind me to " is finished with what and when.

import type { FeatureModule, Tool } from '../../core/feature';

export const QUICK_TOOLS: readonly Tool[] = [
  { title: 'Reminders', icon: 'alarm', detail: 'Set one in plain words', prompt: 'Remind me to ' },
  { title: 'Research', icon: 'book-search-outline', detail: 'Dig into a topic, with sources', prompt: 'Research this and give me a short report with sources: ' },
  { title: 'Email', icon: 'email-outline', detail: 'Catch up on what matters', prompt: 'Check my email and tell me what needs my attention.' },
  { title: 'Calendar', icon: 'calendar-month-outline', detail: "See what's coming up", prompt: "What's on my calendar today and tomorrow?" },
  { title: 'Write', icon: 'pencil-outline', detail: 'Draft a message or post', prompt: 'Help me write ' },
  { title: 'Server', icon: 'server-outline', detail: 'Health, disk and services', prompt: 'How is the server doing? Check disk, memory and the EDITH services.' },
];

const quickTools: FeatureModule = { id: 'quick-tools', tools: [...QUICK_TOOLS] };

export default quickTools;
