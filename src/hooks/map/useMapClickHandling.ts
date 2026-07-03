import { useCallback, useEffect, useRef, useState } from 'react';
import { resolveMapPickFromPlaceId } from '../../api/placeAutocomplete';
import { clearMapPickPopup } from '../../components/mapComponents/mapPickPopup';
import type { MapPickPinOverlay } from '../../components/mapComponents/mapPickPinOverlay';
import { ensurePickMarker, syncPickPinLoading } from '../../components/mapComponents/ensurePickMarker';
import { useErrorToast } from '../../context/ErrorToastContext';
import { useMapPaneMarkers } from '../useMapPaneMarkers';
import { getFocusedLocationInputId, isLocationSearchInputFocused } from '../../utils/mapPointerToLatLng';
import type { MapPickState, RouteEndpointPoint } from './mapPaneTypes';

type UseMapClickHandlingParams = {
  map: google.maps.Map | null;
  mapContainerRef: React.RefObject<HTMLDivElement | null>;
  isReady: boolean;
  routeBuilt: boolean;
  mapPickMode: boolean;
  mapPickDirectFillTarget: 'start' | 'destination' | null;
  onMapPickSetStart: (point: RouteEndpointPoint) => void;
  onMapPickSetDestination: (point: RouteEndpointPoint) => void;
  onMapPickCancel: () => void;
  closePlacePopup: () => void;
};

const MAP_CLICK_SUPPRESS_MS = 450;

function shouldSkipMapBlur(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) {
    return false;
  }

  return Boolean(
    target.closest('.place-marker-wrapper, .map-pick-popup, .map-float, [data-location-field], .location-dropdown')
  );
}

function getPickResolveErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }

  return 'Please try again.';
}

