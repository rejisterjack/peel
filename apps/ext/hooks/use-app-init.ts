import { useEffect } from "react";
import { useSettingsStore } from "@/stores/use-settings-store";
import { useActiveTab } from "@/hooks/use-active-tab";
import { useTabTools } from "./use-tab-tools";

export function useAppInit() {
  const theme = useSettingsStore((s) => s.theme);
  const activeTab = useActiveTab();
  useTabTools(activeTab?.id, activeTab);

  // Theme setup
  useEffect(() => {
    const resolved =
      theme === "system"
        ? window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light"
        : theme;
    document.documentElement.classList.toggle("dark", resolved === "dark");
  }, [theme]);
}
