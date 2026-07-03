import { useEffect, useRef } from 'react';
import { createEndpointMarkerElement } from '../../components/mapComponents/createEndpointMarkerElement';
import { reverseGeocodeAddress } from '../../utils/resolveCurrentLocation';
import type { RouteEndpointPoint } from './mapPaneTypes';

type UseEndpointMarkersParams = {
  map: google.maps.Map | null;
  isReady: boolean;
  routeBuilt: boolean;
  elevationChartFocused: boolean;
  routeStatus: string;
  startPoint: RouteEndpointPoint | null;
  destinationPoint: RouteEndpointPoint | null;
  onMapPickSetStart: (point: RouteEndpointPoint) => void;
  onMapPickSetDestination: (point: RouteEndpointPoint) => void;
};

type EndpointVariant = 'start' | 'destination';

function readMarkerPosition(
  marker: google.maps.marker.AdvancedMarkerElement
): google.maps.LatLngLiteral | null {
  const position = marker.position;
  if (!position) {
    return null;
  }

  const lat = typeof position.lat === 'function' ? position.lat() : position.lat;
  const lng = typeof position.lng === 'function' ? position.lng() : position.lng;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  return { lat, lng };
}

function updateMarkerPopupAddress(
  markerRef: { current: google.maps.marker.AdvancedMarkerElement | null },
  address: string
): void {
  const content = markerRef.current?.firstElementChild;
  if (!(content instanceof HTMLElement)) {
    return;
  }

  const addressEl = content.querySelector('.route-endpoint-address');
  if (addressEl) {
    addressEl.textContent = address;
  }
}

export function useEndpointMarkers({
  map,
  isReady,
  routeBuilt,
  elevationChartFocused,
  routeStatus,
  startPoint,
  destinationPoint,
  onMapPickSetStart,
  onMapPickSetDestination
}: UseEndpointMarkersParams) {
  const startMarkerRef = useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const destinationMarkerRef = useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const dragStateRef = useRef({ start: false, destination: false });
  const dragRequestIdRef = useRef(0);
  const routeBuiltRef = useRef(routeBuilt);
  const callbacksRef = useRef({ onMapPickSetStart, onMapPickSetDestination });

  useEffect(() => {
    routeBuiltRef.current = routeBuilt;

    if (routeBuilt) {
      dragStateRef.current.start = false;
      dragStateRef.current.destination = false;
      dragRequestIdRef.current += 1;
    }
  }, [routeBuilt]);

  useEffect(() => {
    callbacksRef.current = { onMapPickSetStart, onMapPickSetDestination };
  }, [onMapPickSetStart, onMapPickSetDestination]);

  useEffect(() => {
    if (!map || !isReady) {
      return;
    }

    if (elevationChartFocused) {
      if (startMarkerRef.current) {
        startMarkerRef.current.map = null;
      }
      if (destinationMarkerRef.current) {
        destinationMarkerRef.current.map = null;
      }
      return;
    }

    let cancelled = false;

    const applyDraggedEndpoint = async (
      variant: EndpointVariant,
      markerRef: { current: google.maps.marker.AdvancedMarkerElement | null },
      position: google.maps.LatLngLiteral
    ) => {
      const requestId = ++dragRequestIdRef.current;
      const fallbackAddress = `${position.lat.toFixed(5)}, ${position.lng.toFixed(5)}`;
      updateMarkerPopupAddress(markerRef, fallbackAddress);

      const address = await reverseGeocodeAddress(position.lat, position.lng).catch(() => fallbackAddress);

      if (requestId !== dragRequestIdRef.current) {
        return;
      }

      updateMarkerPopupAddress(markerRef, address);

      const endpoint = { lat: position.lat, lng: position.lng, address };
      if (variant === 'start') {
        callbacksRef.current.onMapPickSetStart(endpoint);
        return;
      }

      callbacksRef.current.onMapPickSetDestination(endpoint);
    };

    const ensureMarker = (
      markerRef: { current: google.maps.marker.AdvancedMarkerElement | null },
      variant: EndpointVariant,
      AdvancedMarkerElement: typeof google.maps.marker.AdvancedMarkerElement
    ) => {
      if (markerRef.current) {
        return markerRef.current;
      }

      const marker = new AdvancedMarkerElement({
        map,
        position: { lat: 0, lng: 0 },
        gmpDraggable: !routeBuiltRef.current,
        anchorLeft: '-50%',
        anchorTop: '-100%'
      });

      marker.addListener('dragstart', () => {
        if (routeBuiltRef.current) {
          return;
        }
        dragStateRef.current[variant] = true;
      });
      marker.addListener('dragend', () => {
        if (routeBuiltRef.current) {
          return;
        }
        dragStateRef.current[variant] = false;

        const position = readMarkerPosition(marker);
        if (!position) {
          return;
        }

        void applyDraggedEndpoint(variant, markerRef, position);
      });

      markerRef.current = marker;
      return marker;
    };

    const syncMarker = (
      markerRef: { current: google.maps.marker.AdvancedMarkerElement | null },
      point: RouteEndpointPoint | null,
      variant: EndpointVariant,
      AdvancedMarkerElement: typeof google.maps.marker.AdvancedMarkerElement
    ) => {
      if (!point) {
        if (markerRef.current) {
          markerRef.current.map = null;
        }
        return;
      }

      const marker = ensureMarker(markerRef, variant, AdvancedMarkerElement);
      const draggable = !routeBuilt;
      const markerElement = createEndpointMarkerElement({
        variant,
        address: point.address,
        draggable
      });

      marker.gmpDraggable = draggable;
      marker.map = map;
      if (!dragStateRef.current[variant]) {
        marker.position = { lat: point.lat, lng: point.lng };
      }

      marker.replaceChildren(markerElement);
    };

    void (async () => {
      const { AdvancedMarkerElement } = await google.maps.importLibrary('marker');
      if (cancelled || !map) {
        return;
      }

      syncMarker(startMarkerRef, startPoint, 'start', AdvancedMarkerElement);
      syncMarker(destinationMarkerRef, destinationPoint, 'destination', AdvancedMarkerElement);
    })();

    return () => {
      cancelled = true;
    };
  }, [
    destinationPoint,
    elevationChartFocused,
    isReady,
    map,
    routeBuilt,
    routeStatus,
    startPoint
  ]);

  useEffect(() => {
    return () => {
      startMarkerRef.current = null;
      destinationMarkerRef.current = null;
    };
  }, []);
}