export function useMapClickHandling({
  map,
  mapContainerRef,
  isReady,
  routeBuilt,
  mapPickMode,
  mapPickDirectFillTarget,
  onMapPickSetStart,
  onMapPickSetDestination,
  onMapPickCancel,
  closePlacePopup
}: UseMapClickHandlingParams) {
  const { showErrorToast } = useErrorToast();
  const { suppressDefaultPoiInfoWindow, isMapPoiClickEvent } = useMapPaneMarkers();
  const pickMarkerRef = useRef<MapPickPinOverlay | null>(null);
  const pickPinElRef = useRef<HTMLDivElement | null>(null);
  const ignoreNextMapPickClickRef = useRef(false);
  const suppressMapPickUntilRef = useRef(0);
  const wasMapPickModeRef = useRef(false);
  const resolveRequestIdRef = useRef(0);
  const [mapPick, setMapPick] = useState<MapPickState | null>(null);
  const [isPickResolving, setIsPickResolving] = useState(false);

  const showPickResolveError = useCallback(
    (error: unknown) => {
      showErrorToast({
        variant: 'error',
        title: 'Unable to load place',
        message: getPickResolveErrorMessage(error)
      });
    },
    [showErrorToast]
  );

  const clearPickMarker = useCallback(() => {
    resolveRequestIdRef.current += 1;
    setIsPickResolving(false);
    syncPickPinLoading(pickPinElRef.current, false);
    if (pickPinElRef.current) {
      clearMapPickPopup(pickPinElRef.current);
    }
    if (pickMarkerRef.current) {
      pickMarkerRef.current.setMap(null);
      pickMarkerRef.current = null;
    }
    pickPinElRef.current = null;
    setMapPick(null);
    // Pick dismissed — don't block the next intentional map click.
    ignoreNextMapPickClickRef.current = false;
    suppressMapPickUntilRef.current = 0;
  }, []);

  const showPickLoading = useCallback(
    (lat: number, lng: number, requestId: number) => {
      if (!map || requestId !== resolveRequestIdRef.current) {
        return;
      }

      closePlacePopup();
      setMapPick(null);
      setIsPickResolving(true);
      ensurePickMarker(map, { lat, lng }, pickMarkerRef, pickPinElRef);

      if (requestId !== resolveRequestIdRef.current) {
        return;
      }

      if (pickPinElRef.current) {
        clearMapPickPopup(pickPinElRef.current);
      }
      syncPickPinLoading(pickPinElRef.current, true);
    },
    [closePlacePopup, map]
  );

  const showPickReady = useCallback(
    (point: MapPickState, requestId: number) => {
      if (!map || requestId !== resolveRequestIdRef.current) {
        return;
      }

      ensurePickMarker(map, { lat: point.lat, lng: point.lng }, pickMarkerRef, pickPinElRef);

      if (requestId !== resolveRequestIdRef.current) {
        return;
      }

      syncPickPinLoading(pickPinElRef.current, false);
      setIsPickResolving(false);
      setMapPick(point);
    },
    [map]
  );

  const handlePickResolveFailure = useCallback(
    (error: unknown, requestId: number) => {
      console.error(error);
      if (requestId !== resolveRequestIdRef.current) {
        return;
      }

      showPickResolveError(error);
      clearPickMarker();
    },
    [clearPickMarker, showPickResolveError]
  );

  const showPickFromResolvedPoint = useCallback(
    (point: MapPickState) => {
      if (!map) {
        return;
      }

      const requestId = ++resolveRequestIdRef.current;
      closePlacePopup();
      setIsPickResolving(false);
      showPickReady(point, requestId);
    },
    [closePlacePopup, map, showPickReady]
  );

  const processMapClick = useCallback(
    (event: google.maps.MapMouseEvent) => {
      if (isLocationSearchInputFocused() && !mapPickDirectFillTarget) {
        return;
      }

      const shouldSuppressMapPick =
        ignoreNextMapPickClickRef.current || Date.now() < suppressMapPickUntilRef.current;

      if (shouldSuppressMapPick) {
        ignoreNextMapPickClickRef.current = false;
        return;
      }

      suppressDefaultPoiInfoWindow(event);

      const applyPickToEmptyFocusedField = (point: MapPickState): boolean => {
        if (routeBuilt || !mapPickDirectFillTarget) {
          return false;
        }

        const endpoint = { lat: point.lat, lng: point.lng, address: point.address };

        if (mapPickDirectFillTarget === 'start') {
          onMapPickSetStart(endpoint);
          clearPickMarker();
          return true;
        }

        if (mapPickDirectFillTarget === 'destination') {
          onMapPickSetDestination(endpoint);
          clearPickMarker();
          return true;
        }

        return false;
      };

      const handleResolvedPick = (point: MapPickState, requestId: number) => {
        if (applyPickToEmptyFocusedField(point)) {
          return;
        }

        showPickReady(point, requestId);
      };

      if (isMapPoiClickEvent(event)) {
        const placeId = event.placeId;
        const latLng = event.latLng;
        const requestId = ++resolveRequestIdRef.current;

        if (latLng) {
          showPickLoading(latLng.lat(), latLng.lng(), requestId);
        }

        void resolveMapPickFromPlaceId(placeId)
          .then((point) => handleResolvedPick(point, requestId))
          .catch((error: unknown) => {
            handlePickResolveFailure(error, requestId);
          });
        return;
      }

      if (routeBuilt) {
        closePlacePopup();
        clearPickMarker();
        return;
      }

      const latLng = event.latLng;
      if (!latLng) return;

      const lat = latLng.lat();
      const lng = latLng.lng();
      const pointCoords = { lat, lng };
      const requestId = ++resolveRequestIdRef.current;

      showPickLoading(lat, lng, requestId);

      const geocoder = new google.maps.Geocoder();
      void geocoder
        .geocode({ location: pointCoords })
        .then((response) => {
          const address = response.results[0]?.formatted_address ?? `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
          const name = address.split(',')[0]?.trim() || address;
          handleResolvedPick({ lat, lng, name, address }, requestId);
        })
        .catch((error: unknown) => {
          handlePickResolveFailure(error, requestId);
        });
    },
    [
      clearPickMarker,
      closePlacePopup,
      handlePickResolveFailure,
      isMapPoiClickEvent,
      mapPickDirectFillTarget,
      onMapPickSetDestination,
      onMapPickSetStart,
      routeBuilt,
      showPickLoading,
      showPickReady,
      suppressDefaultPoiInfoWindow
    ]
  );

  useEffect(() => {
    if (!map || !isReady) return;

    map.setOptions({ clickableIcons: true });

    const container = mapContainerRef.current;
    const allowMapPick = !routeBuilt || mapPickMode;
    if (allowMapPick && container) {
      container.style.cursor = 'crosshair';
    } else if (container) {
      container.style.cursor = '';
    }

    const listener = map.addListener('click', processMapClick);

    return () => {
      google.maps.event.removeListener(listener);
      if (container) {
        container.style.cursor = '';
      }
    };
  }, [isReady, map, mapContainerRef, mapPickMode, processMapClick, routeBuilt]);

  useEffect(() => {
    const container = mapContainerRef.current;
    if (!map || !isReady || !container) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const focusedInputId = getFocusedLocationInputId();
      if (!focusedInputId) {
        return;
      }

      if (!(event.target instanceof Node) || !container.contains(event.target)) {
        return;
      }

      if (shouldSkipMapBlur(event.target)) {
        document.activeElement instanceof HTMLElement && document.activeElement.blur();
        return;
      }

      document.activeElement instanceof HTMLElement && document.activeElement.blur();

      if (focusedInputId !== 'map-area-search' && mapPickDirectFillTarget) {
        return;
      }

      suppressMapPickUntilRef.current = Date.now() + MAP_CLICK_SUPPRESS_MS;

      if (focusedInputId !== 'map-area-search') {
        onMapPickCancel();
      }
    };

    container.addEventListener('pointerdown', handlePointerDown, true);

    return () => {
      container.removeEventListener('pointerdown', handlePointerDown, true);
    };
  }, [isReady, map, mapContainerRef, mapPickDirectFillTarget, onMapPickCancel]);

  useEffect(() => {
    if (wasMapPickModeRef.current && !mapPickMode) {
      clearPickMarker();
    }
    wasMapPickModeRef.current = mapPickMode;
  }, [clearPickMarker, mapPickMode]);

  const ignoreNextClick = useCallback(() => {
    ignoreNextMapPickClickRef.current = true;
    suppressMapPickUntilRef.current = Date.now() + MAP_CLICK_SUPPRESS_MS;
  }, []);

  const clearMapClickSuppression = useCallback(() => {
    ignoreNextMapPickClickRef.current = false;
    suppressMapPickUntilRef.current = 0;
  }, []);

  useEffect(() => {
    const handleReturnToApp = () => {
      if (document.visibilityState === 'visible') {
        clearMapClickSuppression();
      }
    };

    document.addEventListener('visibilitychange', handleReturnToApp);
    window.addEventListener('focus', clearMapClickSuppression);

    return () => {
      document.removeEventListener('visibilitychange', handleReturnToApp);
      window.removeEventListener('focus', clearMapClickSuppression);
    };
  }, [clearMapClickSuppression]);

  return {
    mapPick,
    isPickResolving,
    showPickFromResolvedPoint,
    clearPickMarker,
    pickMarkerRef,
    pickPinElRef,
    ignoreNextMapPickClickRef,
    ignoreNextClick,
    onMapPickCancel
  };
}
