import { useCallback, useEffect, useState } from 'react';
import {
  getGoogleMapsUrlFromMapPick,
  mapPickPointToInterestingPlace,
  syncMapPickPopupOnPin
} from '../../components/mapComponents/mapPickPopup';
import { getGooglePlacePhotoUrl } from '../../api/googlePlacePhotos';
import type { MapPickState } from './mapPaneTypes';
import type { InterestingPlace, RouteIntermediatePoint } from '../../utils/types';

type MapPickPhotoState = {
  photoUrl?: string;
  photoLoading?: boolean;
};

const photoUrlByNameCache = new Map<string, string>();
const emptyPhotoNames = new Set<string>();

type UseMapPickPopupParams = {
  pickPinElRef: React.RefObject<HTMLDivElement | null>;
  mapPick: MapPickState | null;
  routeBuilt: boolean;
  intermediates: RouteIntermediatePoint[];
  ignoreNextClick: () => void;
  clearPickMarker: () => void;
  onMapPickCancel: () => void;
  onMapPickSetStart: (point: { lat: number; lng: number; address: string }) => void;
  onMapPickSetDestination: (point: { lat: number; lng: number; address: string }) => void;
  onAddPlaceToRoute: (place: InterestingPlace) => void;
};

export function useMapPickPopup({
  pickPinElRef,
  mapPick,
  routeBuilt,
  intermediates,
  ignoreNextClick,
  clearPickMarker,
  onMapPickCancel,
  onMapPickSetStart,
  onMapPickSetDestination,
  onAddPlaceToRoute
}: UseMapPickPopupParams) {
  const [photoState, setPhotoState] = useState<MapPickPhotoState>({});

  const handlePickCancel = useCallback(() => {
    clearPickMarker();
    onMapPickCancel();
  }, [clearPickMarker, onMapPickCancel]);

  const handleSetStart = useCallback(() => {
    if (!mapPick) return;
    ignoreNextClick();
    onMapPickSetStart(mapPick);
    clearPickMarker();
  }, [clearPickMarker, ignoreNextClick, mapPick, onMapPickSetStart]);

  const handleSetDestination = useCallback(() => {
    if (!mapPick) return;
    ignoreNextClick();
    onMapPickSetDestination(mapPick);
    clearPickMarker();
  }, [clearPickMarker, ignoreNextClick, mapPick, onMapPickSetDestination]);

  const handlePickAddStop = useCallback(() => {
    if (!mapPick) return;
    ignoreNextClick();
    onAddPlaceToRoute(mapPickPointToInterestingPlace(mapPick));
    clearPickMarker();
  }, [clearPickMarker, ignoreNextClick, mapPick, onAddPlaceToRoute]);

  const handlePickOpenGmaps = useCallback(() => {
    if (!mapPick) return;
    globalThis.open(getGoogleMapsUrlFromMapPick(mapPick), '_blank', 'noreferrer');
  }, [mapPick]);

  const mapPickAddedToRoute = Boolean(
    mapPick?.placeId && intermediates.some((stop) => stop.id === mapPick.placeId)
  );

  useEffect(() => {
    const photoName = mapPick?.photos?.[0]?.name;
    if (!photoName) {
      setPhotoState({});
      return;
    }

    const cachedPhotoUrl = photoUrlByNameCache.get(photoName);
    if (cachedPhotoUrl) {
      setPhotoState({ photoUrl: cachedPhotoUrl, photoLoading: false });
      return;
    }

    if (emptyPhotoNames.has(photoName)) {
      setPhotoState({});
      return;
    }

    const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
    if (!apiKey) {
      setPhotoState({});
      return;
    }

    let cancelled = false;
    setPhotoState({ photoLoading: true });

    void getGooglePlacePhotoUrl({
      photoName,
      apiKey,
      maxWidthPx: 520
    })
      .then((photoUrl) => {
        if (cancelled) {
          return;
        }

        if (photoUrl) {
          photoUrlByNameCache.set(photoName, photoUrl);
          setPhotoState({ photoUrl, photoLoading: false });
          return;
        }

        emptyPhotoNames.add(photoName);
        setPhotoState({});
      })
      .catch(() => {
        if (!cancelled) {
          setPhotoState({});
        }
      });

    return () => {
      cancelled = true;
    };
  }, [mapPick?.photos]);

  useEffect(() => {
    if (!pickPinElRef.current) return;

    syncMapPickPopupOnPin({
      pinEl: pickPinElRef.current,
      pick: mapPick,
      routeBuilt,
      isAddedToRoute: mapPickAddedToRoute,
      marker: null,
      photoUrl: photoState.photoUrl,
      photoLoading: photoState.photoLoading,
      onSuppressMapClick: ignoreNextClick,
      onAction: (action) => {
        if (action === 'close') {
          handlePickCancel();
          return;
        }

        if (routeBuilt) {
          if (action === 'add-stop') handlePickAddStop();
          else if (action === 'open-gmaps') handlePickOpenGmaps();
          return;
        }

        if (action === 'start') handleSetStart();
        else if (action === 'dest') handleSetDestination();
      }
    });
  }, [
    handlePickAddStop,
    handlePickCancel,
    handlePickOpenGmaps,
    handleSetDestination,
    handleSetStart,
    ignoreNextClick,
    mapPick,
    mapPickAddedToRoute,
    photoState.photoLoading,
    photoState.photoUrl,
    pickPinElRef,
    routeBuilt
  ]);
}
