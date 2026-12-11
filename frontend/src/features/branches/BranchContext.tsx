import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { getBranches } from './branchesApi';
import type { Branch } from './types';

const ACTIVE_BRANCH_STORAGE_KEY = 'ledger_active_branch_id';

interface BranchContextValue {
  branches: Branch[];
  activeBranchId: string;
  activeBranch: Branch | null;
  loading: boolean;
  error: string | null;
  setActiveBranchId: (branchId: string) => void;
  reloadBranches: () => Promise<void>;
  appendBranch: (branch: Branch) => void;
}

const BranchContext = createContext<BranchContextValue | undefined>(undefined);

export function BranchProvider({ children }: { children: ReactNode }) {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [activeBranchId, setActiveBranchIdState] = useState<string>(() => {
    try {
      return localStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const setActiveBranchId = useCallback((branchId: string) => {
    setActiveBranchIdState(branchId);
    try {
      if (branchId) {
        localStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, branchId);
      } else {
        localStorage.removeItem(ACTIVE_BRANCH_STORAGE_KEY);
      }
    } catch {
      // Ignore storage access restrictions
    }
  }, []);

  const reloadBranches = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await getBranches();
      setBranches(list);
      setActiveBranchIdState((current) => {
        if (current && list.some((b) => b.id === current)) {
          return current;
        }
        const fallback = list[0]?.id ?? '';
        try {
          if (fallback) {
            localStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, fallback);
          }
        } catch {
          // Ignore storage error
        }
        return fallback;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load branches.');
    } finally {
      setLoading(false);
    }
  }, []);

  const appendBranch = useCallback(
    (created: Branch) => {
      setBranches((prev) => {
        const next = [...prev.filter((b) => b.id !== created.id), created];
        next.sort((a, b) => a.code.localeCompare(b.code));
        return next;
      });
      setActiveBranchIdState((current) => {
        if (!current) {
          setActiveBranchId(created.id);
          return created.id;
        }
        return current;
      });
    },
    [setActiveBranchId],
  );

  useEffect(() => {
    void reloadBranches();
  }, [reloadBranches]);

  const activeBranch = branches.find((b) => b.id === activeBranchId) ?? null;

  return (
    <BranchContext.Provider
      value={{
        branches,
        activeBranchId,
        activeBranch,
        loading,
        error,
        setActiveBranchId,
        reloadBranches,
        appendBranch,
      }}
    >
      {children}
    </BranchContext.Provider>
  );
}

export function useBranchContext(): BranchContextValue {
  const ctx = useContext(BranchContext);
  if (!ctx) {
    throw new Error('useBranchContext must be used inside a BranchProvider.');
  }
  return ctx;
}
