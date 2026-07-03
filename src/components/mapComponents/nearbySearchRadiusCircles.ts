import type { NearbySearchCircle } from '../../utils/buildNearbyRouteSearchCircles';

const SEARCH_RADIUS_STROKE_WEIGHT = 2;
const CENTER_DOT_RADIUS_M = 10;

export function clearNearbySearchRadiusCircles(circles: google.maps.Circle[]): void {
  circles.forEach((circle) => {
    circle.setMap(null);
  });
}

export function renderNearbySearchRadiusCircles(
  map: google.maps.Map,
  searchCircles: NearbySearchCircle[]
): google.maps.Circle[] {
  const markers: google.maps.Circle[] = [];

  for (const searchCircle of searchCircles) {
    markers.push(
      new google.maps.Circle({
        map,
        center: searchCircle.center,
        radius: searchCircle.radiusMeters,
        strokeColor: '#60a5fa',
        strokeOpacity: searchCircle.coverageMode === 'sampled' ? 0.4 : 0.55,
        strokeWeight: SEARCH_RADIUS_STROKE_WEIGHT,
        fillColor: '#60a5fa',
        fillOpacity: searchCircle.coverageMode === 'sampled' ? 0.04 : 0.06,
        clickable: false,
        zIndex: 1
      })
    );

    markers.push(
      new google.maps.Circle({
        map,
        center: searchCircle.center,
        radius: CENTER_DOT_RADIUS_M,
        strokeColor: '#ffffff',
        strokeOpacity: 0.95,
        strokeWeight: 2,
        fillColor: '#3b82f6',
        fillOpacity: 0.95,
        clickable: false,
        zIndex: 3
      })
    );
  }

  return markers;
}
