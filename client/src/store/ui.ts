import { create } from 'zustand';

interface UiState {
  socketStatus: 'connecting' | 'live' | 'offline';
  sidebarOpen: boolean;
  paletteOpen: boolean;
  soundEnabled: boolean;
  setSocketStatus: (s: UiState['socketStatus']) => void;
  setSidebarOpen: (v: boolean) => void;
  setPaletteOpen: (v: boolean) => void;
  toggleSound: () => void;
}

export const useUi = create<UiState>()((set) => ({
  socketStatus: 'connecting',
  sidebarOpen: false,
  paletteOpen: false,
  soundEnabled: true,
  setSocketStatus: (socketStatus) => set({ socketStatus }),
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
  toggleSound: () => set((s) => ({ soundEnabled: !s.soundEnabled })),
}));
