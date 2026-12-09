import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Box, Crosshair, Globe2, MapPin, Search } from 'lucide-react';
import { apiFetch } from '../services/api';
import {
  DeliveryRoute,
  DisasterZone,
  EmergencyRequest,
  Shelter,
  Vehicle,
  Warehouse,
} from '../types';

interface LocationSearchResult {
  name: string;
  state: string;
  lat: number;
  lng: number;
  kind: string;
  source: string;
}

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
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const pinLayerRef = useRef<L.LayerGroup | null>(null);

  const [is3DTilt, setIs3DTilt] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<LocationSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  const [myLocation, setMyLocation] = useState<{ lat: number; lng: number; accuracy?: number } | null>(null);
  const [searchedPin, setSearchedPin] = useState<LocationSearchResult | null>(null);
  const [locationMsg, setLocationMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [21.5, 79.5], // Centered to show overall India cleanly or zoom into regions
      zoom: 5,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    const pinGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;
    pinLayerRef.current = pinGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      pinLayerRef.current = null;
    };
  }, []);

  // Render domain layers
  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    // 1. Disaster Zones
    for (const z of zones) {
      const color =
        z.risk_level === 'critical'
          ? '#ef4444'
          : z.risk_level === 'high'
          ? '#f97316'
          : z.risk_level === 'medium'
          ? '#eab308'
          : '#38bdf8';

      L.circle([z.center_lat, z.center_lng], {
        radius: z.radius_km * 1000,
        color,
        fillColor: color,
        fillOpacity: 0.22,
        weight: 2,
        dashArray: z.zone_type === 'inaccessible' ? '6,6' : undefined,
      })
        .bindPopup(
          `<div style="color:#0f172a;font-size:12px;min-width:190px">
            <strong>${z.name}</strong><br/>
            <span style="color:#dc2626;font-weight:600">${z.zone_type.toUpperCase()} (${z.risk_level})</span><br/>
            Confidence: <b>${Math.round(z.confidence * 100)}%</b><br/>
            Observed: ${new Date(z.observed_at).toLocaleTimeString()}<br/>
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
          opacity: 0.9,
        })
          .bindPopup(
            `<div style="color:#0f172a;font-size:12px">
              <strong>Route to ${r.destination_region}</strong><br/>
              Status: <b>${r.verification_status.toUpperCase()}</b><br/>
              Distance: ${r.distance_km} km (~${r.estimated_minutes} min)<br/>
              ${r.is_alternative ? '<span>Alternative Safe Detour</span><br/>' : ''}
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
          `<div style="color:#0f172a;font-size:12px">
            <strong>Shelter: ${s.name}</strong><br/>
            Occupancy: ${s.current_occupancy} / ${s.capacity} (${s.status})<br/>
            Verified: ${new Date(s.verified_at).toLocaleTimeString()}
          </div>`
        )
        .addTo(group);
    }

    // 4. Warehouses
    for (const w of warehouses) {
      L.circleMarker([w.lat, w.lng], {
        radius: 8,
        color: '#3b82f6',
        fillColor: '#60a5fa',
        fillOpacity: 0.9,
        weight: 2,
      })
        .bindPopup(
          `<div style="color:#0f172a;font-size:12px">
            <strong>Warehouse: ${w.name}</strong><br/>
            Region: ${w.region}<br/>
            Status: ${w.operational_status.toUpperCase()}
          </div>`
        )
        .addTo(group);
    }

    // 5. SOS Requests
    for (const req of requests.filter((r) => r.status !== 'duplicate' && r.status !== 'fulfilled')) {
      const sev = req.verified_severity || req.ai_severity;
      const color = sev === 'critical' ? '#f43f5e' : sev === 'high' ? '#fb923c' : '#facc15';
      L.circleMarker([req.approx_lat, req.approx_lng], {
        radius: 9,
        color: '#fff',
        fillColor: color,
        fillOpacity: 0.95,
        weight: 2,
      })
        .bindPopup(
          `<div style="color:#0f172a;font-size:12px">
            <strong>SOS ${req.tracking_code} (${req.region})</strong><br/>
            Severity: <b>${sev.toUpperCase()}</b> ${req.verified_severity ? '(Verified)' : '(AI-Est.)'}<br/>
            People: ${req.people_count} (Vulnerable: ${req.vulnerable_count})<br/>
            Status: ${req.status}<br/>
            <em>Approximate location shown for privacy</em>
          </div>`
        )
        .addTo(group);
    }

    // 6. Vehicles
    for (const v of vehicles) {
      const color = v.status === 'breakdown' ? '#ef4444' : v.status === 'en_route' ? '#06b6d4' : '#a855f7';
      L.circleMarker([v.current_lat, v.current_lng], {
        radius: 7,
        color: '#0f172a',
        fillColor: color,
        fillOpacity: 1,
        weight: 2,
      })
        .bindPopup(
          `<div style="color:#0f172a;font-size:12px">
            <strong>Vehicle: ${v.call_sign}</strong><br/>
            Type: ${v.vehicle_type} (${v.capacity_kg} kg)<br/>
            Status: <b>${v.status.toUpperCase()}</b>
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

      L.circleMarker([myLocation.lat, myLocation.lng], {
        radius: 10,
        color: '#ffffff',
        fillColor: '#06b6d4',
        fillOpacity: 1,
        weight: 3,
      })
        .bindPopup(
          `<div style="color:#0f172a;font-size:12px">
            <strong>My Current Location (Browser GPS)</strong><br/>
            Lat: ${myLocation.lat.toFixed(5)}, Lng: ${myLocation.lng.toFixed(5)}<br/>
            ${myLocation.accuracy ? `Accuracy: ~${Math.round(myLocation.accuracy)}m` : ''}
          </div>`
        )
        .addTo(pinGroup)
        .openPopup();
    }

    if (searchedPin) {
      L.circleMarker([searchedPin.lat, searchedPin.lng], {
        radius: 10,
        color: '#ffffff',
        fillColor: '#ec4899',
        fillOpacity: 0.95,
        weight: 3,
      })
        .bindPopup(
          `<div style="color:#0f172a;font-size:12px">
            <strong>${searchedPin.name}</strong><br/>
            ${searchedPin.state} • (${searchedPin.kind.replace(/_/g, ' ')})<br/>
            Lat: ${searchedPin.lat.toFixed(4)}, Lng: ${searchedPin.lng.toFixed(4)}<br/>
            <em>Source: ${searchedPin.source}</em>
          </div>`
        )
        .addTo(pinGroup)
        .openPopup();
    }
  }, [myLocation, searchedPin]);

  const flyToLocation = (lat: number, lng: number, zoom = 11) => {
    mapRef.current?.flyTo([lat, lng], zoom, { duration: 1.1 });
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

  const handleSearch = async (e?: React.FormEvent, customQ?: string) => {
    e?.preventDefault();
    const q = (customQ ?? searchQuery).trim();
    setSearching(true);
    setShowDropdown(true);
    try {
      const res = await apiFetch<{ results: LocationSearchResult[] }>(
        `/locations/search?q=${encodeURIComponent(q)}`
      );
      setSearchResults(res.results);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleSelectResult = (item: LocationSearchResult) => {
    setSearchedPin(item);
    setSearchQuery(item.name);
    setShowDropdown(false);
    setLocationMsg(`Focused on ${item.name} (${item.state}).`);
    flyToLocation(item.lat, item.lng, item.kind === 'national_hub' ? 7 : 11);
  };

  return (
    <div className="space-y-2.5">
      {/* Location Search, My Location & Overall India Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 glass-panel rounded-xl p-2.5 relative z-[450]">
        <form onSubmit={(e) => handleSearch(e)} className="relative flex-1 min-w-[220px] flex gap-1.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-cyan-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => handleSearch(undefined, searchQuery)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                handleSearch(undefined, e.target.value);
              }}
              placeholder="Search any city, village, shelter, or zone in India..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-900/90 border border-slate-700 text-xs text-white focus:border-cyan-400 outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer"
          >
            {searching ? '...' : 'Search'}
          </button>

          {showDropdown && searchResults.length > 0 && (
            <div className="absolute left-0 right-0 top-10 rounded-xl border border-slate-700 bg-[#0b152b]/95 backdrop-blur-md shadow-2xl max-h-60 overflow-y-auto z-[500]">
              {searchResults.map((item, idx) => (
                <button
                  key={`${item.name}-${idx}`}
                  type="button"
                  onClick={() => handleSelectResult(item)}
                  className="w-full text-left px-3 py-2 hover:bg-cyan-500/15 border-b border-slate-800/70 last:border-0 text-xs flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="flex items-center gap-2 text-slate-100 font-medium">
                    <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span>
                      {item.name} <span className="text-slate-400 font-normal">({item.state})</span>
                    </span>
                  </span>
                  <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300">
                    {item.kind.replace(/_/g, ' ')}
                  </span>
                </button>
              ))}
            </div>
          )}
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

      {locationMsg && (
        <div className="text-[11px] text-cyan-300 px-1 flex items-center justify-between">
          <span>{locationMsg}</span>
          <button type="button" onClick={() => setLocationMsg(null)} className="text-slate-400 hover:text-white cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Map Viewport with Optional 3D Perspective Tilt */}
      <div
        className="relative rounded-xl overflow-hidden border border-cyan-500/25 bg-[#071022] shadow-2xl shadow-cyan-950/40"
        style={{ perspective: '1200px' }}
      >
        <div
          className="transition-transform duration-700 ease-out"
          style={
            is3DTilt
              ? {
                  transform: 'rotateX(16deg) scale(1.03)',
                  transformOrigin: 'center center',
                }
              : undefined
          }
        >
          <div ref={containerRef} className={`w-full ${heightClass}`} />
        </div>

        {/* Subtle 3D Tactical HUD Frame Overlay */}
        {is3DTilt && (
          <div className="pointer-events-none absolute inset-0 border-2 border-cyan-400/15 rounded-xl shadow-[inset_0_0_40px_rgba(6,182,212,0.12)]" />
        )}

        <div className="absolute bottom-3 left-3 z-[400] glass-panel rounded-lg px-3 py-2 text-[11px] flex flex-wrap gap-3 text-slate-200">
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
