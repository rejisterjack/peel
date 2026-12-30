import { describe, expect, it } from "vitest";
import { commitDataSchema } from "@repo/profiler-contract/schema";
import { parseFiberNode, parseFiberRoot } from "@/lib/profiler/fiberParser";
import { snapshotFibers, treeForSnapshot } from "@/lib/profiler/snapshot";

describe("React profiler transport", () => {
  it("preserves parent and sibling order through JSON without duplicating the linked tree", () => {
    const root = { tag: 3, child: {} };
    const first = {
      tag: 5,
      type: "main",
      return: root,
      sibling: {},
      memoizedProps: { meta: { size: 2n } },
    };
    const second = { tag: 5, type: "footer", return: root };
    root.child = first;
    first.sibling = second;
    const parsed = parseFiberRoot(root);
    const snapshot = {
      ...parsed,
      rootFiber: null,
      fibers: snapshotFibers(parsed.fibers),
    };
    const restored = commitDataSchema.parse(
      JSON.parse(JSON.stringify(snapshot)),
    );
    expect(restored.fibers).toHaveLength(3);
    const map = treeForSnapshot(restored.fibers!);
    const [parent, main, footer] = [...map.values()];
    expect(parent.child).toBe(main);
    expect(main.sibling).toBe(footer);
    expect(footer.return).toBe(parent);
    expect(main.memoizedProps.meta).toEqual({ size: "2" });
    expect(() => JSON.stringify(restored)).not.toThrow();
    expect(restored.fibers![0].child).toBeNull();
  });
  it("keeps the same logical id across alternating work-in-progress fibers", () => {
    const previous = { tag: 5, type: "span" };
    const current = { ...previous, alternate: previous };
    expect(parseFiberNode(previous).id).toBe(parseFiberNode(current).id);
  });
  it("does not follow duplicate ids or cyclic parent references in imported data", () => {
    const [node] = snapshotFibers([parseFiberNode({ tag: 3 })]);
    const child = { ...node, id: "second", parentId: node.id };
    const links = treeForSnapshot([
      { ...node, parentId: child.id },
      child,
      child,
    ]);
    expect(links.size).toBe(2);
    expect(links.get(node.id)?.return).toBeNull();
    expect(links.get(node.id)?.child?.sibling).toBeNull();
  });
});
