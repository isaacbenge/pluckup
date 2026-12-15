export default class ModelFactory {
  #registry = new Map();

  register(type, ModelClass) {
    if (typeof type !== 'string' || !type || typeof ModelClass !== 'function') {
      throw new TypeError('Register a type name and model class');
    }
    if (this.#registry.has(type)) throw new Error(`Already registered: ${type}`);
    this.#registry.set(type, ModelClass);
    return this;
  }

  create(type, json = {}) {
    const ModelClass = this.#registry.get(type);
    if (!ModelClass) throw new Error(`Unrecognized model type: ${type}`);
    return new ModelClass({ ...json, type });
  }
}
