import type { RawPlace } from './secrchPlacesAlongRoute';

export const NEARBY_INCLUDED_TYPES = [
  'tourist_attraction',
  'observation_deck',
  'historical_landmark',
  // 'museum',
  'monument',
  'park',
  'garden',
  'botanical_garden',
  'plaza',
  'church',
  'synagogue',
  'mosque',
  'art_gallery',
  'performing_arts_theater',
  'amphitheatre'
] as const;

const NEARBY_FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.location',
  'places.primaryType',
  'places.photos.name'
].join(',');

const NEARBY_MAX_RESULTS = 20;

function hasLocation(place: RawPlace): boolean {
  return (
    typeof place.location?.latitude === 'number' &&
    typeof place.location?.longitude === 'number'
  );
}

export async function searchNearbyPlaces(params: {
  lat: number;
  lng: number;
  radiusMeters: number;
  apiKey: string;
  languageCode?: string;
  regionCode?: string;
}): Promise<RawPlace[]> {
  const { lat, lng, radiusMeters, apiKey, languageCode = 'en', regionCode } = params;

  const response = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': NEARBY_FIELD_MASK
    },
    body: JSON.stringify({
      includedTypes: NEARBY_INCLUDED_TYPES,
      locationRestriction: {
        circle: {
          center: {
            latitude: lat,
            longitude: lng
          },
          radius: radiusMeters
        }
      },
      maxResultCount: NEARBY_MAX_RESULTS,
      rankPreference: 'POPULARITY',
      languageCode,
      regionCode,
      includeFutureOpeningBusinesses: false
    })
  });

  if (!response.ok) {
    const raw = await response.json().catch(() => ({}));
    throw new Error(`searchNearby failed: ${response.status} ${JSON.stringify(raw)}`);
  }

  const data = (await response.json()) as { places?: RawPlace[] };
  return (data.places ?? []).filter(hasLocation);
}
