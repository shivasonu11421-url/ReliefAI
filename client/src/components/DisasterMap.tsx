import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Box,
  Crosshair,
  Globe2,
  Layers,
  MapPin,
  Search,
} from 'lucide-react';
import { useLocationSearch, LocationSearchItem } from '../hooks/useLocationSearch';
import { escapeHtml } from '../utils/html';
import {
  DeliveryRoute,
  DisasterZone,
  EmergencyRequest,
  Shelter,
  Vehicle,
  Warehouse,
} from '../types';

type MapThemeKey = 'dark_radar' | 'satellite' | 'terrain' | 'street';
type AdminLevel = 'all' | 'state' | 'district' | 'mandal' | 'village';

const CARTO_API_KEY = (import.meta.env.VITE_CARTO_API_KEY || '').trim();

function withCartoApiKey(tileUrl: string): string {
  if (!CARTO_API_KEY || !tileUrl.includes('cartocdn.com')) {
    return tileUrl;
  }
  const [base, queryString = ''] = tileUrl.split('?');
  const params = new URLSearchParams(queryString);
  if (params.has('key')) {
    return tileUrl;
  }
  const separator = queryString.length > 0 ? '&' : '?';
  return `${base}${queryString ? `?${queryString}` : ''}${separator}key=${encodeURIComponent(CARTO_API_KEY)}`;
}

const MAP_THEMES: Record<
  MapThemeKey,
  { label: string; url: string; attribution: string; maxZoom: number }
> = {
  dark_radar: {
    label: 'Cyber Radar',
    url: withCartoApiKey('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'),
    attribution: '&copy; OpenStreetMap contributors, &copy; CARTO',
    maxZoom: 19,
  },
  satellite: {
    label: 'Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri World Imagery',
    maxZoom: 18,
  },
  terrain: {
    label: 'Terrain Topo',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors, &copy; OpenTopoMap',
    maxZoom: 17,
  },
  street: {
    label: 'OSM Street',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  },
};

type LocationSearchResult = LocationSearchItem;

interface DisasterMapProps {
  zones: DisasterZone[];
  shelters: Shelter[];
  warehouses: Warehouse[];
  requests: EmergencyRequest[];
  vehicles: Vehicle[];
  routes: DeliveryRoute[];
  heightClass?: string;
}

