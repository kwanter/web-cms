"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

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

/**
 * Marks the dashboard shell dirty while the serialized form differs from the
 * baseline captured on the first render with `ready` true (pass `ready=false`
 * while an editor is still loading its record), and clears the flag on
 * unmount so the guard never sticks after navigating away.
 */
export function useFormDirty(form: unknown, ready: boolean): void {
  const { setDirty } = useEditorDirty();
  const baselineRef = useRef<string | null>(null);
  const snapshot = JSON.stringify(form);

  useEffect(() => {
    if (!ready) return;
    if (baselineRef.current === null) baselineRef.current = snapshot;
    setDirty(snapshot !== baselineRef.current);
  }, [ready, snapshot, setDirty]);

  useEffect(() => () => setDirty(false), [setDirty]);
}
