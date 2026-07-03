import { escapePlaceHtml, formatDistanceFromRoute, formatPlaceTypeLabel } from '../../utils/placeFormat';
import { resolvePlaceCategory } from '../../utils/poiTypes';
import type { InterestingPlace } from '../../utils/types';

function renderHoverTipRow(place: InterestingPlace): string {
  const categoryMeta = resolvePlaceCategory(place);
  const categoryLabel = formatPlaceTypeLabel(place.primaryType) || categoryMeta.label;
  const distanceLabel = formatDistanceFromRoute(place.distanceToRouteM);
  const segments: string[] = [];

  segments.push(`<span>${escapePlaceHtml(categoryLabel)}</span>`);

  if (distanceLabel) {
    segments.push(`<span>${escapePlaceHtml(distanceLabel)}</span>`);
  }

  return segments.join('<span>·</span>');
}

export function createPlaceHoverTip(place: InterestingPlace, markerColor: string): HTMLDivElement {
  const tip = document.createElement('div');
  tip.className = 'map-hover-tip';
  tip.innerHTML = `
    <div class="ht-name">
      <span class="ht-dot" style="background:${markerColor}"></span>
      <span>${escapePlaceHtml(place.name)}</span>
    </div>
    <div class="ht-row">${renderHoverTipRow(place)}</div>
    <div class="ht-arrow" aria-hidden="true"></div>
  `;
  return tip;
}
