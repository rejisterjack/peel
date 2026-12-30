import { useEffect } from "react";
import { readToolState } from "@/lib/host-permissions";
import { useConnectionStore } from "@/stores/use-connection-store";
import { useToolsStore } from "@/stores/use-tools-store";

export function useTabTools(tabId?: number, documentKey?: unknown) {
  useEffect(() => {
    const connection = useConnectionStore.getState();
    connection.setTabId(tabId ?? null);
    connection.setContentScriptReady(false);
    useToolsStore.setState({ activeTools: {}, lastPermissionError: null });
    if (!tabId) return;
    let generation = 0;
    const refresh = async () => {
      const request = ++generation;
      const state = await readToolState(tabId);
      if (request !== generation) return;
      connection.setContentScriptReady(!!state);
      useToolsStore.setState({ activeTools: state?.states ?? {} });
    };
    const onMessage = (message: { type: string; tabId?: number }) => {
      if (message.type === "BG_TOOL_STATE_CHANGED" && message.tabId === tabId)
        void refresh();
    };
    browser.runtime.onMessage.addListener(onMessage);
    void refresh();
    return () => {
      generation++;
      browser.runtime.onMessage.removeListener(onMessage);
    };
  }, [tabId, documentKey]);
}
