"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";

type EditorDirtyValue = {
  isDirty: boolean;
  setDirty: (dirty: boolean) => void;
};

// Default no-op so the editor hook stays usable outside the dashboard layout
// (e.g. public preview routes).
const EditorDirtyContext = createContext<EditorDirtyValue>({
  isDirty: false,
  setDirty: () => {},
});

export function useEditorDirty(): EditorDirtyValue {
  return useContext(EditorDirtyContext);
}

export function EditorDirtyProvider({ children }: { children: React.ReactNode }) {
  const [isDirty, setIsDirty] = useState(false);
  const setDirty = useCallback((dirty: boolean) => setIsDirty(dirty), []);
  return useMemo(
    () => (
      <EditorDirtyContext.Provider value={{ isDirty, setDirty }}>
        {children}
      </EditorDirtyContext.Provider>
    ),
    [children, isDirty, setDirty],
  );
}
