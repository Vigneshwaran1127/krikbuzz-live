import { Worker } from "node:worker_threads";
import type { Outcome } from "../shared/game.js";

// The ordered commentary queue owns one outstanding batch at a time.
export interface CommentaryModel {
  generate(outcomes: Outcome[]): Promise<string[][]>;
  close(): void;
}
export class LocalModel implements CommentaryModel {
  private worker?: Worker;
  private closed = false;
  async generate(outcomes: Outcome[]) {
    if (this.closed) throw Error("Model closed");
    if (!this.worker) {
      const url = new URL(
        import.meta.url.endsWith(".ts") ? "./language.ts" : "./language.js",
        import.meta.url,
      );
      const worker = new Worker(url, { execArgv: [], env: {} });
      worker.on("error", () => {
        /* exit also rejects an outstanding batch */
      });
      worker.once("exit", () => {
        if (this.worker === worker) this.worker = undefined;
      });
      this.worker = worker;
    }
    const worker = this.worker;
    return new Promise<string[][]>((resolve, reject) => {
      function cleanup() {
        clearTimeout(timeout);
        worker.off("exit", failed);
        worker.off("message", received);
      }
      function failed() {
        cleanup();
        reject(Error("Local commentary unavailable"));
      }
      function received(lines: string[][]) {
        cleanup();
        resolve(lines);
      }
      const timeout = setTimeout(() => {
        // The ordered queue can retry immediately, before exit is emitted.
        if (this.worker === worker) this.worker = undefined;
        failed();
        void worker.terminate();
      }, 5000);
      worker.once("exit", failed);
      worker.once("message", received);
      worker.postMessage(outcomes);
    });
  }
  close() {
    this.closed = true;
    void this.worker?.terminate();
  }
}
