import { useLayoutEffect, useRef, type PropsWithChildren } from 'react';
import type { Group } from 'three';
import { frameAppearance } from './appearanceFrame';

/** Mount inside Suspense so the skinned body is present before measuring. */
export function AppearanceFrame({ children }: PropsWithChildren) {
  const group = useRef<Group>(null);
  useLayoutEffect(() => {
    if (group.current) frameAppearance(group.current);
  }, []);
  return <group ref={group}>{children}</group>;
}
