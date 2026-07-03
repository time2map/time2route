import { fetchInterestingPlaceById, parseMapPickPlaceId } from '../api/placeDetails';
import { getDistanceAlongPolylineMeters } from './routePolyline';
import { sortRouteStopsByPath } from './routeStopOrder';
import type { InterestingPlace, LatLng, RouteIntermediatePoint } from './types';

const MAX_ROUTE_STOPS = 10;

function placeToIntermediate(place: InterestingPlace, routePath: LatLng[]): RouteIntermediatePoint {
  const routeOrderM =
    place.routeOrderM ??
    (routePath.length >= 2
      ? Math.round(getDistanceAlongPolylineMeters({ lat: place.lat, lng: place.lng }, routePath))
      : undefined);

  return {
    id: place.id,
    name: place.name,
    lat: place.lat,
    lng: place.lng,
    routeOrderM
  };
}

export async function resolveRouteStopIdsFromUrl(
  stopIds: string[],
  interestingPlaces: InterestingPlace[],
  routePath: LatLng[]
): Promise<RouteIntermediatePoint[]> {
  if (stopIds.length === 0 || routePath.length < 2) {
    return [];
  }

  const placesById = new Map(interestingPlaces.map((place) => [place.id, place]));
  const resolved: RouteIntermediatePoint[] = [];
  const seenIds = new Set<string>();

  for (const id of stopIds.slice(0, MAX_ROUTE_STOPS)) {
    if (!id || seenIds.has(id)) {
      continue;
    }
    seenIds.add(id);

    const routePlace = placesById.get(id);
    if (routePlace) {
      resolved.push(placeToIntermediate(routePlace, routePath));
      continue;
    }

    const mapPickCoords = parseMapPickPlaceId(id);
    if (mapPickCoords) {
      resolved.push({
        id,
        name: 'Stop',
        lat: mapPickCoords.lat,
        lng: mapPickCoords.lng,
        routeOrderM: Math.round(getDistanceAlongPolylineMeters(mapPickCoords, routePath))
      });
      continue;
    }

    try {
      const fetched = await fetchInterestingPlaceById(id, {
        id,
        name: 'Stop',
        lat: 0,
        lng: 0
      });
      if (Number.isFinite(fetched.lat) && Number.isFinite(fetched.lng)) {
        resolved.push(placeToIntermediate(fetched, routePath));
      }
    } catch (error: unknown) {
      console.warn('Failed to resolve route stop from URL', id, error);
    }
  }

  return sortRouteStopsByPath(resolved, routePath);
}
