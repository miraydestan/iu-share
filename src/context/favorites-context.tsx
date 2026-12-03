import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { useAuth } from '@/context/auth-context';
import { ApiError, getErrorMessage } from '@/services/api-error';
import { favoriteService } from '@/services/favorite-service';
import { listingsRefreshBus } from '@/services/listings-refresh-bus';
import type { FavoriteItemDto } from '@/types/api';

interface RefreshFavoritesOptions {
  silent?: boolean;
}

interface FavoritesContextValue {
  favorites: FavoriteItemDto[];
  favoriteIds: ReadonlySet<string>;
  totalCount: number;
  isLoading: boolean;
  error: string | null;
  isFavorite: (listingId: string) => boolean;
  isToggling: (listingId: string) => boolean;
  refreshFavorites: (options?: RefreshFavoritesOptions) => Promise<void>;
  toggleFavorite: (listingId: string) => Promise<boolean>;
}

const FavoritesContext = createContext<FavoritesContextValue | null>(null);

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  const [favorites, setFavorites] = useState<FavoriteItemDto[]>([]);
  const [extraServerCount, setExtraServerCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingIds, setPendingIds] = useState<Set<string>>(() => new Set());
  const [optimisticOverrides, setOptimisticOverrides] = useState<Map<string, boolean>>(
    () => new Map()
  );

  const favoritesRef = useRef<FavoriteItemDto[]>([]);
  const pendingRef = useRef<Set<string>>(new Set());
  const hasLoadedOnceRef = useRef(false);

  const favoriteIds = useMemo(() => {
    const next = new Set(favorites.map((item) => item.listingId));
    optimisticOverrides.forEach((targetState, listingId) => {
      if (targetState) {
        next.add(listingId);
      } else {
        next.delete(listingId);
      }
    });
    return next;
  }, [favorites, optimisticOverrides]);

  const visibleFavorites = useMemo(
    () => favorites.filter((item) => optimisticOverrides.get(item.listingId) !== false),
    [favorites, optimisticOverrides]
  );

  const totalCount = favoriteIds.size + extraServerCount;

  const refreshFavorites = useCallback(
    async (options?: RefreshFavoritesOptions) => {
      if (!isAuthenticated) {
        favoritesRef.current = [];
        hasLoadedOnceRef.current = false;
        setFavorites([]);
        setExtraServerCount(0);
        setOptimisticOverrides(new Map());
        setError(null);
        return;
      }

      const shouldShowLoading = !options?.silent || !hasLoadedOnceRef.current;
      if (shouldShowLoading) {
        setIsLoading(true);
      }
      setError(null);

      try {
        // Load paginated favorites cleanly up to a reasonable ceiling (backend max pageSize = 50).
        const collected: FavoriteItemDto[] = [];
        const seenListingIds = new Set<string>();
        let page = 1;
        let total = 0;
        let hasNext = true;

        while (hasNext && page <= 10) {
          const res = await favoriteService.getFavorites({ page, pageSize: 50 });
          for (const item of res.items) {
            if (!seenListingIds.has(item.listingId)) {
              seenListingIds.add(item.listingId);
              collected.push(item);
            }
          }
          total = res.totalCount;
          hasNext = res.hasNextPage;
          page += 1;
        }

        favoritesRef.current = collected;
        hasLoadedOnceRef.current = true;
        setFavorites(collected);
        setExtraServerCount(Math.max(0, total - collected.length));
      } catch (err) {
        setError(getErrorMessage(err, 'Favoriler yüklenirken bir sorun oluştu.'));
      } finally {
        if (shouldShowLoading) {
          setIsLoading(false);
        }
      }
    },
    [isAuthenticated]
  );

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      if (isAuthenticated && user?.id) {
        void refreshFavorites();
      } else {
        favoritesRef.current = [];
        hasLoadedOnceRef.current = false;
        setFavorites([]);
        setExtraServerCount(0);
        setError(null);
        pendingRef.current.clear();
        setPendingIds(new Set());
        setOptimisticOverrides(new Map());
      }
    });

    const unsubscribeRefreshBus =
      isAuthenticated && user?.id
        ? listingsRefreshBus.subscribe(() => {
            if (!cancelled) {
              void refreshFavorites({ silent: true });
            }
          })
        : undefined;

    const appStateSub =
      isAuthenticated && user?.id
        ? AppState.addEventListener('change', (nextState: AppStateStatus) => {
            if (!cancelled && nextState === 'active') {
              void refreshFavorites({ silent: true });
            }
          })
        : undefined;

    return () => {
      cancelled = true;
      unsubscribeRefreshBus?.();
      appStateSub?.remove();
    };
  }, [isAuthenticated, user?.id, refreshFavorites]);

  const isFavorite = useCallback(
    (listingId: string) => favoriteIds.has(listingId),
    [favoriteIds]
  );

  const isToggling = useCallback(
    (listingId: string) => pendingIds.has(listingId),
    [pendingIds]
  );

  const toggleFavorite = useCallback(
    async (listingId: string): Promise<boolean> => {
      if (!isAuthenticated) {
        throw new ApiError({
          message: 'Favorilere eklemek için oturum açmanız gerekiyor.',
          status: 401,
          code: 'UNAUTHORIZED',
        });
      }

      if (pendingRef.current.has(listingId)) {
        return favoriteIds.has(listingId);
      }

      const currentlyFavorite = favoritesRef.current.some((item) => item.listingId === listingId);
      const targetState = !currentlyFavorite;

      pendingRef.current.add(listingId);
      setPendingIds(new Set(pendingRef.current));
      setOptimisticOverrides((prev) => {
        const next = new Map(prev);
        next.set(listingId, targetState);
        return next;
      });

      try {
        if (currentlyFavorite) {
          try {
            await favoriteService.removeFavorite(listingId);
          } catch (err) {
            // Backend returns 404 when already removed — treat local state as removed.
            if (!(err instanceof ApiError && err.status === 404)) {
              throw err;
            }
          }

          setFavorites((prev) => {
            const next = prev.filter((item) => item.listingId !== listingId);
            favoritesRef.current = next;
            return next;
          });
          return false;
        } else {
          try {
            const added = await favoriteService.addFavorite(listingId);
            setFavorites((prev) => {
              const withoutDuplicate = prev.filter((item) => item.listingId !== listingId);
              const next = [added, ...withoutDuplicate];
              favoritesRef.current = next;
              return next;
            });
            return true;
          } catch (err) {
            // Backend returns 409 Conflict if already favorited — reconcile with server state.
            if (err instanceof ApiError && err.status === 409) {
              await refreshFavorites({ silent: true });
              return true;
            }
            throw err;
          }
        }
      } finally {
        pendingRef.current.delete(listingId);
        setPendingIds(new Set(pendingRef.current));
        setOptimisticOverrides((prev) => {
          if (!prev.has(listingId)) {
            return prev;
          }
          const next = new Map(prev);
          next.delete(listingId);
          return next;
        });
      }
    },
    [isAuthenticated, favoriteIds, refreshFavorites]
  );

  const value = useMemo<FavoritesContextValue>(
    () => ({
      favorites: visibleFavorites,
      favoriteIds,
      totalCount,
      isLoading,
      error,
      isFavorite,
      isToggling,
      refreshFavorites,
      toggleFavorite,
    }),
    [
      visibleFavorites,
      favoriteIds,
      totalCount,
      isLoading,
      error,
      isFavorite,
      isToggling,
      refreshFavorites,
      toggleFavorite,
    ]
  );

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

export function useFavorites(): FavoritesContextValue {
  const ctx = useContext(FavoritesContext);
  if (!ctx) {
    throw new Error('useFavorites must be used within a FavoritesProvider.');
  }
  return ctx;
}
