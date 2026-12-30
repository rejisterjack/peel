import { useToolsStore } from "@/stores/use-tools-store";

export function useToolToggle() {
  return useToolsStore((s) => s.toggleTool);
}
