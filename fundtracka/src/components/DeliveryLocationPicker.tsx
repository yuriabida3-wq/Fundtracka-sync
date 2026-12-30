import React, { useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { LocateFixed, MapPin, Search, Type } from 'lucide-react';

export interface SelectedDeliveryLocation {
  address: string;
  lat?: number;
  lng?: number;
  placeId?: string;
}

interface DeliveryLocationPickerProps {
  value: SelectedDeliveryLocation;
  onChange: (next: SelectedDeliveryLocation) => void;
  deliveryArea?: string;
}

const DEFAULT_CENTER = { lat: -1.2921, lng: 36.8219 }; // Nairobi, Kenya
const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

interface AutocompleteItem {
  id: string;
  mainText: string;
  secondaryText: string;
  fullText: string;
  placePrediction: google.maps.places.PlacePrediction;
}

function MapsPinWorkspace({
  value,
  onChange,
  deliveryArea,
  onFatalError,
}: DeliveryLocationPickerProps & { onFatalError: () => void }) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const [searchQuery, setSearchQuery] = useState(value.address || '');
  const [suggestions, setSuggestions] = useState<AutocompleteItem[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const debounceRef = useRef<number | null>(null);

  const markerPos =
    typeof value.lat === 'number' &&
    typeof value.lng === 'number' &&
    Number.isFinite(value.lat) &&
    Number.isFinite(value.lng)
      ? { lat: value.lat, lng: value.lng }
      : null;

  useEffect(() => {
    if (!placesLib || sessionTokenRef.current) return;
    try {
      sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
    } catch {
      onFatalError();
    }
  }, [placesLib, onFatalError]);

  useEffect(() => {
    if (!value.address && searchQuery) return;
    if (value.address && value.address !== searchQuery && !loadingSuggestions && suggestions.length === 0) {
      setSearchQuery(value.address);
    }
  }, [value.address]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!map || !markerPos) return;
    map.panTo(markerPos);
  }, [map, markerPos?.lat, markerPos?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => {
      if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
    };
  }, []);

  const handleSearchChange = (raw: string) => {
    setSearchQuery(raw);
    setLocationError(null);
    onChange({
      ...value,
      address: raw,
    });

    if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
    if (!placesLib || raw.trim().length < 2) {
      setSuggestions([]);
      return;
    }

    debounceRef.current = window.setTimeout(async () => {
      setLoadingSuggestions(true);
      try {
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const { suggestions: rawResults } =
          await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: raw.trim(),
            sessionToken: sessionTokenRef.current,
            includedRegionCodes: ['ke'],
            locationBias: {
              center: markerPos || DEFAULT_CENTER,
              radius: 40000,
            },
          });

        const parsed: AutocompleteItem[] = [];
        for (const item of rawResults || []) {
          const pred = item.placePrediction;
          if (!pred) continue;
          const mainText = pred.mainText?.text || pred.text?.text || '';
          const secondaryText = pred.secondaryText?.text || '';
          const fullText = pred.text?.text || [mainText, secondaryText].filter(Boolean).join(', ');
          if (!fullText) continue;
          parsed.push({
            id: pred.placeId || fullText,
            mainText,
            secondaryText,
            fullText,
            placePrediction: pred,
          });
        }
        setSuggestions(parsed.slice(0, 6));
      } catch {
        setSuggestions([]);
        setLocationError('Address suggestions are unavailable right now. You can type your address or tap the map.');
      } finally {
        setLoadingSuggestions(false);
      }
    }, 300);
  };

  const handleSelectSuggestion = async (item: AutocompleteItem) => {
    setSuggestions([]);
    setSearchQuery(item.fullText);
    setLocationError(null);
    try {
      const place = item.placePrediction.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location'],
      });
      const loc = place.location;
      const lat = loc ? Number(loc.lat().toFixed(6)) : value.lat;
      const lng = loc ? Number(loc.lng().toFixed(6)) : value.lng;
      const formatted = place.formattedAddress || item.fullText;
      setSearchQuery(formatted);
      onChange({
        address: formatted,
        lat,
        lng,
        placeId: place.id || item.placePrediction.placeId || undefined,
      });
      sessionTokenRef.current = placesLib
        ? new placesLib.AutocompleteSessionToken()
        : null;
      if (map && typeof lat === 'number' && typeof lng === 'number') {
        map.panTo({ lat, lng });
        map.setZoom(16);
      }
    } catch {
      onChange({
        address: item.fullText,
        placeId: item.placePrediction.placeId || undefined,
      });
    }
  };

  const handleMapClick = (ev: { detail?: { latLng?: { lat: number; lng: number } | null } }) => {
    const ll = ev.detail?.latLng;
    if (!ll) return;
    const lat = Number(ll.lat.toFixed(6));
    const lng = Number(ll.lng.toFixed(6));
    const fallbackLabel =
      value.address.trim() || `Pinned location (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
    onChange({
      address: fallbackLabel,
      lat,
      lng,
    });
    if (!searchQuery.trim()) setSearchQuery(fallbackLabel);
  };

  const handleMarkerDragEnd = (ev: google.maps.MapMouseEvent) => {
    if (!ev.latLng) return;
    const lat = Number(ev.latLng.lat().toFixed(6));
    const lng = Number(ev.latLng.lng().toFixed(6));
    onChange({
      ...value,
      address: value.address.trim() || `Pinned location (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
      lat,
      lng,
    });
  };

  const handleUseCurrentLocation = () => {
    setLocationError(null);
    if (!navigator.geolocation) {
      setLocationError('Location access is not supported on this device.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const nextAddr =
          value.address.trim() || `Current GPS pin (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
        setSearchQuery(nextAddr);
        onChange({
          address: nextAddr,
          lat,
          lng,
        });
        if (map) {
          map.panTo({ lat, lng });
          map.setZoom(16);
        }
        setLocating(false);
      },
      () => {
        setLocating(false);
        setLocationError('Could not read your GPS location. Check permissions or tap the map.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => handleSearchChange(e.target.value)}
          placeholder={
            deliveryArea
              ? `Search estate, road, or landmark (${deliveryArea})...`
              : 'Search estate, street, building, or landmark...'
          }
          className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950/70 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-400"
        />
        {loadingSuggestions && (
          <span className="text-[11px] text-slate-400 absolute right-3 top-1/2 -translate-y-1/2">
            Searching...
          </span>
        )}
        {suggestions.length > 0 && (
          <ul className="absolute z-30 left-0 right-0 mt-1.5 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden max-h-56 overflow-y-auto">
            {suggestions.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => handleSelectSuggestion(item)}
                  className="w-full text-left px-3 py-2.5 hover:bg-slate-800 border-b border-slate-800 last:border-b-0 flex items-start gap-2.5"
                >
                  <MapPin className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{item.mainText}</p>
                    {item.secondaryText && (
                      <p className="text-xs text-slate-400 truncate">{item.secondaryText}</p>
                    )}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-400">
          Tap the map or drag the pin to mark your exact drop-off gate.
        </p>
        <button
          type="button"
          onClick={handleUseCurrentLocation}
          disabled={locating}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-teal-300 border border-slate-700 disabled:opacity-60"
        >
          <LocateFixed className="w-3.5 h-3.5" />
          {locating ? 'Locating...' : 'Use my location'}
        </button>
      </div>

      <div className="h-60 w-full rounded-xl overflow-hidden border border-slate-700 bg-slate-950">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          defaultCenter={markerPos || DEFAULT_CENTER}
          defaultZoom={markerPos ? 16 : 12}
          gestureHandling="greedy"
          streetViewControl={false}
          mapTypeControl={false}
          fullscreenControl={false}
          onClick={handleMapClick}
          className="w-full h-full"
        >
          {markerPos && (
            <AdvancedMarker
              position={markerPos}
              draggable
              onDragEnd={handleMarkerDragEnd}
              title="Delivery drop-off pin"
            >
              <Pin background="#0D9488" borderColor="#115E59" glyphColor="#FFFFFF" />
            </AdvancedMarker>
          )}
        </GoogleMap>
      </div>

      {locationError && (
        <p className="text-xs text-amber-300">{locationError}</p>
      )}

      {markerPos && (
        <p className="text-[11px] font-mono text-slate-400">
          Pinned coordinates: {markerPos.lat.toFixed(5)}, {markerPos.lng.toFixed(5)}
        </p>
      )}
    </div>
  );
}

export function DeliveryLocationPicker({
  value,
  onChange,
  deliveryArea,
}: DeliveryLocationPickerProps) {
  const [mapsFailed, setMapsFailed] = useState(false);
  const canUseMaps = Boolean(MAPS_API_KEY) && !mapsFailed;
  const [mode, setMode] = useState<'type' | 'map'>(canUseMaps ? 'map' : 'type');
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const handleManualGps = () => {
    setGpsStatus(null);
    if (!navigator.geolocation) {
      setGpsStatus('GPS is not supported in this browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        onChange({
          ...value,
          address: value.address.trim() || `GPS pin (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
          lat,
          lng,
        });
        setGpsStatus(`Location pin attached (${lat.toFixed(5)}, ${lng.toFixed(5)}).`);
        setLocating(false);
      },
      () => {
        setLocating(false);
        setGpsStatus('Could not read GPS location. Type your estate, road, and landmark.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-semibold uppercase tracking-wide text-slate-300">
          Delivery location
        </label>
        <div className="inline-flex rounded-lg bg-slate-900 border border-slate-700 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setMode('type')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition-colors ${
              mode === 'type'
                ? 'bg-teal-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            Type address
          </button>
          <button
            type="button"
            onClick={() => setMode('map')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition-colors ${
              mode === 'map'
                ? 'bg-teal-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            Google Maps
          </button>
        </div>
      </div>

      {mode === 'map' && canUseMaps ? (
        <APIProvider
          apiKey={MAPS_API_KEY}
          language="en"
          region="KE"
          libraries={['marker', 'places']}
          onError={() => {
            setMapsFailed(true);
            setMode('type');
          }}
        >
          <MapsPinWorkspace
            value={value}
            onChange={onChange}
            deliveryArea={deliveryArea}
            onFatalError={() => {
              setMapsFailed(true);
              setMode('type');
            }}
          />
        </APIProvider>
      ) : (
        <div className="space-y-2.5">
          {mode === 'map' && !canUseMaps && (
            <p className="text-xs text-slate-300 bg-slate-800/70 border border-slate-700 rounded-xl px-3 py-2">
              Interactive map preview is not active on this storefront yet. Type your street, estate, or landmark below — or attach your GPS pin.
            </p>
          )}
          <textarea
            rows={2}
            value={value.address}
            onChange={(e) => onChange({ ...value, address: e.target.value })}
            placeholder={
              deliveryArea
                ? `Estate, road, building, house/apt no. (${deliveryArea})`
                : 'Estate, road, building name, floor or house number'
            }
            className="w-full px-3 py-2.5 rounded-xl bg-slate-950/70 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-400 resize-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleManualGps}
              disabled={locating}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-teal-300 border border-slate-700 disabled:opacity-60"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              {locating ? 'Getting GPS...' : 'Attach my GPS pin'}
            </button>
            {typeof value.lat === 'number' && typeof value.lng === 'number' && (
              <span className="text-[11px] font-mono text-slate-400">
                Pin: {value.lat.toFixed(5)}, {value.lng.toFixed(5)}
              </span>
            )}
          </div>
          {gpsStatus && <p className="text-xs text-slate-400">{gpsStatus}</p>}
        </div>
      )}
    </div>
  );
}
