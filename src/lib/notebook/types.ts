// PolySim Live-Editor notebook model (BUILD-SPEC §6.3: "Code + math + live plots + narrative
// in one shareable, embeddable doc"). Code cells run a REPL-style JS kernel with a MATLAB-like
// std-lib (wrapping the existing CAS + linear-algebra engines); outputs include text, values,
// errors, and live plots rendered through the viz engine.

import type { Scene } from "@/lib/viz";

export type CellType = "code" | "markdown";

export interface Cell {
  id: string;
  type: CellType;
  source: string;
}

export interface Notebook {
  title: string;
  cells: Cell[];
}

export type CellOutput =
  | { kind: "text"; text: string }
  | { kind: "value"; text: string }
  | { kind: "error"; text: string }
  | { kind: "plot"; scene: Scene; title?: string; xlabel?: string; ylabel?: string; height?: number };
