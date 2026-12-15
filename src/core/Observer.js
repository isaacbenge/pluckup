export default class Observer {
  #listeners = new Set();

  subscribe(listener) {
    if (typeof listener !== 'function') throw new TypeError('Expected listener');
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  notify(snapshot) {
    for (const listener of [...this.#listeners]) listener(structuredClone(snapshot));
  }
}
