// Synthetic workload for comparing profiler capture and analysis on one host.
// Timing varies by CPU and load. Only correctness and bundle size are gated.
import { strict as assert } from "node:assert";
import { parseFiberRoot } from "../apps/ext/lib/profiler/fiberParser";
import { snapshotFibers } from "../apps/ext/lib/profiler/snapshot";
import { runAnalysis } from "../packages/profiler-analyzer/src/index";

const nodes: Record<string, unknown>[] = Array.from(
  { length: 100 },
  (_, id) => ({
    tag: 0,
    type: { displayName: "Row" + id },
    memoizedProps: { id },
    actualDuration: 0.12,
  }),
);
const root = { tag: 3, child: nodes[0], actualDuration: 12 };
nodes.forEach((node, index) => {
  node.return = root;
  node.sibling = nodes[index + 1];
});
const capture: number[] = [];
const commits = Array.from({ length: 200 }, (_, i) => {
  nodes[i % nodes.length]!.memoizedProps = { id: i % nodes.length, value: i };
  const start = performance.now();
  const parsed = parseFiberRoot(root);
  const json = JSON.stringify({
    ...parsed,
    rootFiber: null,
    fibers: snapshotFibers(parsed.fibers),
  });
  capture.push(performance.now() - start);
  const restored = JSON.parse(json);
  assert.equal(restored.fibers.length, nodes.length + 1);
  return restored;
});
capture.sort((a, b) => a - b);
const start = performance.now();
const result = runAnalysis(commits);
const analysisMs = performance.now() - start;
assert.equal(result.totalCommits, commits.length);
assert.ok(Number.isFinite(result.performanceScore));
console.log(
  JSON.stringify({
    commits: commits.length,
    components: nodes.length,
    captureP50Ms: capture[99],
    captureP95Ms: capture[189],
    analysisMs,
  }),
);
