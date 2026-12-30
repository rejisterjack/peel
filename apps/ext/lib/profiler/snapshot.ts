import type { FiberData } from "@repo/profiler-contract";

/**
 * Chrome ports and profile downloads both use JSON. A linked React tree
 * contains cycles via return pointers, and sending each subtree separately
 * duplicates every descendant. Keep only the pre-order list and parent ids.
 */
export function snapshotFibers(fibers: FiberData[]): FiberData[] {
  return fibers.map((fiber) => ({
    ...fiber,
    parentId: fiber.return?.id ?? null,
    child: null,
    sibling: null,
    return: null,
    type: fiber.type ?? null,
    elementType: fiber.elementType ?? null,
    memoizedState: null,
  }));
}

/** Build links on private copies so the stored recording stays serializable. */
export function treeForSnapshot(fibers: FiberData[]): Map<string, FiberData> {
  const nodes = new Map<string, FiberData>();
  const tails = new Map<string, FiberData>();
  for (const fiber of fibers) {
    // Accept only backward references to distinct nodes, even on file import.
    if (nodes.has(fiber.id)) continue;
    const parent = fiber.parentId ? nodes.get(fiber.parentId) : undefined;
    const node: FiberData = {
      ...fiber,
      child: null,
      sibling: null,
      return: parent ?? null,
    };
    nodes.set(node.id, node);
    if (!parent) continue;
    const tail = tails.get(parent.id);
    if (tail) tail.sibling = node;
    else parent.child = node;
    tails.set(parent.id, node);
  }
  return nodes;
}
