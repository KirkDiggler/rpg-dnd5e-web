import { type Dispatch, type SetStateAction, useCallback, useRef } from 'react';
import { tableRefusalSentence } from './tableRefusal';

/**
 * A Turn's failure notice. A Turn that timed out may still have gone through,
 * so when my TURNED step for the cup arrives its own notice goes, and a
 * notice from any other move is left alone.
 */
export function useTurnNotice(
  setNotice: Dispatch<SetStateAction<string | null>>
) {
  const mine = useRef<string | null>(null);
  const onFailed = useCallback(
    (error: unknown) => {
      const sentence = tableRefusalSentence(error);
      mine.current = sentence;
      setNotice(sentence);
    },
    [setNotice]
  );
  const onTurned = useCallback(() => {
    const own = mine.current;
    mine.current = null;
    if (own) setNotice((now) => (now === own ? null : now));
  }, [setNotice]);
  return { onFailed, onTurned };
}
