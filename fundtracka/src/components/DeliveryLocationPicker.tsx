import React, { useState } from 'react';
import { LocateFixed, MapPin, X } from 'lucide-react';

export interface SelectedDeliveryLocation {
  county: string;
  locationDetail: string;
  address: string;
  lat?: number;
  lng?: number;
}

interface DeliveryLocationPickerProps {
  value: SelectedDeliveryLocation;
  onChange: (next: SelectedDeliveryLocation) => void;
  deliveryArea?: string;
}

export const KENYA_COUNTIES = [
  'Nairobi',
  'Mombasa',
  'Kisumu',
  'Nakuru',
  'Kiambu',
  'Machakos',
  'Kajiado',
  'Uasin Gishu',
  'Kilifi',
  'Kwale',
  'Baringo',
  'Bomet',
  'Bungoma',
  'Busia',
  'Elgeyo-Marakwet',
  'Embu',
  'Garissa',
  'Homa Bay',
  'Isiolo',
  'Kakamega',
  'Kericho',
  'Kirinyaga',
  'Kisii',
  'Kitui',
  'Laikipia',
  'Lamu',
  'Makueni',
  'Mandera',
  'Marsabit',
  'Meru',
  'Migori',
  "Murang'a",
  'Nandi',
  'Narok',
  'Nyamira',
  'Nyandarua',
  'Nyeri',
  'Samburu',
  'Siaya',
  'Taita-Taveta',
  'Tana River',
  'Tharaka-Nithi',
  'Trans Nzoia',
  'Turkana',
  'Vihiga',
  'Wajir',
  'West Pokot',
] as const;

function composeAddress(county: string, locationDetail: string): string {
  const cleanDetail = locationDetail.trim();
  const cleanCounty = county.trim();
  if (cleanDetail && cleanCounty) {
    return `${cleanDetail}, ${cleanCounty} County`;
  }
  return cleanDetail || (cleanCounty ? `${cleanCounty} County` : '');
}

export function DeliveryLocationPicker({
  value,
  onChange,
  deliveryArea,
}: DeliveryLocationPickerProps) {
  const [locating, setLocating] = useState(false);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);

  const handleCountyChange = (county: string) => {
    onChange({
      ...value,
      county,
      address: composeAddress(county, value.locationDetail),
    });
  };

  const handleDetailChange = (locationDetail: string) => {
    onChange({
      ...value,
      locationDetail,
      address: composeAddress(value.county, locationDetail),
    });
  };

  const handleAttachGps = () => {
    setGeoNotice(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoNotice('GPS location is not supported in this browser. Your county and location text is enough.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setLocating(false);
        onChange({
          ...value,
          lat,
          lng,
          address: composeAddress(value.county, value.locationDetail),
        });
      },
      () => {
        setLocating(false);
        setGeoNotice('Could not read GPS location. Check browser permission or just type your estate and landmark.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleClearGps = () => {
    onChange({
      ...value,
      lat: undefined,
      lng: undefined,
    });
    setGeoNotice(null);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-semibold text-[#0B1026] dark:text-slate-200 flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-[#2563EB]" />
          Delivery Location
        </label>
        {deliveryArea && (
          <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[55%]">
            Area: {deliveryArea}
          </span>
        )}
      </div>

      <div className="space-y-2.5">
        <div>
          <label
            htmlFor="delivery-county"
            className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
          >
            County *
          </label>
          <select
            id="delivery-county"
            value={value.county}
            onChange={(e) => handleCountyChange(e.target.value)}
            required
            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-[#0B1026] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
          >
            <option value="">Select county...</option>
            {KENYA_COUNTIES.map((county) => (
              <option key={county} value={county}>
                {county}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="delivery-location-detail"
            className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
          >
            Town, estate, street &amp; landmark *
          </label>
          <input
            id="delivery-location-detail"
            type="text"
            value={value.locationDetail}
            onChange={(e) => handleDetailChange(e.target.value)}
            placeholder="e.g. Kilimani, Argwings Kodhek Rd, near Yaya Centre, Apt 4B"
            maxLength={180}
            required
            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-[#0B1026] dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <button
          type="button"
          onClick={handleAttachGps}
          disabled={locating}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-[#0B1026] dark:text-slate-200 transition disabled:opacity-60"
        >
          <LocateFixed className="w-3.5 h-3.5 text-[#0D9488]" />
          {locating ? 'Reading GPS...' : value.lat !== undefined ? 'Update GPS pin' : 'Attach GPS pin (optional)'}
        </button>

        {typeof value.lat === 'number' && typeof value.lng === 'number' && (
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono-num text-[#0D9488]">
            <span>
              {value.lat.toFixed(4)}, {value.lng.toFixed(4)}
            </span>
            <button
              type="button"
              onClick={handleClearGps}
              aria-label="Remove GPS pin"
              className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>

      {geoNotice && (
        <p className="text-[11px] text-amber-700 dark:text-amber-300">{geoNotice}</p>
      )}
    </div>
  );
}