export const DisasterMap: React.FC<DisasterMapProps> = ({
  zones,
  shelters,
  warehouses,
  requests,
  vehicles,
  routes,
  heightClass = 'h-[430px]',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const pinLayerRef = useRef<L.LayerGroup | null>(null);

  const [mapTheme, setMapTheme] = useState<MapThemeKey>('dark_radar');
  const [is3DTilt, setIs3DTilt] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [adminLevel, setAdminLevel] = useState<AdminLevel>('all');
  const {
    results: searchResults,
    searching,
    showDropdown,
    setShowDropdown,
    dropdownRef: searchDropdownRef,
    searchNow: executeSearch,
    scheduleSearch,
  } = useLocationSearch();

  const [myLocation, setMyLocation] = useState<{ lat: number; lng: number; accuracy?: number } | null>(null);
  const [searchedPin, setSearchedPin] = useState<LocationSearchResult | null>(null);
  const [locationMsg, setLocationMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [21.5, 79.5],
      zoom: 5,
      zoomControl: true,
    });

    const theme = MAP_THEMES.dark_radar;
    const tileLayer = L.tileLayer(theme.url, {
      attribution: theme.attribution,
      maxZoom: theme.maxZoom,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    const pinGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    tileLayerRef.current = tileLayer;
    layerGroupRef.current = group;
    pinLayerRef.current = pinGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      layerGroupRef.current = null;
      pinLayerRef.current = null;
    };
  }, []);

  // Switch Map Tile Design cleanly without recreating map
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const theme = MAP_THEMES[mapTheme];
    tileLayerRef.current = L.tileLayer(theme.url, {
      attribution: theme.attribution,
      maxZoom: theme.maxZoom,
    }).addTo(map);
    tileLayerRef.current.bringToBack();
  }, [mapTheme]);

  // Render domain layers with glowing tactical markers
  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    // 1. Disaster Zones
    for (const z of zones) {
      const color =
        z.risk_level === 'critical'
          ? '#f43f5e'
          : z.risk_level === 'high'
          ? '#fb923c'
          : z.risk_level === 'medium'
          ? '#facc15'
          : '#38bdf8';

      L.circle([z.center_lat, z.center_lng], {
        radius: z.radius_km * 1000,
        color,
        fillColor: color,
        fillOpacity: 0.2,
        weight: 2,
        dashArray: z.zone_type === 'inaccessible' ? '6,6' : undefined,
      })
        .bindPopup(
          `<div class="relief-popup">
            <strong>${escapeHtml(z.name)}</strong><br/>
            <span style="color:#fb7185;font-weight:700">${escapeHtml(z.zone_type.toUpperCase())} (${escapeHtml(z.risk_level)})</span><br/>
            Confidence: <b>${Math.round(z.confidence * 100)}%</b><br/>
            Observed: ${escapeHtml(new Date(z.observed_at).toLocaleTimeString())}<br/>
            <em>${z.is_simulated ? '[SIMULATED ZONE DATA]' : '[LIVE SENSOR DATA]'}</em>
          </div>`
        )
        .addTo(group);
    }

    // 2. Delivery Routes
    for (const r of routes.slice(0, 6)) {
      try {
        const pts = JSON.parse(r.waypoints_json) as [number, number][];
        if (pts.length < 2) continue;
        const color =
          r.verification_status === 'verified_safe'
            ? '#10b981'
            : r.verification_status === 'caution_unverified'
            ? '#f59e0b'
            : '#ef4444';

        L.polyline(pts, {
          color,
          weight: r.is_alternative ? 4 : 3,
          dashArray: r.verification_status === 'verified_safe' ? undefined : '8,6',
          opacity: 0.92,
        })
          .bindPopup(
            `<div class="relief-popup">
              <strong>Route to ${escapeHtml(r.destination_region)}</strong><br/>
              Status: <b>${escapeHtml(r.verification_status.toUpperCase())}</b><br/>
              Distance: ${escapeHtml(r.distance_km)} km (~${escapeHtml(r.estimated_minutes)} min)<br/>
              ${r.is_alternative ? '<span style="color:#34d399">Alternative Safe Detour</span><br/>' : ''}
              <em>${r.is_simulated ? '[SIMULATED ROUTE]' : '[OSRM LIVE ROUTE]'}</em>
            </div>`
          )
          .addTo(group);
      } catch {
        // ignore invalid json
      }
    }

    // 3. Shelters
    for (const s of shelters) {
      L.circleMarker([s.lat, s.lng], {
        radius: 7,
        color: '#10b981',
        fillColor: '#34d399',
        fillOpacity: 0.9,
        weight: 2,
      })
        .bindPopup(
          `<div class="relief-popup">
            <strong>Shelter: ${escapeHtml(s.name)}</strong><br/>
            Occupancy: ${escapeHtml(s.current_occupancy)} / ${escapeHtml(s.capacity)} (${escapeHtml(s.status)})<br/>
            Verified: ${escapeHtml(new Date(s.verified_at).toLocaleTimeString())}
          </div>`
        )
        .addTo(group);
    }

    // 4. Warehouses
    for (const w of warehouses) {
      L.circleMarker([w.lat, w.lng], {
        radius: 8,
        color: '#60a5fa',
        fillColor: '#2563eb',
        fillOpacity: 0.95,
        weight: 2,
      })
        .bindPopup(
          `<div class="relief-popup">
            <strong>Warehouse: ${escapeHtml(w.name)}</strong><br/>
            Region: ${escapeHtml(w.region)}<br/>
            Status: ${escapeHtml(w.operational_status.toUpperCase())}
          </div>`
        )
        .addTo(group);
    }

    // 5. SOS Requests (Animated Pulse Icon for Critical)
    for (const req of requests.filter((r) => r.status !== 'duplicate' && r.status !== 'fulfilled')) {
      const sev = req.verified_severity || req.ai_severity;
      const isCrit = sev === 'critical';
      const iconHtml = isCrit
        ? `<div class="tactical-pulse-marker tactical-pulse-red"><span></span></div>`
        : `<div class="tactical-pulse-marker tactical-pulse-amber"><span></span></div>`;

      L.marker([req.approx_lat, req.approx_lng], {
        icon: L.divIcon({
          className: 'custom-tactical-icon',
          html: iconHtml,
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        }),
      })
        .bindPopup(
          `<div class="relief-popup">
            <strong>SOS ${escapeHtml(req.tracking_code)} (${escapeHtml(req.region)})</strong><br/>
            Severity: <b>${escapeHtml(sev.toUpperCase())}</b> ${req.verified_severity ? '(Verified)' : '(AI-Est.)'}<br/>
            People: ${escapeHtml(req.people_count)} (Vulnerable: ${escapeHtml(req.vulnerable_count)})<br/>
            Status: ${escapeHtml(req.status)}<br/>
            <em>Approximate location shown for privacy</em>
          </div>`
        )
        .addTo(group);
    }

    // 6. Vehicles
    for (const v of vehicles) {
      const color = v.status === 'breakdown' ? '#ef4444' : v.status === 'en_route' ? '#22d3ee' : '#c084fc';
      L.circleMarker([v.current_lat, v.current_lng], {
        radius: 7,
        color: '#0f172a',
        fillColor: color,
        fillOpacity: 1,
        weight: 2,
      })
        .bindPopup(
          `<div class="relief-popup">
            <strong>Vehicle: ${escapeHtml(v.call_sign)}</strong><br/>
            Type: ${escapeHtml(v.vehicle_type)} (${escapeHtml(v.capacity_kg)} kg)<br/>
            Status: <b>${escapeHtml(v.status.toUpperCase())}</b>
          </div>`
        )
        .addTo(group);
    }
  }, [zones, shelters, warehouses, requests, vehicles, routes]);

  // Render User Current Location + Searched Location Pins
  useEffect(() => {
    const pinGroup = pinLayerRef.current;
    if (!pinGroup) return;
    pinGroup.clearLayers();

    if (myLocation) {
      L.circle([myLocation.lat, myLocation.lng], {
        radius: Math.max(400, myLocation.accuracy || 600),
        color: '#22d3ee',
        fillColor: '#22d3ee',
        fillOpacity: 0.14,
        weight: 1.5,
      }).addTo(pinGroup);

      L.marker([myLocation.lat, myLocation.lng], {
        icon: L.divIcon({
          className: 'custom-tactical-icon',
          html: `<div class="tactical-pulse-marker tactical-pulse-cyan"><span></span></div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        }),
      })
        .bindPopup(
          `<div class="relief-popup">
            <strong>My Current Location (Browser GPS)</strong><br/>
            Lat: ${myLocation.lat.toFixed(5)}, Lng: ${myLocation.lng.toFixed(5)}<br/>
            ${myLocation.accuracy ? `Accuracy: ~${Math.round(myLocation.accuracy)}m` : ''}
          </div>`
        )
        .addTo(pinGroup)
        .openPopup();
    }

    if (searchedPin) {
      L.marker([searchedPin.lat, searchedPin.lng], {
        icon: L.divIcon({
          className: 'custom-tactical-icon',
          html: `<div class="tactical-pulse-marker tactical-pulse-pink"><span></span></div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        }),
      })
        .bindPopup(
          `<div class="relief-popup">
            <strong>${escapeHtml(searchedPin.name)}</strong><br/>
            ${escapeHtml(searchedPin.state)} • <span style="color:#f472b6;text-transform:uppercase">${escapeHtml(searchedPin.kind.replace(/_/g, ' '))}</span><br/>
            Lat: ${searchedPin.lat.toFixed(4)}, Lng: ${searchedPin.lng.toFixed(4)}<br/>
            <em>Source: ${escapeHtml(searchedPin.source || 'india_directory')}</em>
          </div>`
        )
        .addTo(pinGroup)
        .openPopup();
    }
  }, [myLocation, searchedPin]);

  const flyToLocation = (lat: number, lng: number, zoom = 11) => {
    mapRef.current?.flyTo([lat, lng], zoom, { duration: 1.0 });
  };

  const panByDirection = (dx: number, dy: number) => {
    mapRef.current?.panBy([dx, dy], { animate: true });
  };

  const handleLocateMe = () => {
    setLocationMsg(null);
    if (!navigator.geolocation) {
      setLocationMsg('Browser geolocation is unavailable on this device.');
      return;
    }
    setLocationMsg('Detecting your current GPS location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        };
        setMyLocation(loc);
        setLocationMsg(`Centered on your GPS location (${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)}).`);
        flyToLocation(loc.lat, loc.lng, 12);
      },
      (err) => {
        setLocationMsg(`Location permission denied or unavailable (${err.message}). Use search or India presets.`);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleQueryChange = (val: string) => {
    setSearchQuery(val);
    scheduleSearch(val, adminLevel, 240);
  };

  const handleLevelChange = (lvl: AdminLevel) => {
    setAdminLevel(lvl);
    executeSearch(searchQuery, lvl);
  };

  const handleSelectResult = (item: LocationSearchResult) => {
    setSearchedPin(item);
    setSearchQuery(item.name);
    setShowDropdown(false);
    setLocationMsg(`Focused on ${item.name} [${item.kind.toUpperCase()}] (${item.state}).`);
    flyToLocation(item.lat, item.lng, item.zoom || 11);
  };

  return (
    <div className="space-y-2.5 relative">
      {/* Location Search (State / District / Mandal / Village), My Location & Map Controls */}
      <div className="space-y-2 glass-panel rounded-xl p-2.5 relative z-[700]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              executeSearch(searchQuery, adminLevel);
            }}
            className="relative flex-1 min-w-[230px] flex gap-1.5"
          >
            <div ref={searchDropdownRef} className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-cyan-400 absolute left-3 top-2.5" aria-hidden="true" />
              <input
                type="text"
                aria-label="Search any State, District, Mandal, or Village in India"
                value={searchQuery}
                onFocus={() => executeSearch(searchQuery, adminLevel)}
                onChange={(e) => handleQueryChange(e.target.value)}
                placeholder="Search any State, District, Mandal, or Village in India..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-900/90 border border-slate-700 text-xs text-white focus:border-cyan-400 outline-none"
              />
              {showDropdown && (
                <div className="absolute left-0 right-0 top-10 rounded-xl border border-cyan-500/30 bg-[#081226]/95 backdrop-blur-xl shadow-2xl max-h-64 overflow-y-auto z-[800]">
                  {searchResults.length === 0 ? (
                    <div className="p-3 text-xs text-slate-400">
                      {searching ? 'Searching across India...' : 'No matching places found. Try another State, District, Mandal, or Village.'}
                    </div>
                  ) : (
                    searchResults.map((item, idx) => (
                      <button
                        key={`${item.name}-${idx}`}
                        type="button"
                        onClick={() => handleSelectResult(item)}
                        className="w-full text-left px-3 py-2 hover:bg-cyan-500/20 border-b border-slate-800/70 last:border-0 text-xs flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="flex items-center gap-2 text-slate-100 font-medium">
                          <MapPin className="w-3.5 h-3.5 text-pink-400 shrink-0" />
                          <span>
                            {item.name} <span className="text-slate-400 font-normal">({item.state})</span>
                          </span>
                        </span>
                        <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 shrink-0">
                          {item.kind.replace(/_/g, ' ')}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
            <button
              type="submit"
              disabled={searching}
              className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer"
            >
              {searching ? '...' : 'Search'}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={handleLocateMe}
              className="px-2.5 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-500/40 hover:bg-cyan-500/25 text-cyan-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Crosshair className="w-3.5 h-3.5" /> My Location
            </button>

            <button
              type="button"
              onClick={() => {
                setLocationMsg('Showing Overall India National Disaster & Supply Chain View.');
                flyToLocation(21.5, 79.5, 5);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-blue-500/15 border border-blue-500/40 hover:bg-blue-500/25 text-blue-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Globe2 className="w-3.5 h-3.5" /> Overall India
            </button>

            <button
              type="button"
              onClick={() => {
                setLocationMsg('Zoomed to Krishna-Guntur Delta Active Flood Zone.');
                flyToLocation(16.45, 80.66, 10);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/40 hover:bg-rose-500/25 text-rose-200 font-semibold cursor-pointer"
            >
              Delta Flood
            </button>

            <button
              type="button"
              onClick={() => setIs3DTilt((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg border font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                is3DTilt
                  ? 'bg-purple-500/20 border-purple-400/50 text-purple-200'
                  : 'bg-slate-900 border-slate-700 text-slate-300'
              }`}
            >
              <Box className="w-3.5 h-3.5" /> {is3DTilt ? '3D Tilt ON' : '2D Flat'}
            </button>
          </div>
        </div>

        {/* Administrative Level Filter + Map Style Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-800/70 text-[11px]">
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-slate-400 mr-1">Filter:</span>
            {(['all', 'state', 'district', 'mandal', 'village'] as AdminLevel[]).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => handleLevelChange(lvl)}
                className={`px-2 py-0.5 rounded-md border capitalize font-semibold cursor-pointer ${
                  adminLevel === lvl
                    ? 'bg-cyan-600/80 border-cyan-400 text-white'
                    : 'bg-slate-900/70 border-slate-700/80 text-slate-300 hover:border-slate-500'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <span className="text-slate-400 mr-1 flex items-center gap-1">
              <Layers className="w-3 h-3 text-cyan-400" /> Map Style:
            </span>
            {(Object.keys(MAP_THEMES) as MapThemeKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setMapTheme(key)}
                className={`px-2 py-0.5 rounded-md border font-semibold cursor-pointer ${
                  mapTheme === key
                    ? 'bg-indigo-600/80 border-indigo-400 text-white'
                    : 'bg-slate-900/70 border-slate-700/80 text-slate-300 hover:border-slate-500'
                }`}
              >
                {MAP_THEMES[key].label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {locationMsg && (
        <div className="text-[11px] text-cyan-300 px-1 flex items-center justify-between">
          <span>{locationMsg}</span>
          <button type="button" onClick={() => setLocationMsg(null)} className="text-slate-400 hover:text-white cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Redesigned Tactical Map Viewport */}
      <div
        role="region"
        aria-label="Interactive Predictive Disaster and Logistics Map"
        className="relative z-10 mt-1 rounded-2xl overflow-hidden border border-cyan-500/30 bg-[#050d1e] shadow-2xl shadow-cyan-950/50"
        style={{ perspective: '1400px' }}
      >
        <div
          className="transition-transform duration-500 ease-out"
          style={
            is3DTilt
              ? {
                  transform: 'rotateX(9deg)',
                  transformOrigin: 'center center',
                }
              : undefined
          }
        >
          <div ref={containerRef} className={`w-full ${heightClass}`} />
        </div>

        {/* Tactical Corner Reticle & Radar Grid Border */}
        <div className="pointer-events-none absolute inset-0 rounded-2xl border border-cyan-400/20 shadow-[inset_0_0_50px_rgba(6,182,212,0.12)]" />

        {/* On-Screen Arrow Pan Controls */}
        <div className="absolute bottom-3 right-3 z-[450] glass-panel rounded-xl p-1.5 grid grid-cols-3 gap-1 w-24">
          <div />
          <button
            type="button"
            onClick={() => panByDirection(0, -140)}
            title="Pan North (Up)"
            aria-label="Pan Map Up"
            className="p-1 rounded bg-slate-900/80 hover:bg-cyan-600 text-cyan-300 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <div />
          <button
            type="button"
            onClick={() => panByDirection(-140, 0)}
            title="Pan West (Left)"
            aria-label="Pan Map Left"
            className="p-1 rounded bg-slate-900/80 hover:bg-cyan-600 text-cyan-300 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => flyToLocation(21.5, 79.5, 5)}
            title="Reset to Overall India"
            aria-label="Center Map on India"
            className="p-1 rounded bg-slate-900/80 hover:bg-blue-600 text-blue-300 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <Globe2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => panByDirection(140, 0)}
            title="Pan East (Right)"
            aria-label="Pan Map Right"
            className="p-1 rounded bg-slate-900/80 hover:bg-cyan-600 text-cyan-300 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <div />
          <button
            type="button"
            onClick={() => panByDirection(0, 140)}
            title="Pan South (Down)"
            aria-label="Pan Map Down"
            className="p-1 rounded bg-slate-900/80 hover:bg-cyan-600 text-cyan-300 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <div />
        </div>

        <div className="absolute bottom-3 left-3 z-[400] glass-panel rounded-lg px-3 py-2 text-[11px] flex flex-wrap gap-3 text-slate-200 max-w-[70%]">
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" /> Critical SOS / Flood</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-blue-400 inline-block" /> Warehouse</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block" /> Shelter / Safe Route</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-cyan-400 inline-block" /> My GPS / Vehicle</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-pink-500 inline-block" /> Searched Place</span>
        </div>
      </div>
    </div>
  );
};
