const memory = new Map();
export function mountInstances(page, roots, resolve, lang) {
  const release = [];
  function dispose() {
    for (const stop of release.splice(0).reverse()) stop?.();
  }
  try {
    for (const root of roots) {
      const { figure, instance, config } = root.dataset;
      const key = JSON.stringify([page, figure, instance, config]);
      const state = memory.get(key) ?? {};
      memory.set(key, state);
      if (memory.size > 128) memory.delete(memory.keys().next().value);
      const init = resolve(figure);
      if (!init) throw Error("Missing figure implementation: " + figure);
      release.push(init(root, state, lang));
    }
  } catch (error) {
    dispose();
    throw error;
  }
  return dispose;
}
