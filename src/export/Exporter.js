export default class Exporter {
  #job;
  cancel() {
    if (this.#job) {
      this.#job.worker.terminate();
      this.#job.reject(new DOMException('Export cancelled','AbortError'));
      this.#job = null;
    }
  }
  render(snapshot,format,theme,progress) {
    this.cancel();
    return new Promise((resolve,reject) => {
      const worker = new Worker(new URL('./render.worker.js',import.meta.url),{type:'module'});
      this.#job = {worker,reject};
      const finish = (file,error) => {
        if (worker !== this.#job?.worker) return;
        this.#job = null;
        worker.terminate();
        if (error) reject(new Error(error));
        else resolve(file);
      };
      worker.onmessage = ({data}) => {
        if (data.percent != null) progress(data.percent);
        else finish(data.file,data.error);
      };
      worker.onerror = e => finish(null,e.message || 'Could not start the export worker');
      worker.postMessage({snapshot,format,theme});
    });
  }
}
