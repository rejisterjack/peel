import { create } from "zustand";
import { toolMetadata } from "@/tools/metadata";
import { useConnectionStore } from "./use-connection-store";

interface ActiveTool {
  toolId: string;
  active: boolean;
  config: Record<string, unknown>;
  activatedAt: number;
  error?: string;
}

interface ToolsState {
  activeTools: Record<string, ActiveTool>;
  toggleTool: (toolId: string) => Promise<void>;
  activateTool: (
    toolId: string,
    config?: Record<string, unknown>,
  ) => Promise<void>;
  deactivateTool: (toolId: string) => void;
  deactivateAll: () => void;
  deactivateCategory: (category: string) => void;
  updateToolConfig: (toolId: string, config: Record<string, unknown>) => void;
  setToolError: (toolId: string, error: string) => void;
  lastPermissionError: string | null;
  clearPermissionError: () => void;
}

async function sendToolMessage(
  type: string,
  toolId?: string,
  config?: Record<string, unknown>,
) {
  const tabId = useConnectionStore.getState().tabId;
  try {
    const response = await browser.runtime.sendMessage({
      type,
      tabId,
      toolId,
      config,
    });
    if (!response?.success)
      throw new Error(response?.error ?? "Peel could not reach the page.");
    return tabId === useConnectionStore.getState().tabId;
  } catch (error) {
    if (tabId === useConnectionStore.getState().tabId) {
      useToolsStore.setState({
        lastPermissionError:
          error instanceof Error ? error.message : String(error),
      });
    }
    return false;
  }
}

// Active tools belong to a single document. Reload state from the content
// runner when opening the popup, switching tabs or receiving a state change.
export const useToolsStore = create<ToolsState>()((set, get) => ({
  activeTools: {},
  lastPermissionError: null,
  clearPermissionError: () => set({ lastPermissionError: null }),

  toggleTool: async (toolId) => {
    const current = get().activeTools[toolId];
    if (current?.active) {
      get().deactivateTool(toolId);
    } else {
      await get().activateTool(toolId);
    }
  },

  activateTool: async (toolId, config = {}) => {
    set({ lastPermissionError: null });
    if (toolId === "responsive-preview") {
      const granted = await browser.permissions
        .request({
          permissions: ["debugger"],
        })
        .catch(() => false);
      if (!granted) {
        set({
          lastPermissionError:
            "Live reflow needs the debugger permission. Showing the size guide.",
        });
      }
    }
    if (!(await sendToolMessage("POPUP_ACTIVATE_TOOL", toolId, config))) return;
    set((state) => ({
      activeTools: {
        ...state.activeTools,
        [toolId]: {
          toolId,
          active: true,
          config,
          activatedAt: Date.now(),
        },
      },
    }));
  },

  deactivateTool: (toolId) => {
    void sendToolMessage("POPUP_DEACTIVATE_TOOL", toolId);
    set((state) => {
      const { [toolId]: _, ...rest } = state.activeTools;
      return { activeTools: rest };
    });
  },

  deactivateAll: () => {
    void sendToolMessage("POPUP_DEACTIVATE_ALL");
    set({ activeTools: {} });
  },

  deactivateCategory: (category) => {
    const toDeactivate = Object.entries(get().activeTools)
      .filter(
        ([, v]) => v.active && toolMetadata[v.toolId]?.category === category,
      )
      .map(([, v]) => v.toolId);
    for (const id of toDeactivate) {
      void sendToolMessage("POPUP_DEACTIVATE_TOOL", id);
    }
    set((state) => {
      const filtered: Record<string, ActiveTool> = {};
      for (const [key, value] of Object.entries(state.activeTools)) {
        if (toolMetadata[key]?.category !== category) {
          filtered[key] = value;
        }
      }
      return { activeTools: filtered };
    });
  },

  updateToolConfig: (toolId, config) => {
    set((state) => {
      const existing = state.activeTools[toolId];
      if (!existing) return state;
      return {
        activeTools: {
          ...state.activeTools,
          [toolId]: {
            ...existing,
            config: { ...existing.config, ...config },
          },
        },
      };
    });
  },

  setToolError: (toolId, error) => {
    set((state) => {
      const existing = state.activeTools[toolId];
      if (!existing) return state;
      return {
        activeTools: {
          ...state.activeTools,
          [toolId]: { ...existing, error },
        },
      };
    });
  },
}));
