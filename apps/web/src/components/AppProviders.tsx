'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Toast } from '@heroui/react';
import { apiFetch } from '../lib/api-client';
import { reviewToastQueue } from '../lib/review-toast';
import { connectRealtime } from '../lib/realtime';
import {
  applyThemeToDocument,
  normalizeThemeColour,
  normalizeThemeMode,
  THEME_COLOUR_STORAGE_KEY,
  THEME_MODE_STORAGE_KEY,
} from '../lib/theme';
import type {
  AuthMeResponse,
  BoardItem,
  DownloadCategoryItem,
  PublicSiteConfig,
  ThemeColour,
  ThemeMode,
} from '../lib/types';

interface AppContextValue {
  siteConfig: PublicSiteConfig;
  auth: AuthMeResponse | null;
  authLoading: boolean;
  refreshAuth: () => Promise<AuthMeResponse | null>;
  logout: () => Promise<void>;
  boards: BoardItem[];
  categories: DownloadCategoryItem[];
  refreshNav: () => Promise<void>;
  themeColour: ThemeColour;
  themeMode: ThemeMode;
  setThemePreference: (colour: ThemeColour, mode: ThemeMode, persist?: boolean) => Promise<void>;
  unreadCount: number;
  refreshUnreadCount: () => Promise<void>;
  setUnreadCount: (count: number) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProviders');
  }
  return ctx;
}

interface AppProvidersProps {
  config: PublicSiteConfig;
  initialBoards?: BoardItem[];
  initialCategories?: DownloadCategoryItem[];
  children: ReactNode;
}

export function AppProviders({
  config,
  initialBoards = [],
  initialCategories = [],
  children,
}: AppProvidersProps) {
  const [auth, setAuth] = useState<AuthMeResponse | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [boards, setBoards] = useState<BoardItem[]>(initialBoards);
  const [categories, setCategories] = useState<DownloadCategoryItem[]>(initialCategories);
  const [themeColour, setThemeColour] = useState<ThemeColour>('azure');
  const [themeMode, setThemeMode] = useState<ThemeMode>('auto');
  const [unreadCount, setUnreadCount] = useState(0);

  // Sync local theme state from storage on mount.
  useEffect(() => {
    try {
      const storedColour = normalizeThemeColour(localStorage.getItem(THEME_COLOUR_STORAGE_KEY));
      const storedMode = normalizeThemeMode(localStorage.getItem(THEME_MODE_STORAGE_KEY));
      setThemeColour(storedColour);
      setThemeMode(storedMode);
      applyThemeToDocument(storedColour, storedMode);
    } catch {
      applyThemeToDocument('azure', 'auto');
    }
  }, []);

  // React to system dark/light changes while mode === 'auto'.
  useEffect(() => {
    if (themeMode !== 'auto') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyThemeToDocument(themeColour, 'auto');
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [themeColour, themeMode]);

  const refreshNav = useCallback(async () => {
    const [boardsRes, categoriesRes] = await Promise.allSettled([
      apiFetch<{ boards: BoardItem[] }>('/api/forum/boards'),
      apiFetch<{ categories: DownloadCategoryItem[] }>('/api/downloads/categories'),
    ]);
    if (boardsRes.status === 'fulfilled') {
      setBoards(boardsRes.value.boards ?? []);
    }
    if (categoriesRes.status === 'fulfilled') {
      setCategories(categoriesRes.value.categories ?? []);
    }
  }, []);

  const refreshUnreadCount = useCallback(async () => {
    try {
      const res = await apiFetch<{ count: number }>('/api/notifications/unread-count');
      setUnreadCount(res.count ?? 0);
    } catch {
      // Unauthenticated or gated session.
    }
  }, []);

  const refreshAuth = useCallback(async (): Promise<AuthMeResponse | null> => {
    try {
      const data = await apiFetch<AuthMeResponse>('/api/auth/me');
      setAuth(data);
      if (data.user.themeColour || data.user.themeMode) {
        const nextColour = normalizeThemeColour(data.user.themeColour ?? themeColour);
        const nextMode = normalizeThemeMode(data.user.themeMode ?? themeMode);
        setThemeColour(nextColour);
        setThemeMode(nextMode);
        applyThemeToDocument(nextColour, nextMode);
      }
      return data;
    } catch {
      setAuth(null);
      setUnreadCount(0);
      return null;
    } finally {
      setAuthLoading(false);
    }
  }, [themeColour, themeMode]);

  useEffect(() => {
    // The server layout already loaded navigation for this session.
    void refreshAuth();
    // Initial hydration only.
  }, []);

  const canUseRealtime = Boolean(
    auth && !auth.needsEmailVerification && !auth.pendingDevice && !auth.needsBirthDate,
  );

  useEffect(() => {
    if (!canUseRealtime) return;
    void refreshUnreadCount();
    const disconnect = connectRealtime({
      onEvent(event) {
        if (event.type === 'notification.changed' || event.type === 'ready') {
          void refreshUnreadCount();
        }
      },
    });
    return disconnect;
  }, [auth?.user.id, canUseRealtime, refreshUnreadCount]);

  const setThemePreference = useCallback(
    async (colour: ThemeColour, mode: ThemeMode, persist = true) => {
      setThemeColour(colour);
      setThemeMode(mode);
      const root = document.documentElement;
      if (document.startViewTransition && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        root.dataset.themeTransition = '';
        const transition = document.startViewTransition(() => applyThemeToDocument(colour, mode));
        void transition.finished.catch(() => {}).finally(() => { delete root.dataset.themeTransition; });
      } else {
        applyThemeToDocument(colour, mode);
      }
      if (persist && auth) {
        try {
          await apiFetch('/api/auth/theme', { method: 'POST', body: { colour, mode } });
        } catch {
          // Local theme already applied; ignore server sync failure silently.
        }
      }
    },
    [auth],
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } finally {
      setAuth(null);
      setUnreadCount(0);
      await refreshNav();
    }
  }, [refreshNav]);

  const value = useMemo<AppContextValue>(
    () => ({
      siteConfig: config,
      auth,
      authLoading,
      refreshAuth,
      logout,
      boards,
      categories,
      refreshNav,
      themeColour,
      themeMode,
      setThemePreference,
      unreadCount,
      refreshUnreadCount,
      setUnreadCount,
    }),
    [
      config,
      auth,
      authLoading,
      refreshAuth,
      logout,
      boards,
      categories,
      refreshNav,
      themeColour,
      themeMode,
      setThemePreference,
      unreadCount,
      refreshUnreadCount,
    ],
  );

  return (
    <AppContext.Provider value={value}>
      {children}
      <Toast.Provider placement="bottom end" />
      <Toast.Provider placement="top" queue={reviewToastQueue} />
    </AppContext.Provider>
  );
}
