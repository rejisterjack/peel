import { createElement, useState } from "react";
import { createRoot } from "react-dom/client";

const label = { name: "value" };

function Value({ count }: { count: number; label: typeof label }) {
  return createElement("output", null, count);
}

function Counter() {
  const [count, update] = useState(0);
  return createElement(
    "main",
    null,
    createElement(
      "button",
      { onClick: () => update((value) => value + 1) },
      "Increment",
    ),
    createElement(Value, { count, label }),
  );
}

createRoot(globalThis.document.getElementById("root")!).render(
  createElement(Counter),
);
