import type { RawPlace } from '../api/secrchPlacesAlongRoute';
import { getDistanceAlongPolylineMeters, polylineLengthMeters } from './routePolyline';
import type { ActivityMode, InterestingPlace, LatLng, PlaceCandidate } from './types';

const EXCLUDED_PRIMARY_TYPES = new Set(['cafe', 'restaurant']);
const MAX_PLACES = 40;
const TARGET_PLACE_COUNT = 20;
const SHORT_ROUTE_FILTER_DISTANCE_M = 1000;
const WALK_SHORT_MAX_DISTANCE_M = 120;
const WALK_MAX_DISTANCE_FROM_ROUTE_M = 450;
const BIKE_MAX_DISTANCE_FROM_ROUTE_M = 900;
const FALLBACK_MAX_DISTANCE_M = BIKE_MAX_DISTANCE_FROM_ROUTE_M;

const SCENIC_TYPE_SCORE: Record<string, number> = {
  observation_deck: 50,
  tourist_attraction: 45,
  park: 42,
  garden: 40,
  botanical_garden: 38,
  plaza: 36,
  monument: 34,
  historical_landmark: 32,
  amphitheatre: 30,
  performing_arts_theater: 22,
  church: 20,
  synagogue: 20,
  mosque: 20,
  art_gallery: 8,
  museum: 5
};

const DEPRIORITIZED_MUSEUM_TYPES = new Set([
  'museum',
  'art_museum',
  'history_museum',
  'art_gallery'
]);

function computePlacePreferenceScore(candidate: PlaceCandidate): number {
  const primaryType = candidate.primaryType ?? '';
  const typeScore = SCENIC_TYPE_SCORE[primaryType] ?? 15;
  const museumPenalty = DEPRIORITIZED_MUSEUM_TYPES.has(primaryType) ? 12 : 0;
  const photoBonus = candidate.photos?.length ? 4 : 0;
  const distancePenalty = candidate.distanceToRouteM / 35;

  return typeScore - museumPenalty + photoBonus - distancePenalty;
}

function comparePlaceCandidates(): (
  first: PlaceCandidate,
  second: PlaceCandidate
) => number {
  return (first, second) => {
    const scoreDiff = computePlacePreferenceScore(second) - computePlacePreferenceScore(first);
    if (scoreDiff !== 0) {
      return scoreDiff;
    }

    return first.distanceToRouteM - second.distanceToRouteM;
  };
}

function shouldShowPlace(place: Pick<InterestingPlace, 'primaryType'>): boolean {
  if (!place.primaryType) {
    return true;
  }

  return !EXCLUDED_PRIMARY_TYPES.has(place.primaryType);
}

/** Max distance from route polyline for a place to be included. */
export function getMaxDistanceFromRouteMeters(
  routeLengthMeters: number,
  activityMode: ActivityMode
): number {
  if (activityMode === 'bike') {
    return BIKE_MAX_DISTANCE_FROM_ROUTE_M;
  }

  if (routeLengthMeters <= SHORT_ROUTE_FILTER_DISTANCE_M) {
    return WALK_SHORT_MAX_DISTANCE_M;
  }

  return WALK_MAX_DISTANCE_FROM_ROUTE_M;
}

export function filterPlacesNearRoute(params: {
  places: RawPlace[];
  routePath: LatLng[];
  activityMode: ActivityMode;
}): InterestingPlace[] {
  const { places, routePath, activityMode } = params;

  if (places.length === 0 || routePath.length < 2) {
    return [];
  }

  const routeLengthMeters = polylineLengthMeters(routePath);
  const maxDistanceM = getMaxDistanceFromRouteMeters(routeLengthMeters, activityMode);

  const candidates = places.map((place) => rawPlaceToCandidate(place, routePath));

  const selected = selectPlacesNearRoute(
    candidates,
    maxDistanceM,
    comparePlaceCandidates()
  );

  return finalizeInterestingPlaces(selected, routePath);
}

