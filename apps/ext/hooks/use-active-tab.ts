import { useEffect, useState } from "react";

interface TabInfo {
  id: number;
  url: string;
  title: string;
}

export function useActiveTab() {
  const [tab, setTab] = useState<TabInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      void browser.tabs
        .query({ active: true, currentWindow: true })
        .then(([current]) => {
          if (!cancelled)
            setTab(
              current?.id
                ? {
                    id: current.id,
                    url: current.url ?? "",
                    title: current.title ?? "",
                  }
                : null,
            );
        });
    };
    const onUpdated = (
      _id: number,
      change: { status?: string; url?: string },
    ) => {
      if (change.status === "complete" || change.url) refresh();
    };
    refresh();
    browser.tabs.onActivated.addListener(refresh);
    browser.tabs.onUpdated.addListener(onUpdated);
    return () => {
      cancelled = true;
      browser.tabs.onActivated.removeListener(refresh);
      browser.tabs.onUpdated.removeListener(onUpdated);
    };
  }, []);

  return tab;
}
