// Tab visibility changes can start a refresh before the previous one settles.
export function latestRefresh<T>(load: () => Promise<T>, apply: (data: T | null) => void) {
  let generation = 0;
  return async () => {
    const request = ++generation;
    let data: T | null;
    try {
      data = await load();
    } catch {
      data = null;
    }
    if (request === generation) apply(data);
  };
}
