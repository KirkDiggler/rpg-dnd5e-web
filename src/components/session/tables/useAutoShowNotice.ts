import { type Dispatch, type SetStateAction, useCallback, useRef } from 'react';
import { isConnectionError, tableRefusalSentence } from './tableRefusal';

/** What the player reads while the auto-Show is being tried again. */
export const SHOW_RETRY_NOTICE =
  'The table could not be reached. Trying again.';

/**
 * The auto-Show's failure notice. A dropped connection reads as one, a real
 * refusal as its sentence; when a Show settles, its own notice goes and a
 * notice from anything else is left alone.
 */
export function useAutoShowNotice(
  setNotice: Dispatch<SetStateAction<string | null>>
) {
  const mine = useRef<string | null>(null);
  const onFailed = useCallback(
    (error: unknown) => {
      const sentence = isConnectionError(error)
        ? SHOW_RETRY_NOTICE
        : tableRefusalSentence(error);
      mine.current = sentence;
      setNotice(sentence);
    },
    [setNotice]
  );
  const onSettled = useCallback(() => {
    const own = mine.current;
    mine.current = null;
    if (own) setNotice((now) => (now === own ? null : now));
  }, [setNotice]);
  return { onFailed, onSettled };
}
