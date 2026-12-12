"use client";

import { createContext, useContext } from "react";

/** Labels of the parts a follow-up just added or changed ("World" for the world), lit up for a moment. */
const FreshContext = createContext<ReadonlySet<string>>(new Set());

export const FreshProvider = FreshContext.Provider;

/** " is-fresh" while the part with this label was just added or changed, else "". */
export function useFresh(label: string): string {
  return useContext(FreshContext).has(label) ? " is-fresh" : "";
}
