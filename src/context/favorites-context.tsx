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

import { useAuth } from '@/context/auth-context';
import { ApiError, getErrorMessage } from '@/services/api-error';
import { favoriteService } from '@/services/favorite-service';
import { listingsRefreshBus } from '@/services/listings-refresh-bus';
import type { FavoriteItemDto } from '@/types/api';

interface FavoritesContextValue {
  favorites: FavoriteItemDto[];
  favoriteIds: ReadonlySet<string>;
  totalCount: number;
  isLoading: boolean;
  error: string | null;
  isFavorite: (listingId: string) => boolean;
  isToggling: (listingId: string) => boolean;
  refreshFavorites: () => Promise<void>;
  toggleFavorite: (listingId: string) => Promise<boolean>;
}

const FavoritesContext = createContext<FavoritesContextValue | null>(null);

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  const [favorites, setFavorites] = useState<FavoriteItemDto[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingIds, setPendingIds] = useState<Set<string>>(() => new Set());
  const pendingRef = useRef<Set<string>>(new Set());

  const favoriteIds = useMemo(
    () => new Set(favorites.map((item) => item.listingId)),
    [favorites]
  );

  const refreshFavorites = useCallback(async () => {
    if (!isAuthenticated) {
      setFavorites([]);
      setTotalCount(0);
      setError(null);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      // Load paginated favorites cleanly up to a reasonable ceiling (backend max pageSize = 50).
      const collected: FavoriteItemDto[] = [];
      let page = 1;
      let total = 0;
      let hasNext = true;

      while (hasNext && page <= 10) {
        const res = await favoriteService.getFavorites({ page, pageSize: 50 });
        collected.push(...res.items);
        total = res.totalCount;
        hasNext = res.hasNextPage;
        page += 1;
      }

      setFavorites(collected);
      setTotalCount(total);
    } catch (err) {
      setError(getErrorMessage(err, 'Favoriler yüklenirken bir sorun oluştu.'));
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      if (isAuthenticated && user?.id) {
        void refreshFavorites();
      } else {
        setFavorites([]);
        setTotalCount(0);
        setError(null);
        pendingRef.current.clear();
        setPendingIds(new Set());
      }
    });
    const unsubscribe =
      isAuthenticated && user?.id
        ? listingsRefreshBus.subscribe(() => {
            if (!cancelled) {
              void refreshFavorites();
            }
          })
        : undefined;
    return () => {
      cancelled = true;
      unsubscribe?.();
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

      pendingRef.current.add(listingId);
      setPendingIds(new Set(pendingRef.current));

      const currentlyFavorite = favoriteIds.has(listingId);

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

          setFavorites((prev) => prev.filter((item) => item.listingId !== listingId));
          setTotalCount((prev) => Math.max(0, prev - 1));
          return false;
        } else {
          try {
            const added = await favoriteService.addFavorite(listingId);
            setFavorites((prev) => {
              if (prev.some((item) => item.listingId === listingId)) {
                return prev;
              }
              setTotalCount((count) => count + 1);
              return [added, ...prev];
            });
            return true;
          } catch (err) {
            // Backend returns 409 Conflict if already favorited — reconcile with server state.
            if (err instanceof ApiError && err.status === 409) {
              await refreshFavorites();
              return true;
            }
            throw err;
          }
        }
      } finally {
        pendingRef.current.delete(listingId);
        setPendingIds(new Set(pendingRef.current));
      }
    },
    [isAuthenticated, favoriteIds, refreshFavorites]
  );

  const value = useMemo<FavoritesContextValue>(
    () => ({
      favorites,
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
      favorites,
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
