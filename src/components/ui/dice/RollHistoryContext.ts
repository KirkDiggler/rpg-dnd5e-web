import { createContext } from 'react';

export interface RollVerdict {
  passed: boolean;
  label: string;
  target?: string;
}
export interface RollAction {
  order: number;
  icon: React.ReactNode;
  detail: string;
  verdict?: RollVerdict;
}

// The composition that knows both identities links a released Story row to
// an experience. Neither reader has to interpret the other's opaque keys.
export const RollHistoryContext = createContext<{
  links: ReadonlyMap<string, () => void>;
  actions?: ReadonlyMap<string, RollAction>;
  selection?: { experienceId: string };
  publish?: (available: ReadonlySet<string>) => void;
} | null>(null);
