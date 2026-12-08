// Auth store using Zustand
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { User } from '@shared/types';
import { api } from '../services/api';

interface AuthState {
  user: User | null;
  token: string | null;
  loading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string) => Promise<void>;
  logout: () => void;
  checkAuth: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      loading: true,
      error: null,

      login: async (email: string, password: string) => {
        set({ loading: true, error: null });
        try {
          const { data } = await api.post('/auth/login', { email, password });
          set({ user: data.user, token: data.token, loading: false });
          api.defaults.headers.common['Authorization'] = `Bearer ${data.token}`;
        } catch (err: any) {
          set({ error: err.response?.data?.error || 'Login failed', loading: false });
          throw err;
        }
      },

      signup: async (email: string, password: string) => {
        set({ loading: true, error: null });
        try {
          const { data } = await api.post('/auth/signup', { email, password });
          set({ user: data.user, token: data.token, loading: false });
          api.defaults.headers.common['Authorization'] = `Bearer ${data.token}`;
        } catch (err: any) {
          set({ error: err.response?.data?.error || 'Signup failed', loading: false });
          throw err;
        }
      },

      logout: () => {
        set({ user: null, token: null });
        delete api.defaults.headers.common['Authorization'];
      },

      checkAuth: async () => {
        const token = get().token;
        if (!token) {
          set({ loading: false });
          return;
        }
        // Add 5-second timeout
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000);
        try {
          api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
          const { data } = await api.get('/auth/me', { signal: controller.signal });
          set({ user: data.user, loading: false });
        } catch {
          set({ user: null, token: null, loading: false });
          delete api.defaults.headers.common['Authorization'];
        } finally {
          clearTimeout(timeoutId);
        }
      },

      clearError: () => set({ error: null }),
    }),
    {
      name: 'teamforge-auth',
      partialize: (state) => ({ user: state.user, token: state.token }),
    }
  )
);