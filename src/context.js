import { createContext, useContext } from "react";

export const LexisContext = createContext(null);

export function useLexis() {
  return useContext(LexisContext);
}
