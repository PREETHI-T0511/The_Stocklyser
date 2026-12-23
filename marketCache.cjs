function createTtlCache({ now = () => Date.now(), maxEntries = 500 } = {}) {
  const entries = new Map();
  const inFlight = new Map();
  const capacity = Number.isSafeInteger(maxEntries) && maxEntries > 0 ? maxEntries : 500;

  function touch(entry) {
    entry.lastAccessedAt = now();
    return entry;
  }

  function getFreshEntry(key) {
    const entry = entries.get(key);
    if (!entry || now() >= entry.expiresAt) return null;
    return touch(entry);
  }

  function getEntry(key) {
    const entry = entries.get(key);
    return entry ? touch(entry) : null;
  }

  function set(key, value, ttlMs) {
    const storedAt = now();
    const entry = {
      value,
      cachedAt: new Date(storedAt).toISOString(),
      expiresAt: storedAt + ttlMs,
      lastAccessedAt: storedAt,
    };
    entries.set(key, entry);

    while (entries.size > capacity) {
      let oldestKey;
      let oldestAccess = Infinity;
      for (const [candidateKey, candidate] of entries) {
        if (candidate.lastAccessedAt < oldestAccess) {
          oldestKey = candidateKey;
          oldestAccess = candidate.lastAccessedAt;
        }
      }
      entries.delete(oldestKey);
    }

    return entry;
  }

  async function getOrLoad(key, ttlMs, loader) {
    const freshEntry = getFreshEntry(key);
    if (freshEntry) {
      return { value: freshEntry.value, cachedAt: freshEntry.cachedAt, stale: false };
    }

    let pending = inFlight.get(key);
    if (!pending) {
      pending = Promise.resolve().then(loader).then((value) => set(key, value, ttlMs));
      inFlight.set(key, pending);
    }

    try {
      const entry = await pending;
      return { value: entry.value, cachedAt: entry.cachedAt, stale: false };
    } catch (error) {
      const staleEntry = getEntry(key);
      if (staleEntry) {
        return { value: staleEntry.value, cachedAt: staleEntry.cachedAt, stale: true };
      }
      throw error;
    } finally {
      if (inFlight.get(key) === pending) inFlight.delete(key);
    }
  }

  function clear() {
    entries.clear();
    inFlight.clear();
  }

  return { clear, getEntry, getFreshEntry, getOrLoad, set };
}

module.exports = { createTtlCache };
