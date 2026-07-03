import { useCallback, useState } from 'react';
import type { PlaceAutocompleteSelection } from '../api/placeAutocomplete';
import { useLocationInputWithDropdown } from '../hooks/useLocationInputWithDropdown';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { flyMapToPlace, isAreaViewport } from '../utils/flyMapToPlace';
import { LocationDropdown } from './LocationDropdown';

const MOBILE_MEDIA_QUERY = '(max-width: 768px)';

type MapAreaSearchProps = {
  map: google.maps.Map | null;
  onMapPickCancel?: () => void;
  onMapPickFromSearch?: (point: { lat: number; lng: number; name: string; address: string; placeId?: string }) => void;
  onMapPickClear?: () => void;
  onCollapseMobileSheet?: () => void;
};

function MapSearchIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="m16 16 5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function MapAreaSearch({
  map,
  onMapPickCancel,
  onMapPickFromSearch,
  onMapPickClear,
  onCollapseMobileSheet
}: Readonly<MapAreaSearchProps>) {
  const isMobile = useMediaQuery(MOBILE_MEDIA_QUERY);
  const [query, setQuery] = useState('');

  const handlePlaceSelect = useCallback(
    (place: PlaceAutocompleteSelection) => {
      if (!map) return;
      const areaLike = isAreaViewport(place.viewport);
      flyMapToPlace(map, place, undefined, areaLike ? 'viewport' : 'auto');
      setQuery(place.address ?? place.name);

      if (areaLike) {
        onMapPickClear?.();
        return;
      }

      onMapPickFromSearch?.({
        lat: place.lat,
        lng: place.lng,
        name: place.name,
        address: place.address ?? place.name,
        placeId: place.id
      });
    },
    [map, onMapPickClear, onMapPickFromSearch]
  );

  const {
    listboxId,
    inputRef,
    showDropdown,
    dropdownSuggestions,
    isLoading,
    highlightedIndex,
    selectSuggestion,
    highlightSuggestion,
    inputProps
  } = useLocationInputWithDropdown({
    inputId: 'map-area-search',
    value: query,
    map,
    onValueChange: setQuery,
    onPlaceSelect: handlePlaceSelect,
    onMapPickCancel
  });

  const handleClear = useCallback(() => {
    setQuery('');
    inputRef.current?.focus();
  }, [inputRef]);

  const handleFocus = () => {
    if (isMobile) {
      onCollapseMobileSheet?.();
    }
    inputProps.onFocus();
  };

  if (!map) {
    return null;
  }

  return (
    <div className="map-area-search-float">
      <div className="map-area-search" data-location-field="map-area-search">
        <span className="map-area-search-icon" aria-hidden="true">
          <MapSearchIcon />
        </span>
        <input
          ref={inputRef}
          id="map-area-search"
          value={query}
          onChange={(event) => inputProps.onChange(event.target.value)}
          onFocus={handleFocus}
          onPointerDown={inputProps.onPointerDown}
          onBlur={inputProps.onBlur}
          onKeyDown={inputProps.onKeyDown}
          placeholder="Search area on map"
          role="combobox"
          aria-label="Search area on map"
          aria-expanded={showDropdown}
          aria-controls={showDropdown ? listboxId : undefined}
          aria-autocomplete="list"
          autoComplete="off"
        />
        {query.trim().length > 0 ? (
          <button
            type="button"
            className="map-area-search-clear"
            aria-label="Clear search"
            onClick={handleClear}>
            ×
          </button>
        ) : null}
        <LocationDropdown
          listboxId={listboxId}
          inputId="map-area-search"
          visible={showDropdown}
          isLoading={isLoading}
          suggestions={dropdownSuggestions}
          highlightedIndex={highlightedIndex}
          onHighlight={highlightSuggestion}
          onSelect={selectSuggestion}
        />
      </div>
    </div>
  );
}
