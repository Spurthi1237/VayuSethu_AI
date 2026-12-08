import { useState, useEffect, useCallback, useRef } from 'react';
import type { LiveAirQualityState } from '../types/openMeteo';
import { fetchLiveAirQuality, REFRESH_INTERVAL_MS, BENGALURU_COORDINATES } from '../services/airQualityService';
import type { CPCBCalculationResult } from '../utils/cpcbAqiCalculator';

const LAST_LIVE_CACHE_KEY = 'vayu_sethu_last_live_snapshot_v1';

export interface ActiveLocationInfo {
  name: string;
  coordinates: [number, number];
  isCurrentGps: boolean;
}

export interface UseAirQualityDataReturn {
  data: LiveAirQualityState | null;
  cpcbResult: CPCBCalculationResult | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  isStaleOfflineView: boolean;
  lastAvailableTimeFormatted: string | null;
  canRestoreLastAvailable: boolean;
  restoreLastAvailableData: () => void;
  refetch: () => Promise<void>;
  lastUpdatedFormatted: string;
  activeLocation: ActiveLocationInfo;
  setActiveLocation: (loc: ActiveLocationInfo) => void;
  detectCurrentLocation: () => void;
  gpsStatus: 'idle' | 'detecting' | 'granted' | 'denied';
}

function readCachedLiveSnapshot(): {
  data: LiveAirQualityState;
  cpcbResult: CPCBCalculationResult;
  timeFormatted: string;
} | null {
  try {
    const raw = localStorage.getItem(LAST_LIVE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.data) return null;
    const restoredDate = parsed.data.retrievedAt ? new Date(parsed.data.retrievedAt) : new Date();
    return {
      data: { ...parsed.data, retrievedAt: restoredDate },
      cpcbResult: parsed.cpcbResult,
      timeFormatted: parsed.timeFormatted || 'Earlier',
    };
  } catch {
    return null;
  }
}

export function useAirQualityData(): UseAirQualityDataReturn {
  const [activeLocation, setActiveLocationState] = useState<ActiveLocationInfo>({
    name: 'Bengaluru Central',
    coordinates: [BENGALURU_COORDINATES.latitude, BENGALURU_COORDINATES.longitude],
    isCurrentGps: false,
  });
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'detecting' | 'granted' | 'denied'>('idle');

  const [data, setData] = useState<LiveAirQualityState | null>(null);
  const [cpcbResult, setCpcbResult] = useState<CPCBCalculationResult | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isStaleOfflineView, setIsStaleOfflineView] = useState<boolean>(false);
  const [lastUpdatedFormatted, setLastUpdatedFormatted] = useState<string>('');

  const isMountedRef = useRef<boolean>(true);
  const hasDataRef = useRef<boolean>(false);
  const coordsRef = useRef(activeLocation.coordinates);
  useEffect(() => {
    coordsRef.current = activeLocation.coordinates;
  }, [activeLocation.coordinates]);
  const consecutiveFailuresRef = useRef<number>(0);
  const activeRequestAbortRef = useRef<AbortController | null>(null);

  const cachedMeta = readCachedLiveSnapshot();

  const loadData = useCallback(async (isManualRefresh = false, customCoords?: [number, number]) => {
    const [lat, lon] = customCoords || coordsRef.current;

    if (activeRequestAbortRef.current) {
      activeRequestAbortRef.current.abort();
    }
    const reqAbort = new AbortController();
    activeRequestAbortRef.current = reqAbort;

    if (isManualRefresh) {
      setRefreshing(true);
    } else if (!hasDataRef.current) {
      setLoading(true);
    }
    setError(null);

    try {
      const liveState = await fetchLiveAirQuality(lat, lon);
      if (!isMountedRef.current || reqAbort.signal.aborted) return;

      consecutiveFailuresRef.current = 0;
      hasDataRef.current = true;
      setData(liveState);
      setCpcbResult(liveState.cpcbScientificResult);
      setError(null);
      setIsStaleOfflineView(false);

      const timeStr = liveState.retrievedAt.toLocaleTimeString('en-IN', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
      const formatted = `${timeStr} IST`;
      setLastUpdatedFormatted(formatted);

      try {
        localStorage.setItem(
          LAST_LIVE_CACHE_KEY,
          JSON.stringify({
            data: liveState,
            cpcbResult: liveState.cpcbScientificResult,
            timeFormatted: formatted,
          })
        );
      } catch {
        // Ignore quota limits
      }
    } catch (err: unknown) {
      if (!isMountedRef.current || reqAbort.signal.aborted) return;
      consecutiveFailuresRef.current += 1;
      const msg = err instanceof Error ? err.message : 'Unable to refresh air quality right now.';
      setError(msg);
    } finally {
      if (isMountedRef.current && !reqAbort.signal.aborted) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  const restoreLastAvailableData = useCallback(() => {
    const snap = readCachedLiveSnapshot();
    if (!snap) return;
    setData(snap.data);
    setCpcbResult(snap.cpcbResult);
    setLastUpdatedFormatted(snap.timeFormatted);
    setIsStaleOfflineView(true);
  }, []);

  const setActiveLocation = useCallback(
    (loc: ActiveLocationInfo) => {
      setActiveLocationState(loc);
      coordsRef.current = loc.coordinates;
      loadData(true, loc.coordinates);
    },
    [loadData]
  );

  const detectCurrentLocation = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGpsStatus('denied');
      return;
    }
    setGpsStatus('detecting');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!isMountedRef.current) return;
        setGpsStatus('granted');
        const gpsLoc: ActiveLocationInfo = {
          name: 'My Current Area',
          coordinates: [pos.coords.latitude, pos.coords.longitude],
          isCurrentGps: true,
        };
        setActiveLocation(gpsLoc);
      },
      () => {
        if (!isMountedRef.current) return;
        setGpsStatus('denied');
      },
      { timeout: 7000, maximumAge: 180000 }
    );
  }, [setActiveLocation]);

  // Initial permission-aware load + backoff-guarded 15-min refresh
  useEffect(() => {
    isMountedRef.current = true;

    if ('permissions' in navigator) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((perm) => {
          if (perm.state === 'granted') {
            detectCurrentLocation();
          } else {
            loadData(false);
          }
        })
        .catch(() => loadData(false));
    } else {
      void Promise.resolve().then(() => loadData(false));
    }

    const intervalId = setInterval(() => {
      // Avoid aggressive retries when consecutive failures indicate network/API outage
      if (consecutiveFailuresRef.current >= 3) return;
      loadData(false);
    }, REFRESH_INTERVAL_MS);

    return () => {
      isMountedRef.current = false;
      clearInterval(intervalId);
      if (activeRequestAbortRef.current) {
        activeRequestAbortRef.current.abort();
      }
    };
  }, [loadData, detectCurrentLocation]);

  const refetch = useCallback(async () => {
    consecutiveFailuresRef.current = 0;
    await loadData(true);
  }, [loadData]);

  return {
    data,
    cpcbResult,
    loading,
    refreshing,
    error,
    isStaleOfflineView,
    lastAvailableTimeFormatted: cachedMeta?.timeFormatted ?? null,
    canRestoreLastAvailable: Boolean(cachedMeta),
    restoreLastAvailableData,
    refetch,
    lastUpdatedFormatted,
    activeLocation,
    setActiveLocation,
    detectCurrentLocation,
    gpsStatus,
  };
}
