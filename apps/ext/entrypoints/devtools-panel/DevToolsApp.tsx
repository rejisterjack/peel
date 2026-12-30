import { useEffect } from "react";
import { DashboardView } from "@/components/panels/dashboard-view";
import { CategoryView } from "@/components/panels/category-view";
import { ToolDetailPanel } from "@/components/panels/tool-detail-panel";
import { SettingsPanel } from "@/components/panels/settings-panel";
import { AIChatPanel } from "@/components/panels/ai-chat-panel";
import { ReactProfilerPanel } from "@/components/panels/react-profiler-panel";
import { CommandPalette } from "@/components/command-palette/command-palette";
import { OnboardingOverlay } from "@/components/onboarding/onboarding-overlay";
import { DevToolsShell } from "@/components/layout/devtools-shell";
import { useUIStore } from "@/stores/use-ui-store";
import { useSettingsStore } from "@/stores/use-settings-store";
import { useTabTools } from "@/hooks/use-tab-tools";
import { useCommandPalette } from "@/hooks/use-command-palette";

function ViewRouter({ profilerTabId }: { profilerTabId: number | null }) {
  const currentView = useUIStore((s) => s.currentView);

  switch (currentView) {
    case "dashboard":
      return <DashboardView />;
    case "category":
      return <CategoryView />;
    case "tool-detail":
      return <ToolDetailPanel />;
    case "settings":
      return <SettingsPanel />;
    case "ai-chat":
      return <AIChatPanel />;
    case "react-profiler":
      return <ReactProfilerPanel tabId={profilerTabId} />;
    default:
      return <DashboardView />;
  }
}

function DevToolsApp() {
  const theme = useSettingsStore((s) => s.theme);
  const profilerTabId = browser.devtools.inspectedWindow.tabId;
  useTabTools(profilerTabId);

  useEffect(() => {
    const resolved =
      theme === "system"
        ? window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light"
        : theme;
    document.documentElement.classList.toggle("dark", resolved === "dark");
  }, [theme]);

  useCommandPalette();

  return (
    <DevToolsShell>
      <ViewRouter profilerTabId={profilerTabId} />
      <CommandPalette />
      <OnboardingOverlay />
    </DevToolsShell>
  );
}

export default DevToolsApp;
