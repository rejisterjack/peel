import { trackEvent } from "@/lib/telemetry";
import { toolMetadata } from "@/tools/metadata";
import { loadTool } from "@/tools/lazy-registry";

interface ActiveTool {
  config: Record<string, unknown>;
  activatedAt: number;
  cleanup: () => void;
}

export class ToolRunner {
  private activeMap = new Map<string, ActiveTool>();
  private ctx: { onInvalidated: (cb: () => void) => void };

  constructor(ctx: { onInvalidated: (cb: () => void) => void }) {
    this.ctx = ctx;
  }

  async activate(
    toolId: string,
    config?: Record<string, unknown>,
  ): Promise<void> {
    if (this.activeMap.has(toolId)) {
      this.deactivate(toolId);
    }

    const meta = toolMetadata[toolId];
    if (!meta) {
      console.warn(`[Peel] Unknown tool: ${toolId}`);
      return;
    }

    try {
      const definition = await loadTool(toolId);
      if (!definition) {
        console.warn(`[Peel] Failed to load tool: ${toolId}`);
        return;
      }

      const cleanup = definition.run(this.ctx, config);
      this.activeMap.set(toolId, {
        cleanup,
        config: config ?? {},
        activatedAt: Date.now(),
      });

      // Dispatch a CustomEvent so in-page observers (e.g. session-replay)
      // can record tool activations without coupling to the runner. The
      // session-replay tool listens for 'fdh-tool-activated' / 'fdh-tool-
      // deactivated'; without these events being dispatched, recording
      // captured zero tool activity.
      document.dispatchEvent(
        new CustomEvent("fdh-tool-activated", {
          detail: { toolId, toolName: meta.name },
        }),
      );
      void trackEvent("tool_activated", { tool: toolId });

      browser.runtime
        .sendMessage({
          type: "CONTENT_TOOL_RESULT",
          toolId,
          data: { activated: true },
        })
        .catch(() => {});
    } catch (error) {
      console.error(`[Peel] Tool activation error: ${toolId}`, error);
      browser.runtime
        .sendMessage({
          type: "CONTENT_TOOL_ERROR",
          toolId,
          error: error instanceof Error ? error.message : String(error),
        })
        .catch(() => {});
    }
  }

  deactivate(toolId: string): void {
    const active = this.activeMap.get(toolId);
    if (active) {
      try {
        active.cleanup();
      } catch (error) {
        console.error(`[Peel] Tool cleanup error: ${toolId}`, error);
      }
      this.activeMap.delete(toolId);
      const meta = toolMetadata[toolId];
      document.dispatchEvent(
        new CustomEvent("fdh-tool-deactivated", {
          detail: { toolId, toolName: meta?.name ?? toolId },
        }),
      );
    }
  }

  deactivateAll(): void {
    for (const toolId of this.activeMap.keys()) {
      this.deactivate(toolId);
    }
  }

  isActive(toolId: string): boolean {
    return this.activeMap.has(toolId);
  }

  getStates() {
    return Object.fromEntries(
      Array.from(this.activeMap, ([toolId, { config, activatedAt }]) => [
        toolId,
        { toolId, active: true, config, activatedAt },
      ]),
    );
  }

  getActiveToolIds(): string[] {
    return Array.from(this.activeMap.keys());
  }
}
