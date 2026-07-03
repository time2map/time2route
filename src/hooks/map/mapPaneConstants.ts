export const DEFAULT_MAP_CENTER: google.maps.LatLngLiteral = { lat: 41.3874, lng: 2.1686 };

/** Above place markers (max 300) and user location (50). */
export const MAP_PICK_MARKER_Z_INDEX = 1000;

/** Dev fallback when VITE_GOOGLE_MAPS_MAP_ID is unset; required for Advanced Markers. */
export const DEMO_GOOGLE_MAP_ID = '4504f8b37365c3d0';

export function resolveGoogleMapId(configured?: string): string {
  const trimmed = configured?.trim();
  return trimmed || DEMO_GOOGLE_MAP_ID;
}

/** Draw search-radius circles after route place search (debug). Set VITE_SHOW_NEARBY_SEARCH_CIRCLES=true in .env */
export function isNearbySearchCirclesEnabled(): boolean {
  return import.meta.env.VITE_SHOW_NEARBY_SEARCH_CIRCLES === 'true';
}