function selectPlacesNearRoute(
  candidates: PlaceCandidate[],
  maxDistanceM: number,
  compareCandidates: (first: PlaceCandidate, second: PlaceCandidate) => number
): PlaceCandidate[] {
  const eligible = candidates.filter(shouldShowPlace);
  const inCorridor = eligible
    .filter((place) => place.distanceToRouteM <= maxDistanceM)
    .sort(compareCandidates);

  if (inCorridor.length > 0) {
    return inCorridor;
  }

  const fallbackMaxDistanceM = Math.max(FALLBACK_MAX_DISTANCE_M, maxDistanceM);

  return eligible
    .filter((place) => place.distanceToRouteM <= fallbackMaxDistanceM)
    .sort(compareCandidates)
    .slice(0, TARGET_PLACE_COUNT);
}

function rawPlaceToCandidate(place: RawPlace, routePath: LatLng[]): PlaceCandidate {
  const position = {
    lat: place.location?.latitude ?? 0,
    lng: place.location?.longitude ?? 0
  };

  return {
    id: place.id,
    name: place.displayName?.text ?? 'Place',
    position,
    primaryType: place.primaryType,
    photos: place.photos,
    distanceToRouteM: getDistanceToPolylineMeters(position, routePath),
    score: 0
  };
}

/** Recompute distance/order metrics for existing places after the route path changes. */
export function updateInterestingPlacesAlongRoute(
  places: InterestingPlace[],
  routePath: LatLng[]
): InterestingPlace[] {
  if (routePath.length < 2 || places.length === 0) {
    return places;
  }

  return places.map((place) => {
    const position = { lat: place.lat, lng: place.lng };
    return {
      ...place,
      distanceToRouteM: Math.round(getDistanceToPolylineMeters(position, routePath)),
      routeOrderM: Math.round(getDistanceAlongPolylineMeters(position, routePath))
    };
  });
}

function finalizeInterestingPlaces(
  candidates: PlaceCandidate[],
  routePath: LatLng[]
): InterestingPlace[] {
  return candidates
    .slice()
    .sort(comparePlaceCandidates())
    .slice(0, MAX_PLACES)
    .map((place) => ({
      id: place.id,
      name: place.name,
      lat: place.position.lat,
      lng: place.position.lng,
      primaryType: place.primaryType,
      photos: place.photos,
      distanceToRouteM: Math.round(place.distanceToRouteM),
      routeOrderM: Math.round(getDistanceAlongPolylineMeters(place.position, routePath)),
      score: Math.round(computePlacePreferenceScore(place) * 10) / 10
    }));
}

export function getDistanceToPolylineMeters(point: LatLng, path: LatLng[]): number {
  if (path.length < 2) {
    return Number.POSITIVE_INFINITY;
  }

  let minDistance = Number.POSITIVE_INFINITY;
  for (let i = 0; i < path.length - 1; i += 1) {
    const distance = distancePointToSegmentMeters(point, path[i], path[i + 1]);
    if (distance < minDistance) minDistance = distance;
  }
  return minDistance;
}

function distancePointToSegmentMeters(point: LatLng, segmentStart: LatLng, segmentEnd: LatLng): number {
  const origin = point;
  const p = toLocalMeters(point, origin);
  const a = toLocalMeters(segmentStart, origin);
  const b = toLocalMeters(segmentEnd, origin);

  const ab = {
    x: b.x - a.x,
    y: b.y - a.y
  };
  const ap = {
    x: p.x - a.x,
    y: p.y - a.y
  };

  const abLengthSquared = ab.x * ab.x + ab.y * ab.y;
  if (abLengthSquared === 0) {
    return Math.sqrt(ap.x * ap.x + ap.y * ap.y);
  }

  const t = Math.max(0, Math.min(1, (ap.x * ab.x + ap.y * ab.y) / abLengthSquared));

  const closest = {
    x: a.x + ab.x * t,
    y: a.y + ab.y * t
  };

  const dx = p.x - closest.x;
  const dy = p.y - closest.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function toLocalMeters(point: LatLng, origin: LatLng) {
  const earthRadiusM = 6371000;
  const latRad = degreesToRadians(origin.lat);
  return {
    x: degreesToRadians(point.lng - origin.lng) * earthRadiusM * Math.cos(latRad),
    y: degreesToRadians(point.lat - origin.lat) * earthRadiusM
  };
}

function degreesToRadians(value: number): number {
  return (value * Math.PI) / 180;
}
