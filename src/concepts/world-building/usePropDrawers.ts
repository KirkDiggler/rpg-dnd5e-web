import { useCallback, useState } from 'react';

type Drawer = { name: string; refs: string[] };
type Library = { drawers: Drawer[]; searches: string[] };
const key = 'studio.prop-library.v1';
const empty = (): Library => ({
  drawers: [{ name: 'Courtyard', refs: [] }],
  searches: [],
});
function load(): Library {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return empty();
    const lib = JSON.parse(raw) as Library;
    if (
      Array.isArray(lib.drawers) &&
      lib.drawers.length &&
      lib.drawers.every(
        (d) =>
          typeof d.name === 'string' &&
          Array.isArray(d.refs) &&
          d.refs.every((r) => typeof r === 'string')
      ) &&
      Array.isArray(lib.searches) &&
      lib.searches.every((q) => typeof q === 'string')
    )
      return lib;
  } catch {
    /* A private browser can still use an in-memory palette. */
  }
  return empty();
}
export function usePropDrawers() {
  const [library, setLibrary] = useState(load);
  const [name, setName] = useState(library.drawers[0]!.name);
  const [only, setOnly] = useState(false);
  const [notice, setNotice] = useState('');
  const drawer = library.drawers.find((d) => d.name === name)!;
  const store = useCallback((next: Library) => {
    setLibrary(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setNotice('');
    } catch {
      setNotice(
        'Browser storage unavailable; this palette lasts until you close Studio.'
      );
    }
  }, []);
  const toggle = useCallback(
    (ref: string) =>
      store({
        ...library,
        drawers: library.drawers.map((d) =>
          d !== drawer
            ? d
            : {
                ...d,
                refs: d.refs.includes(ref)
                  ? d.refs.filter((r) => r !== ref)
                  : [...d.refs, ref],
              }
        ),
      }),
    [library, drawer, store]
  );
  const create = (value: string) => {
    const n = value.trim();
    if (!n) return;
    if (!library.drawers.some((d) => d.name === n))
      store({
        ...library,
        drawers: [...library.drawers, { name: n, refs: [] }],
      });
    setName(n);
    setOnly(false);
  };
  const saveSearch = (value: string) => {
    const q = value.trim();
    if (q && !library.searches.includes(q))
      store({ ...library, searches: [...library.searches, q] });
  };
  const removeSearch = (q: string) =>
    store({ ...library, searches: library.searches.filter((s) => s !== q) });
  return {
    library,
    drawer,
    only,
    setOnly,
    setName,
    create,
    saveSearch,
    removeSearch,
    toggle,
    notice,
  };
}
