export interface DiceAppearance {
  body: string;
  edge: string;
  ink: string;
}

export interface DiePresentation {
  appearance?: DiceAppearance;
  owner?: string;
  reason?: string;
}

export function describeDie(die?: DiePresentation) {
  return [die?.reason, die?.owner].filter(Boolean).join(' · ');
}
