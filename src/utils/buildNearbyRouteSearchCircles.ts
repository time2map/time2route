import { haversineDistanceMeters, polylineLengthMeters } from './routePolyline';
import type { ActivityMode, LatLng } from './types';

const MAX_NEARBY_ROUTE_REQUESTS = 3;
const SHORT_ROUTE_DISTANCE_M = 1000;
const LONG_ROUTE_DISTANCE_M = 20_000;

const NEARBY_ROUTE_CONFIG = {
  walk: {
    shortCorridorMeters: 100,
    minRadiusMeters: 140,
    maxShortRadiusMeters: 650,
    corridorMinMeters: 180,
    corridorMaxMeters: 450,
    targetRadiusMeters: 1800,
    maxRadiusMeters: 2500
  },
  bike: {
    shortCorridorMeters: 180,
    minRadiusMeters: 300,
    maxShortRadiusMeters: 1000,
    corridorMinMeters: 350,
    corridorMaxMeters: 850,
    targetRadiusMeters: 3200,
    maxRadiusMeters: 4500
  }
} as const;

export type NearbyRouteCircle = {
  center: LatLng;
  radiusMeters: number;
  coverageMode: 'full' | 'sampled';
};

/** @deprecated Use NearbyRouteCircle */
export type NearbySearchCircle = NearbyRouteCircle;

export function buildNearbyRouteSearchCircles(params: {
  routePath: LatLng[];
  routeDistanceMeters: number;
  activityMode: ActivityMode;
}): NearbyRouteCircle[] {
  const { routePath, routeDistanceMeters, activityMode } = params;

  if (routePath.length < 2 || routeDistanceMeters <= 0) {
    return [];
  }

  const config =
    activityMode === 'bike' ? NEARBY_ROUTE_CONFIG.bike : NEARBY_ROUTE_CONFIG.walk;

  if (routeDistanceMeters <= SHORT_ROUTE_DISTANCE_M) {
    return [
      buildCoverageCircle({
        points: routePath,
        corridorMeters: config.shortCorridorMeters,
        minRadiusMeters: config.minRadiusMeters,
        maxRadiusMeters: config.maxShortRadiusMeters
      })
    ];
  }

  const corridorMeters = resolveCorridorMeters(routeDistanceMeters, activityMode);

  const targetSegmentLength =
    2 * Math.max(300, config.targetRadiusMeters - corridorMeters);

  const segmentCount = clampInt(
    Math.ceil(routeDistanceMeters / targetSegmentLength),
    1,
    MAX_NEARBY_ROUTE_REQUESTS
  );

  const segments = splitRoutePathIntoSegments({
    routePath,
    routeDistanceMeters,
    segmentCount
  });

  return segments.map((segment) => {
    const segmentDistanceMeters = polylineLengthMeters(segment);

    const segmentCorridorMeters =
      segmentDistanceMeters <= SHORT_ROUTE_DISTANCE_M
        ? config.shortCorridorMeters
        : resolveCorridorMeters(segmentDistanceMeters, activityMode);

    return buildCoverageCircle({
      points: segment,
      corridorMeters: segmentCorridorMeters,
      minRadiusMeters: config.minRadiusMeters,
      maxRadiusMeters: config.maxRadiusMeters
    });
  });
}

function buildCoverageCircle(params: {
  points: LatLng[];
  corridorMeters: number;
  minRadiusMeters: number;
  maxRadiusMeters: number;
}): NearbyRouteCircle {
  const { points, corridorMeters, minRadiusMeters, maxRadiusMeters } = params;

  const center = getBoundsCenter(points);

  const footprintRadiusMeters = Math.max(
    ...points.map((point) => haversineDistanceMeters(center, point))
  );

  const rawRadiusMeters = footprintRadiusMeters + corridorMeters;

  return {
    center,
    radiusMeters: Math.round(clamp(rawRadiusMeters, minRadiusMeters, maxRadiusMeters)),
    coverageMode: rawRadiusMeters <= maxRadiusMeters ? 'full' : 'sampled'
  };
}

function resolveCorridorMeters(
  routeDistanceMeters: number,
  activityMode: ActivityMode
): number {
  const config =
    activityMode === 'bike' ? NEARBY_ROUTE_CONFIG.bike : NEARBY_ROUTE_CONFIG.walk;

  if (routeDistanceMeters >= LONG_ROUTE_DISTANCE_M) {
    return config.corridorMaxMeters;
  }

  const ratio = activityMode === 'bike' ? 0.06 : 0.08;

  return Math.round(
    clamp(
      routeDistanceMeters * ratio,
      config.corridorMinMeters,
      config.corridorMaxMeters
    )
  );
}

function splitRoutePathIntoSegments(params: {
  routePath: LatLng[];
  routeDistanceMeters: number;
  segmentCount: number;
}): LatLng[][] {
  const { routePath, segmentCount } = params;

  if (segmentCount <= 1) {
    return [routePath];
  }

  const segments: LatLng[][] = [];
  let restPath = routePath;

  for (let index = 0; index < segmentCount; index += 1) {
    if (index === segmentCount - 1) {
      if (restPath.length >= 2) {
        segments.push(restPath);
      }
      break;
    }

    const remainingSegments = segmentCount - index;
    const restDistanceMeters = polylineLengthMeters(restPath);
    const splitDistanceMeters = restDistanceMeters / remainingSegments;

    const [head, tail] = splitRoutePathByDistance({
      routePath: restPath,
      splitDistanceMeters
    });

    if (head.length >= 2) {
      segments.push(head);
    }

    restPath = tail;

    if (restPath.length < 2) {
      break;
    }
  }

  return segments.slice(0, MAX_NEARBY_ROUTE_REQUESTS);
}

function splitRoutePathByDistance(params: {
  routePath: LatLng[];
  splitDistanceMeters: number;
}): [LatLng[], LatLng[]] {
  const { routePath, splitDistanceMeters } = params;

  let travelled = 0;
  const first: LatLng[] = [routePath[0]];

  for (let i = 0; i < routePath.length - 1; i += 1) {
    const start = routePath[i];
    const end = routePath[i + 1];

    const segmentDistance = haversineDistanceMeters(start, end);

    if (travelled + segmentDistance < splitDistanceMeters) {
      first.push(end);
      travelled += segmentDistance;
      continue;
    }

    const t = clamp((splitDistanceMeters - travelled) / segmentDistance, 0, 1);

    const splitPoint: LatLng = {
      lat: start.lat + (end.lat - start.lat) * t,
      lng: start.lng + (end.lng - start.lng) * t
    };

    first.push(splitPoint);

    return [first, [splitPoint, ...routePath.slice(i + 1)]];
  }

  return [routePath, []];
}

function getBoundsCenter(points: LatLng[]): LatLng {
  const latValues = points.map((point) => point.lat);
  const lngValues = points.map((point) => point.lng);

  return {
    lat: (Math.min(...latValues) + Math.max(...latValues)) / 2,
    lng: (Math.min(...lngValues) + Math.max(...lngValues)) / 2
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function clampInt(value: number, min: number, max: number): number {
  return Math.round(clamp(value, min, max));
}
