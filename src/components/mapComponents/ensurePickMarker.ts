import { createMapPickPinOverlay, type MapPickPinOverlay } from './mapPickPinOverlay';

export function ensurePickMarker(
  map: google.maps.Map,
  position: google.maps.LatLngLiteral,
  pickOverlayRef: { current: MapPickPinOverlay | null },
  pickPinElRef: { current: HTMLDivElement | null }
): void {
  if (pickOverlayRef.current) {
    pickOverlayRef.current.setPosition(position);
    if (pickOverlayRef.current.getMap() !== map) {
      pickOverlayRef.current.setMap(map);
    }
    return;
  }

  const overlay = createMapPickPinOverlay(position);
  overlay.setMap(map);
  pickOverlayRef.current = overlay;
  pickPinElRef.current = overlay.pinEl;
}

export function syncPickPinLoading(pinEl: HTMLDivElement | null, isLoading: boolean): void {
  if (!pinEl) {
    return;
  }

  pinEl.classList.toggle('map-pick-pin--loading', isLoading);
}
