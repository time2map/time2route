import { useEffect } from 'react';
import type { MapPickPinOverlay } from '../../components/mapComponents/mapPickPinOverlay';
import type { CustomRouteStopMarker, PlaceMarker } from '../useMapPaneMarkers';
import type { MapPickState } from './mapPaneTypes';

type UseMapMarkerVisibilityParams = {
  map: google.maps.Map | null;
  isReady: boolean;
  elevationChartFocused: boolean;
  mapPick: MapPickState | null;
  isPickResolving: boolean;
  placeMarkersRef: React.RefObject<PlaceMarker[]>;
  customRouteStopMarkersRef: React.RefObject<CustomRouteStopMarker[]>;
  pickMarkerRef: React.RefObject<MapPickPinOverlay | null>;
};

export function useMapMarkerVisibility({
  map,
  isReady,
  elevationChartFocused,
  mapPick,
  isPickResolving,
  placeMarkersRef,
  customRouteStopMarkersRef,
  pickMarkerRef
}: UseMapMarkerVisibilityParams) {
  useEffect(() => {
    if (!map || !isReady) return;

    const showMarkers = !elevationChartFocused;

    placeMarkersRef.current.forEach(({ marker }) => {
      marker.map = showMarkers ? map : null;
    });

    customRouteStopMarkersRef.current.forEach(({ marker }) => {
      marker.map = showMarkers ? map : null;
    });

    if (pickMarkerRef.current) {
      const showPickPin = showMarkers && (mapPick !== null || isPickResolving);
      pickMarkerRef.current.setMap(showPickPin ? map : null);
    }
  }, [
    customRouteStopMarkersRef,
    elevationChartFocused,
    isPickResolving,
    isReady,
    map,
    mapPick,
    pickMarkerRef,
    placeMarkersRef
  ]);
}
