import type { MapPickPoint } from '../../api/placeAutocomplete';
import { MAP_PICK_MARKER_Z_INDEX } from '../../hooks/map/mapPaneConstants';
import { escapePlaceHtml } from '../../utils/placeFormat';
import type { InterestingPlace } from '../../utils/types';

export type MapPickPopupPlanAction = 'close' | 'start' | 'dest';
export type MapPickPopupRouteAction = 'close' | 'add-stop' | 'open-gmaps';
export type MapPickPopupAction = MapPickPopupPlanAction | MapPickPopupRouteAction;

type SyncMapPickPopupParams = {
  pinEl: HTMLDivElement;
  pick: MapPickPoint | null;
  routeBuilt: boolean;
  isAddedToRoute?: boolean;
  marker?: google.maps.marker.AdvancedMarkerElement | null;
  photoUrl?: string;
  photoLoading?: boolean;
  onAction: (action: MapPickPopupAction) => void;
  onSuppressMapClick?: () => void;
};

function shouldShowPickAddress(pick: MapPickPoint): boolean {
  const address = pick.address.trim();
  const name = pick.name.trim();
  return address.length > 0 && address.toLowerCase() !== name.toLowerCase();
}

function renderPickActionsMarkup(routeBuilt: boolean, isAddedToRoute: boolean): string {
  if (routeBuilt) {
    const addStopClass = isAddedToRoute ? 'popup-addstop added' : 'popup-addstop';
    const addStopLabel = isAddedToRoute ? 'Added' : 'Add a stop';
    return `
      <div class="map-pick-popup-actions map-pick-popup-actions--route">
        <button type="button" class="${addStopClass}" data-action="add-stop">${addStopLabel}</button>
        <button type="button" class="popup-gmaps" data-action="open-gmaps">Google Maps</button>
      </div>
    `;
  }

  return `
    <div class="map-pick-popup-actions">
      <button type="button" class="map-pick-popup-btn start" data-action="start">Start</button>
      <button type="button" class="map-pick-popup-btn dest" data-action="dest">Destination</button>
    </div>
  `;
}

function renderPickPhotoMarkup(params: {
  photoUrl?: string;
  photoLoading?: boolean;
  placeName: string;
}): string {
  if (params.photoUrl) {
    return `<div class="map-pick-popup-photo"><img src="${escapePlaceHtml(params.photoUrl)}" alt="${escapePlaceHtml(params.placeName)}" class="map-pick-popup-photo-image" loading="lazy" /></div>`;
  }

  if (params.photoLoading) {
    return '<div class="map-pick-popup-photo"><div class="popup-thumb-skeleton" aria-hidden="true"></div></div>';
  }

  return '';
}

const CAPTURE_EVENT_OPTIONS: AddEventListenerOptions = { capture: true };

export function clearMapPickPopup(pinEl: HTMLDivElement): void {
  pinEl.querySelector('.map-pick-popup')?.remove();
}

function createMapPickPopup(params: {
  pick: MapPickPoint;
  routeBuilt: boolean;
  isAddedToRoute: boolean;
  photoUrl?: string;
  photoLoading?: boolean;
  onAction: (action: MapPickPopupAction) => void;
  onSuppressMapClick?: () => void;
}): HTMLDivElement {
  const { pick, routeBuilt, isAddedToRoute, photoUrl, photoLoading, onAction, onSuppressMapClick } = params;
  const addressMarkup = shouldShowPickAddress(pick)
    ? `<div class="map-pick-popup-address">${escapePlaceHtml(pick.address)}</div>`
    : '';

  const popup = document.createElement('div');
  popup.className = routeBuilt ? 'map-pick-popup map-pick-popup--route' : 'map-pick-popup';
  popup.innerHTML = `
    <button type="button" class="map-pick-popup-close" data-action="close" aria-label="Close popup">×</button>
    ${renderPickPhotoMarkup({ photoUrl, photoLoading, placeName: pick.name })}
    <div class="map-pick-popup-title">${escapePlaceHtml(pick.name)}</div>
    ${addressMarkup}
    ${renderPickActionsMarkup(routeBuilt, isAddedToRoute)}
  `;

  popup.addEventListener('click', (event) => {
    event.stopPropagation();

    const target = (event.target as HTMLElement).closest('[data-action]') as HTMLElement | null;
    if (!target) return;

    const action = target.dataset.action as MapPickPopupAction | undefined;
    if (!action) return;

    if (action !== 'open-gmaps') {
      onSuppressMapClick?.();
    }

    if (
      action === 'close' ||
      action === 'start' ||
      action === 'dest' ||
      action === 'add-stop' ||
      action === 'open-gmaps'
    ) {
      onAction(action);
    }
  });

  for (const eventName of ['touchstart', 'touchend', 'pointerdown', 'mousedown'] as const) {
    popup.addEventListener(eventName, (event) => {
      event.stopPropagation();
      const target = event.target;
      if (!(target instanceof Element)) {
        onSuppressMapClick?.();
        return;
      }

      const actionEl = target.closest('[data-action]') as HTMLElement | null;
      const action = actionEl?.dataset.action;
      if (action !== 'open-gmaps') {
        onSuppressMapClick?.();
      }
    }, CAPTURE_EVENT_OPTIONS);
  }

  return popup;
}

export function mapPickPointToInterestingPlace(pick: MapPickPoint): InterestingPlace {
  const placeId = pick.placeId ?? `map-pick-${pick.lat.toFixed(5)}-${pick.lng.toFixed(5)}`;

  return {
    id: placeId,
    name: pick.name,
    lat: pick.lat,
    lng: pick.lng,
    photos: pick.photos
  };
}

export function getGoogleMapsUrlFromMapPick(pick: MapPickPoint): string {
  const searchParams = new URLSearchParams({
    api: '1',
    query: `${pick.lat},${pick.lng}`
  });

  if (pick.placeId) {
    searchParams.set('query_place_id', pick.placeId);
  }

  return `https://www.google.com/maps/search/?${searchParams.toString()}`;
}

export function syncMapPickPopupOnPin({
  pinEl,
  pick,
  routeBuilt,
  isAddedToRoute = false,
  marker = null,
  photoUrl,
  photoLoading,
  onAction,
  onSuppressMapClick
}: SyncMapPickPopupParams): void {
  clearMapPickPopup(pinEl);

  if (!pick) {
    return;
  }

  if (marker) {
    marker.zIndex = MAP_PICK_MARKER_Z_INDEX;
  }

  pinEl.style.overflow = 'visible';
  pinEl.style.zIndex = String(MAP_PICK_MARKER_Z_INDEX);
  pinEl.appendChild(
    createMapPickPopup({
      pick,
      routeBuilt,
      isAddedToRoute,
      photoUrl,
      photoLoading,
      onAction,
      onSuppressMapClick
    })
  );
}
