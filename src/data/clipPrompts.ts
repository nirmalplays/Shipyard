// Weekly Clips prompts: one short, easy-to-film idea per week, so people always know what clip to post.
// The prompt changes every Monday (ISO week); everyone sees the same one.
const PROMPTS = [
  'Show your desk setup in 15 seconds',
  'Screen-record the bug that wasted your week',
  'Explain one concept in 30 seconds, no slides',
  'Demo the smallest thing you shipped this week',
  'Your VS Code theme, extensions and one keyboard shortcut',
  'Before and after: a UI you redesigned',
  'Speedrun: build a button in your favourite framework',
  'The one terminal command you use every day',
  'A day in your life as a student dev, in 20 seconds',
  "Show an error message and how you fixed it",
  "Your project's first commit vs today",
  'Rate your own code from a year ago',
];

/** ISO-8601 week number (weeks start on Monday). */
function isoWeek(d: Date) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = Date.UTC(t.getUTCFullYear(), 0, 1);
  return { year: t.getUTCFullYear(), week: Math.ceil(((t.getTime() - yearStart) / 86400000 + 1) / 7) };
}

export function weeklyClipPrompt(now = new Date()) {
  const { year, week } = isoWeek(now);
  return { text: PROMPTS[(year * 53 + week) % PROMPTS.length], week };
}
