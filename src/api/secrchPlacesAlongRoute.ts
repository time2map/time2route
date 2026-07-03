import { searchNearbyPlaces } from './searchNearbyPlaces';
import {
  buildNearbyRouteSearchCircles,
  type NearbySearchCircle
} from '../utils/buildNearbyRouteSearchCircles';
import type { ActivityMode, LatLng } from '../utils/types';

export type SearchPlacesAlongRouteResult = {
  places: RawPlace[];
  searchCircles: NearbySearchCircle[];
};

export type RawPlace = {
  id: string;
  displayName?: { text: string };
  formattedAddress?: string;
  location?: { latitude: number; longitude: number };
  primaryType?: string;
  googleMapsUri?: string;
  photos?: Array<{
    name: string;
  }>;
};

function dedupePlacesById(places: RawPlace[]): RawPlace[] {
  const seen = new Set<string>();
  const unique: RawPlace[] = [];

  for (const place of places) {
    if (seen.has(place.id)) {
      continue;
    }
    seen.add(place.id);
    unique.push(place);
  }

  return unique;
}

export async function searchPlacesAlongRoute({
  routePath,
  routeDistanceMeters,
  apiKey,
  activityMode,
  languageCode = 'en',
  regionCode
}: {
  routePath: LatLng[];
  routeDistanceMeters: number;
  apiKey: string;
  activityMode: ActivityMode;
  languageCode?: string;
  regionCode?: string;
}): Promise<SearchPlacesAlongRouteResult> {
  const searchCircles = buildNearbyRouteSearchCircles({
    routePath,
    routeDistanceMeters,
    activityMode
  });

  if (searchCircles.length === 0) {
    return { places: [], searchCircles: [] };
  }

  const results = await Promise.all(
    searchCircles.map((circle) =>
      searchNearbyPlaces({
        lat: circle.center.lat,
        lng: circle.center.lng,
        radiusMeters: circle.radiusMeters,
        apiKey,
        languageCode,
        regionCode
      })
    )
  );

  return {
    places: dedupePlacesById(results.flat()),
    searchCircles
  };
}
