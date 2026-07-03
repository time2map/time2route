type LatLng = { lat: number; lng: number };
type LatLngWithViewport = LatLng & { viewport?: google.maps.LatLngBoundsLiteral };
type FlyMapToPlaceMode = 'auto' | 'viewport' | 'point';

const EARTH_RADIUS_M = 6371000;
/** Rough viewport around a searched place (city / neighborhood scale). */
const DEFAULT_AREA_RADIUS_M = 3200;
/** Ignore very broad place viewports (often city-level for POI results). */
const MAX_PLACE_VIEWPORT_DIAGONAL_M = 12000;

function boundsAroundPoint(lat: number, lng: number, radiusM: number): google.maps.LatLngBounds {
  const latDelta = (radiusM / EARTH_RADIUS_M) * (180 / Math.PI);
  const lngDelta = latDelta / Math.max(Math.cos((lat * Math.PI) / 180), 0.2);
  const bounds = new google.maps.LatLngBounds();
  bounds.extend({ lat: lat - latDelta, lng: lng - lngDelta });
  bounds.extend({ lat: lat + latDelta, lng: lng + lngDelta });
  return bounds;
}

function haversineDistanceM(from: LatLng, to: LatLng): number {
  const lat1 = (from.lat * Math.PI) / 180;
  const lat2 = (to.lat * Math.PI) / 180;
  const dLat = lat2 - lat1;
  const dLng = ((to.lng - from.lng) * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a));
}

function viewportToBoundsIfReasonable(
  viewport: google.maps.LatLngBoundsLiteral | undefined
): google.maps.LatLngBounds | null {
  if (!viewport) {
    return null;
  }

  const southWest = { lat: viewport.south, lng: viewport.west };
  const northEast = { lat: viewport.north, lng: viewport.east };
  const diagonalM = haversineDistanceM(southWest, northEast);
  if (diagonalM > MAX_PLACE_VIEWPORT_DIAGONAL_M) {
    return null;
  }

  return new google.maps.LatLngBounds(southWest, northEast);
}

function viewportToBounds(viewport: google.maps.LatLngBoundsLiteral | undefined): google.maps.LatLngBounds | null {
  if (!viewport) {
    return null;
  }

  return new google.maps.LatLngBounds(
    { lat: viewport.south, lng: viewport.west },
    { lat: viewport.north, lng: viewport.east }
  );
}

export function isAreaViewport(viewport: google.maps.LatLngBoundsLiteral | undefined): boolean {
  if (!viewport) {
    return false;
  }

  const southWest = { lat: viewport.south, lng: viewport.west };
  const northEast = { lat: viewport.north, lng: viewport.east };
  return haversineDistanceM(southWest, northEast) > MAX_PLACE_VIEWPORT_DIAGONAL_M;
}

function getMapAreaSearchFitPadding(map: google.maps.Map): google.maps.Padding {
  const isMobile = globalThis.window.matchMedia('(max-width: 768px)').matches;

  if (!isMobile) {
    return { top: 72, right: 32, bottom: 48, left: 32 };
  }

  const mapHeight = map.getDiv().getBoundingClientRect().height;
  const sheetElement = document.querySelector('.sidebar-mobile-sheet') as HTMLElement | null;
  const sheetHeight = sheetElement?.getBoundingClientRect().height ?? 0;
  const bottomPadding = Math.min(Math.max(sheetHeight + 24, 120), Math.round(mapHeight * 0.55));

  return { top: 72, right: 16, bottom: bottomPadding, left: 16 };
}

export function flyMapToPlace(
  map: google.maps.Map,
  place: LatLngWithViewport,
  radiusM = DEFAULT_AREA_RADIUS_M,
  mode: FlyMapToPlaceMode = 'auto'
): void {
  let viewportBounds: google.maps.LatLngBounds | null;
  if (mode === 'viewport') {
    viewportBounds = viewportToBounds(place.viewport);
  } else if (mode === 'point') {
    viewportBounds = null;
  } else {
    viewportBounds = viewportToBoundsIfReasonable(place.viewport);
  }

  const bounds = viewportBounds ?? boundsAroundPoint(place.lat, place.lng, radiusM);
  map.fitBounds(bounds, getMapAreaSearchFitPadding(map));

  // Keep POI close enough after fitBounds; 14 is too broad (city-level).
  const maxZoom = 17;
  const listener = map.addListener('idle', () => {
    listener.remove();
    const zoom = map.getZoom();
    if (zoom != null && zoom > maxZoom) {
      map.setZoom(maxZoom);
    }
  });
}
