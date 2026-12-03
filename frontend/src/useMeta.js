import { useEffect, useState } from 'react';
import { api } from './api.js';

let cached = null;

/* Server-owned vocabularies (toy categories, statuses, roles, platforms,
 * shipping methods). Cached for the tab so each form does not refetch. */
export function useMeta() {
  const [meta, setMeta] = useState(cached);
  useEffect(() => {
    if (cached) { setMeta(cached); return undefined; }
    let alive = true;
    api('/meta').then((m) => { cached = m; if (alive) setMeta(m); }).catch(() => { if (alive) setMeta({}); });
    return () => { alive = false; };
  }, []);
  return meta;
}
