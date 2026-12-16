import {releaseProxy, wrap, type Remote} from "comlink";
import type {SolverWorkerApi} from "../workers/solver.worker";
import type {SolverInput} from "../domain/solver";
import type {Solution} from "../types";

interface ActiveSolverWorker {
  worker: Worker;
  api: Remote<SolverWorkerApi>;
  reject: ((error: Error) => void) | null;
}

// Each store owns one lazy worker and at most one pending request.
export function createSolverClient() {
  let activeSolverWorker: ActiveSolverWorker | null = null;

  function getSolverWorker(): ActiveSolverWorker {
    if (activeSolverWorker) return activeSolverWorker;

    const worker = new Worker(new URL("../workers/solver.worker.ts", import.meta.url), {type: "module"});
    const active: ActiveSolverWorker = {worker, api: wrap<SolverWorkerApi>(worker), reject: null};
    worker.onerror = (event) => {
      if (activeSolverWorker === active) {
        cancelSolverWorker(new Error(event.message || "求解线程加载/执行失败。"));
      }
    };
    worker.onmessageerror = () => {
      if (activeSolverWorker === active) {
        cancelSolverWorker(new Error("求解线程返回的数据无法读取。"));
      }
    };
    activeSolverWorker = active;
    return active;
  }

  function solveInWorker(input: SolverInput): Promise<Solution[]> {
    const active = getSolverWorker();
    return new Promise((resolve, reject) => {
      active.reject = reject;
      active.api.solve(input).then(
        (solutions) => {
          if (activeSolverWorker === active) active.reject = null;
          resolve(solutions);
        },
        (error: unknown) => {
          if (activeSolverWorker === active) active.reject = null;
          reject(error instanceof Error ? error : new Error(String(error)));
        },
      );
    });
  }

  function cancelSolverWorker(reason = new Error("求解已取消。")): void {
    const active = activeSolverWorker;
    if (!active) return;
    activeSolverWorker = null;
    active.api[releaseProxy]();
    active.worker.terminate();
    active.reject?.(reason);
  }

  return {solve: solveInWorker, cancel: cancelSolverWorker};
}
