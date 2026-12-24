import { create } from 'zustand';
import type { LoginResponse, UserDTO } from '@fos/shared';

export type AuthStatus = 'booting' | 'authed' | 'anon';

interface AuthState {
  /** Access token lives ONLY in memory (never localStorage) — XSS can't persist-steal it. */
  accessToken: string | null;
  expiresAt: number;
  user: UserDTO | null;
  status: AuthStatus;
  setSession: (s: LoginResponse) => void;
  setUser: (u: UserDTO) => void;
  clear: () => void;
}

export const useAuth = create<AuthState>()((set) => ({
  accessToken: null,
  expiresAt: 0,
  user: null,
  status: 'booting',
  setSession: (s) => set({ accessToken: s.accessToken, expiresAt: s.expiresAt, user: s.user, status: 'authed' }),
  setUser: (user) => set({ user }),
  clear: () => set({ accessToken: null, expiresAt: 0, user: null, status: 'anon' }),
}));
