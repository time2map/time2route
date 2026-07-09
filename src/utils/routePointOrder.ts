import { haversineDistanceMeters } from './routePolyline';
import type { LatLng, RouteIntermediatePoint } from './types';

type RouteEndpointPoint = LatLng & {
  address: string;
};

type RouteOrderCandidate =
  | {
      kind: 'destination';
      lat: number;
      lng: number;
      label: string;
      destinationPoint: RouteEndpointPoint;
    }
  | {
      kind: 'stop';
      lat: number;
      lng: number;
      label: string;
      stop: RouteIntermediatePoint;
    };

type OptimizedRoutePointOrder = {
  destinationPoint: RouteEndpointPoint;
  destinationLabel: string;
  intermediates: RouteIntermediatePoint[];
  changed: boolean;
};

const ROUTE_ORDER_EPSILON_M = 1;

type RouteOrderCostTables = {
  costs: number[][];
  parents: Array<Array<number | null>>;
};

function createDestinationStop(
  destinationPoint: RouteEndpointPoint,
  destinationLabel: string
): RouteIntermediatePoint {
  return {
    id: `destination-${destinationPoint.lat.toFixed(6)}-${destinationPoint.lng.toFixed(6)}`,
    name: destinationLabel || destinationPoint.address,
    lat: destinationPoint.lat,
    lng: destinationPoint.lng
  };
}

function areStopsSameOrder(first: RouteIntermediatePoint[], second: RouteIntermediatePoint[]) {
  if (first.length !== second.length) {
    return false;
  }

  return first.every((stop, index) => stop.id === second[index]?.id);
}

function relaxRouteOrderTransition(params: {
  costs: number[][];
  parents: Array<Array<number | null>>;
  distances: number[][];
  mask: number;
  last: number;
  next: number;
  currentCost: number;
}) {
  const { costs, parents, distances, mask, last, next, currentCost } = params;
  const nextMask = mask | (1 << next);
  const nextCost = currentCost + distances[last][next];

  if (nextCost + ROUTE_ORDER_EPSILON_M < costs[nextMask][next]) {
    costs[nextMask][next] = nextCost;
    parents[nextMask][next] = last;
  }
}

function buildRouteOrderCostTables(
  candidates: RouteOrderCandidate[],
  startDistances: number[],
  distances: number[][]
): RouteOrderCostTables {
  const count = candidates.length;
  const fullMask = (1 << count) - 1;
  const costs = Array.from({ length: 1 << count }, () =>
    new Array<number>(count).fill(Number.POSITIVE_INFINITY)
  );
  const parents = Array.from({ length: 1 << count }, () =>
    new Array<number | null>(count).fill(null)
  );

  for (let index = 0; index < count; index += 1) {
    costs[1 << index][index] = startDistances[index];
  }

  for (let mask = 1; mask <= fullMask; mask += 1) {
    for (let last = 0; last < count; last += 1) {
      const currentCost = costs[mask][last];
      if (!Number.isFinite(currentCost)) {
        continue;
      }

      for (let next = 0; next < count; next += 1) {
        if (mask & (1 << next)) {
          continue;
        }

        relaxRouteOrderTransition({
          costs,
          parents,
          distances,
          mask,
          last,
          next,
          currentCost
        });
      }
    }
  }

  return { costs, parents };
}

function chooseBestLastCandidate(candidates: RouteOrderCandidate[], costs: number[][]): number {
  const count = candidates.length;
  const fullMask = (1 << count) - 1;
  const currentDestinationIndex = candidates.findIndex((candidate) => candidate.kind === 'destination');
  let bestLast = Math.max(currentDestinationIndex, 0);
  let bestCost = costs[fullMask][bestLast];

  for (let index = 0; index < count; index += 1) {
    const cost = costs[fullMask][index];
    if (cost + ROUTE_ORDER_EPSILON_M < bestCost) {
      bestCost = cost;
      bestLast = index;
    }
  }

  return bestLast;
}

function reconstructRouteOrderIndexes(
  parents: Array<Array<number | null>>,
  fullMask: number,
  bestLast: number
): number[] {
  const orderedIndexes: number[] = [];
  let mask = fullMask;
  let last: number | null = bestLast;

  while (last != null) {
    orderedIndexes.push(last);
    const parent: number | null = parents[mask][last];
    mask &= ~(1 << last);
    last = parent;
  }

  orderedIndexes.reverse();
  return orderedIndexes;
}

function findShortestOpenRouteOrder(
  startPoint: LatLng,
  candidates: RouteOrderCandidate[]
): RouteOrderCandidate[] {
  const count = candidates.length;
  const fullMask = (1 << count) - 1;
  const distances = candidates.map((from) =>
    candidates.map((to) =>
      haversineDistanceMeters({ lat: from.lat, lng: from.lng }, { lat: to.lat, lng: to.lng })
    )
  );
  const startDistances = candidates.map((candidate) =>
    haversineDistanceMeters(startPoint, { lat: candidate.lat, lng: candidate.lng })
  );
  const { costs, parents } = buildRouteOrderCostTables(candidates, startDistances, distances);
  const bestLast = chooseBestLastCandidate(candidates, costs);
  const orderedIndexes = reconstructRouteOrderIndexes(parents, fullMask, bestLast);

  return orderedIndexes.map((index) => candidates[index]);
}

export function optimizeRoutePointOrder(params: {
  startPoint: LatLng | null;
  destinationPoint: RouteEndpointPoint | null;
  destinationLabel: string;
  intermediates: RouteIntermediatePoint[];
}): OptimizedRoutePointOrder | null {
  const { startPoint, destinationPoint, destinationLabel, intermediates } = params;

  if (!startPoint || !destinationPoint || intermediates.length === 0) {
    return null;
  }

  const candidates: RouteOrderCandidate[] = [
    {
      kind: 'destination',
      lat: destinationPoint.lat,
      lng: destinationPoint.lng,
      label: destinationLabel || destinationPoint.address,
      destinationPoint
    },
    ...intermediates.map(
      (stop): RouteOrderCandidate => ({
        kind: 'stop',
        lat: stop.lat,
        lng: stop.lng,
        label: stop.name || `${stop.lat.toFixed(5)}, ${stop.lng.toFixed(5)}`,
        stop
      })
    )
  ];

  const ordered = findShortestOpenRouteOrder(startPoint, candidates);
  const last = ordered.at(-1);

  if (!last) {
    return null;
  }

  const nextDestinationPoint =
    last.kind === 'destination'
      ? last.destinationPoint
      : {
          lat: last.lat,
          lng: last.lng,
          address: last.label
        };
  const nextDestinationLabel = last.label;
  const nextIntermediates = ordered.slice(0, -1).map((candidate) => {
    if (candidate.kind === 'stop') {
      return candidate.stop;
    }

    return createDestinationStop(candidate.destinationPoint, candidate.label);
  });

  const changed =
    last.kind !== 'destination' ||
    !areStopsSameOrder(intermediates, nextIntermediates);

  return {
    destinationPoint: nextDestinationPoint,
    destinationLabel: nextDestinationLabel,
    intermediates: nextIntermediates,
    changed
  };
}
