export default class BaseModel {
  constructor(json = {}, defaults = {}) {
    const type = this.constructor.modelType || defaults.type || 'model';
    this.json = {
      schemaVersion: 1,
      ...structuredClone(defaults),
      ...structuredClone(json),
      id: json.id ?? globalThis.crypto?.randomUUID?.() ?? `${type}_${Date.now()}_${Math.random().toString(36).slice(2)}`,
      type,
    };
  }

  getJson() { return structuredClone(this.json); }

  setJson(json) {
    this.assertRecord(json);
    this.json = structuredClone(json);
  }

  updateJson(patch) {
    this.assertRecord(patch);
    this.json = { ...this.json, ...structuredClone(patch) };
  }

  assertRecord(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new TypeError('Model data must be an object');
    }
  }
}
