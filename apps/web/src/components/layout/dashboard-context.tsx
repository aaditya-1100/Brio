"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { ApiError, api } from "@/lib/api";
import type { Project, User, Workspace } from "@/lib/types";

interface DashboardContextValue {
  user: User | null;
  workspaces: Workspace[];
  projectsByWorkspace: Record<string, Project[]>;
  loading: boolean;
  refreshWorkspaces: () => Promise<void>;
  refreshUser: () => Promise<void>;
  loadProjects: (workspaceId: string, force?: boolean) => Promise<Project[]>;
  invalidateProjects: (workspaceId: string) => void;
}

const DashboardContext = createContext<DashboardContextValue>({
  user: null,
  workspaces: [],
  projectsByWorkspace: {},
  loading: true,
  refreshWorkspaces: async () => {},
  refreshUser: async () => {},
  loadProjects: async () => [],
  invalidateProjects: () => {},
});

export function DashboardProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [projectsByWorkspace, setProjectsByWorkspace] = useState<
    Record<string, Project[]>
  >({});
  const projectsCacheRef = useRef<Record<string, Project[]>>({});
  const [loading, setLoading] = useState(true);

  const refreshWorkspaces = useCallback(async () => {
    const ws = await api.getWorkspaces();
    setWorkspaces(ws);
  }, []);

  const refreshUser = useCallback(async () => {
    const me = await api.getMe();
    setUser(me);
  }, []);

  const loadProjects = useCallback(
    async (workspaceId: string, force = false): Promise<Project[]> => {
      if (!force && projectsCacheRef.current[workspaceId]) {
        return projectsCacheRef.current[workspaceId];
      }
      const projs = await api.getProjects(workspaceId);
      projectsCacheRef.current[workspaceId] = projs;
      setProjectsByWorkspace((prev) => ({ ...prev, [workspaceId]: projs }));
      return projs;
    },
    []
  );

  const invalidateProjects = useCallback((workspaceId: string) => {
    delete projectsCacheRef.current[workspaceId];
    setProjectsByWorkspace((prev) => {
      const next = { ...prev };
      delete next[workspaceId];
      return next;
    });
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([api.getMe(), api.getWorkspaces()])
      .then(([me, ws]) => {
        if (!active) return;
        if (!me) {
          void api
            .logout()
            .catch(() => {})
            .finally(() => {
              if (active) {
                window.location.assign("/login");
              }
            });
          return;
        }
        setUser(me);
        setWorkspaces(ws);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          void api
            .logout()
            .catch(() => {})
            .finally(() => {
              if (active) {
                window.location.assign("/login");
              }
            });
          return;
        }
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <DashboardContext.Provider
      value={{
        user,
        workspaces,
        projectsByWorkspace,
        loading,
        refreshWorkspaces,
        refreshUser,
        loadProjects,
        invalidateProjects,
      }}
    >
      {children}
    </DashboardContext.Provider>
  );
}

export function useDashboard() {
  return useContext(DashboardContext);
}
