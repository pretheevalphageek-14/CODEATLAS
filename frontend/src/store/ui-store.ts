import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ArtMode = "dome" | "galaxy" | "city" | "rings";

interface UIState {
  sidebarCollapsed: boolean;
  mobileMenuOpen: boolean;
  activeWorkspace: string;
  selectedRepoId: number | null;
  artMode: ArtMode;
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
  setArtMode: (mode: ArtMode) => void;
  cycleArtMode: () => void;
  zoomInDome: () => void;
  zoomOutDome: () => void;
  resetDome: () => void;
  toggleEdges: () => void;
  toggleDomeFullscreen: () => void;
  setLeftDrawerOpen: (open: boolean) => void;
  setRightDrawerOpen: (open: boolean) => void;
}

const ART_MODES: ArtMode[] = ["dome", "galaxy", "city", "rings"];

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      mobileMenuOpen: false,
      activeWorkspace: "Personal Workspace",
      selectedRepoId: null,
      artMode: "dome",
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
      setArtMode: (artMode) => set({ artMode }),
      cycleArtMode: () =>
        set((state) => {
          const idx = ART_MODES.indexOf(state.artMode);
          return { artMode: ART_MODES[(idx + 1) % ART_MODES.length] };
        }),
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
        artMode: state.artMode,
        showEdges: state.showEdges,
      }),
    }
  )
);
