// Pure capabilities: a panel can select the fallback before loading Rapier.
export const kinds = [4, 6, 8, 10, 12, 20] as const;
export type Sides = (typeof kinds)[number];
export const maxDice = 4;
export const handfulLimit = (cubes: boolean) => (cubes ? 5 : maxDice);
export function supportedPool(sides: number, count: number) {
  return count > 0 && count <= handfulLimit(sides === 6)
    ? kinds.find((n) => n === sides)
    : undefined;
}
