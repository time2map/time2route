import { LocationIcon } from './icons/LocationIcon';

type MapMyLocationButtonProps = {
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
  attachedToSheet?: boolean;
};

export function MapMyLocationButton({
  onClick,
  disabled = false,
  loading = false,
  attachedToSheet = false
}: Readonly<MapMyLocationButtonProps>) {
  return (
    <div className={attachedToSheet ? 'map-sheet-location-btn' : 'map-float top-right'}>
      <button
        className={`map-float-btn${loading ? ' is-loading' : ''}`}
        type="button"
        onClick={onClick}
        disabled={disabled || loading}
        aria-label={loading ? 'Locating you' : 'My location'}
        aria-busy={loading}>
        <LocationIcon />
      </button>
    </div>
  );
}
