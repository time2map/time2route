import { MAP_PICK_MARKER_Z_INDEX } from '../../hooks/map/mapPaneConstants';

export function createPickPinElement(): HTMLDivElement {
  const pinEl = document.createElement('div');
  pinEl.className = 'map-pick-pin';
  pinEl.innerHTML = `<div class="map-pick-pin-dot"></div><div class="map-pick-pin-pulse"></div>`;
  pinEl.style.zIndex = String(MAP_PICK_MARKER_Z_INDEX);
  return pinEl;
}

export type MapPickPinOverlay = google.maps.OverlayView & {
  pinEl: HTMLDivElement;
  setPosition(position: google.maps.LatLngLiteral): void;
};

type MapPickPinOverlayCtor = new (position: google.maps.LatLngLiteral) => MapPickPinOverlay;

let mapPickPinOverlayCtor: MapPickPinOverlayCtor | null = null;

function getMapPickPinOverlayCtor(): MapPickPinOverlayCtor {
  mapPickPinOverlayCtor ??= class extends google.maps.OverlayView implements MapPickPinOverlay {
    readonly pinEl: HTMLDivElement;
    private position: google.maps.LatLngLiteral;

    constructor(position: google.maps.LatLngLiteral) {
      super();
      this.position = position;
      this.pinEl = createPickPinElement();
    }

    onAdd(): void {
      this.getPanes()?.overlayMouseTarget.appendChild(this.pinEl);
    }

    draw(): void {
      const projection = this.getProjection();
      if (!projection) {
        return;
      }

      const point = projection.fromLatLngToDivPixel(this.position);
      if (!point) {
        return;
      }

      this.pinEl.style.position = 'absolute';
      this.pinEl.style.left = `${point.x}px`;
      this.pinEl.style.top = `${point.y}px`;
      this.pinEl.style.transform = 'translate(-50%, -50%)';
      this.pinEl.style.pointerEvents = 'auto';
    }

    setPosition(position: google.maps.LatLngLiteral): void {
      this.position = position;
      this.draw();
    }

    onRemove(): void {
      this.pinEl.remove();
    }
  };

  return mapPickPinOverlayCtor;
}

/** Synchronous map pin — no marker library import; shows immediately on click. */
export function createMapPickPinOverlay(position: google.maps.LatLngLiteral): MapPickPinOverlay {
  return new (getMapPickPinOverlayCtor())(position);
}
