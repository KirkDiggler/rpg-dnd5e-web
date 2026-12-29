import {
  RollHistoryContext,
  type RollAction,
} from '@/components/ui/dice/RollHistoryContext';
import { useState, type ReactNode } from 'react';
import { recentEventIdentity } from './recentEventIdentity';
import type { CombatExperienceStoryExchange } from './types';

import { releasedVerdict } from './releasedVerdict';

// A Story row can outlive its tray (for example after resuming). Only link
// rows that are both released to this viewer and available for inspection.
export function RollHistoryProvider({
  story,
  experiences,
  children,
}: {
  story: readonly CombatExperienceStoryExchange[];
  experiences: ReadonlyMap<string, string>;
  children: ReactNode;
}) {
  const [available, publish] = useState<ReadonlySet<string>>(() => new Set());
  const [selection, select] = useState<{ experienceId: string }>();
  const links = new Map<string, () => void>();
  const actions = new Map<string, RollAction>();
  for (const entry of story) {
    const experienceId = experiences.get(entry.id);
    if (
      experienceId === undefined ||
      !available.has(experienceId) ||
      !entry.act ||
      !entry.describeContext
    )
      continue;
    links.set(entry.id, () => select({ experienceId }));
    const Icon = recentEventIdentity(entry.act, entry.describeContext).icon;
    const color =
      entry.tone === 'danger'
        ? '#e8a29a'
        : entry.tone === 'success'
          ? '#9bd0b6'
          : '#b1c6d4';
    actions.set(experienceId, {
      order: actions.size,
      verdict: releasedVerdict(entry.act),
      icon: <Icon size={16} color={color} aria-hidden />,
      detail: [entry.headline, entry.detail, entry.rollBreakdown]
        .filter(Boolean)
        .join('\n'),
    });
  }
  return (
    <RollHistoryContext.Provider value={{ links, actions, selection, publish }}>
      {children}
    </RollHistoryContext.Provider>
  );
}
