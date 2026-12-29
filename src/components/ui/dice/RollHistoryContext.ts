import { createContext } from 'react';

// The composition that knows both identities links a released Story row to
// an experience. Neither reader has to interpret the other's opaque keys.
export const RollHistoryContext = createContext<{
  links: ReadonlyMap<string, () => void>;
  actions?: ReadonlyMap<
    string,
    { order: number; icon: React.ReactNode; detail: string }
  >;
  selection?: { experienceId: string };
  publish?: (available: ReadonlySet<string>) => void;
} | null>(null);
