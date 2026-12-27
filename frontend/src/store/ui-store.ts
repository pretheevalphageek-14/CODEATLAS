import { create } from "zustand";
import { persist } from "zustand/middleware";

interface UIState {
  sidebarCollapsed: boolean;
  mobileMenuOpen: boolean;
  activeWorkspace: string;
  selectedRepoId: number | null;
  domeZoom: number;
  showEdges: boolean;
  domeFullscreen: boolean;
  domeResetNonce: number;
  leftDrawerOpen: boolean;
  rightDrawerOpen: boolean;
  toggleSidebar: () => void;
  setMobileMenuOpen: (open: boolean) => void;
  setActiveWorkspace: (workspace: string) => void;
  setSelectedRepoId: (id: number | null) => void;
  zoomInDome: () => void;
  zoomOutDome: () => void;
  resetDome: () => void;
  toggleEdges: () => void;
  toggleDomeFullscreen: () => void;
  setLeftDrawerOpen: (open: boolean) => void;
  setRightDrawerOpen: (open: boolean) => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      mobileMenuOpen: false,
      activeWorkspace: "Personal Workspace",
      selectedRepoId: null,
      domeZoom: 1,
      showEdges: true,
      domeFullscreen: false,
      domeResetNonce: 0,
      leftDrawerOpen: false,
      rightDrawerOpen: false,
      toggleSidebar: () =>
        set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
      setMobileMenuOpen: (open) => set({ mobileMenuOpen: open }),
      setActiveWorkspace: (workspace) => set({ activeWorkspace: workspace }),
      setSelectedRepoId: (id) => set({ selectedRepoId: id }),
      zoomInDome: () =>
        set((state) => ({ domeZoom: Math.min(2.2, +(state.domeZoom + 0.2).toFixed(2)) })),
      zoomOutDome: () =>
        set((state) => ({ domeZoom: Math.max(0.6, +(state.domeZoom - 0.2).toFixed(2)) })),
      resetDome: () =>
        set((state) => ({
          domeZoom: 1,
          showEdges: true,
          domeFullscreen: false,
          domeResetNonce: state.domeResetNonce + 1,
        })),
      toggleEdges: () => set((state) => ({ showEdges: !state.showEdges })),
      toggleDomeFullscreen: () =>
        set((state) => ({ domeFullscreen: !state.domeFullscreen })),
      setLeftDrawerOpen: (open) => set({ leftDrawerOpen: open }),
      setRightDrawerOpen: (open) => set({ rightDrawerOpen: open }),
    }),
    {
      name: "codeatlas-ui-preferences",
      partialize: (state) => ({
        sidebarCollapsed: state.sidebarCollapsed,
        activeWorkspace: state.activeWorkspace,
        selectedRepoId: state.selectedRepoId,
        showEdges: state.showEdges,
      }),
    }
  )
);
