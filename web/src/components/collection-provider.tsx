"use client";

import * as React from "react";

import { listCollections } from "@/lib/api";

type CollectionContextValue = {
  collections: string[];
  collection: string;
  setCollection: (name: string) => void;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
};

const CollectionContext = React.createContext<CollectionContextValue | null>(null);
const STORAGE_KEY = "tessera.collection";

function pickCollection(names: string[], current: string): string {
  const stored =
    typeof window !== "undefined" ? window.localStorage.getItem(STORAGE_KEY) : null;
  if (stored && names.includes(stored)) return stored;
  if (names.includes(current)) return current;
  return names[0] ?? current;
}

export function CollectionProvider({ children }: { children: React.ReactNode }) {
  const [collections, setCollections] = React.useState<string[]>([]);
  const [collection, setCollectionState] = React.useState("documents");
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const applyNames = React.useCallback((names: string[]) => {
    setCollections(names);
    setError(null);
    setCollectionState((current) => pickCollection(names, current));
    setLoading(false);
  }, []);

  const refresh = React.useCallback(async () => {
    try {
      const names = await listCollections();
      applyNames(names);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load collections");
      setLoading(false);
    }
  }, [applyNames]);

  React.useEffect(() => {
    let cancelled = false;
    listCollections()
      .then((names) => {
        if (!cancelled) applyNames(names);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Could not load collections");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [applyNames]);

  const setCollection = React.useCallback((name: string) => {
    setCollectionState(name);
    window.localStorage.setItem(STORAGE_KEY, name);
  }, []);

  const value = React.useMemo(
    () => ({ collections, collection, setCollection, loading, error, refresh }),
    [collections, collection, setCollection, loading, error, refresh]
  );

  return <CollectionContext.Provider value={value}>{children}</CollectionContext.Provider>;
}

export function useCollection() {
  const context = React.useContext(CollectionContext);
  if (!context) {
    throw new Error("useCollection must be used within CollectionProvider");
  }
  return context;
}
