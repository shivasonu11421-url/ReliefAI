import React, { useEffect, useRef, useState } from 'react';
import {
  AlertOctagon,
  Camera,
  CheckCircle2,
  MapPin,
  Mic,
  RefreshCw,
  Search,
  Send,
  Shield,
  Square,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import { CITIZEN_I18N, LangCode } from '../i18n/translations';
import { useLocationSearch } from '../hooks/useLocationSearch';
import { apiFetch } from '../services/api';
import { Shelter } from '../types';

interface QueuedSos {
  localId: string;
  region: string;
  description: string;
  peopleCount: number;
  vulnerableCount: number;
  requestedSupplies: string[];
  language: LangCode;
  lat: number;
  lng: number;
  locationPermission: boolean;
  queuedAt: string;
}

const OFFLINE_QUEUE_KEY = 'reliefai_offline_sos_queue';
const SHELTER_CACHE_KEY = 'reliefai_cached_shelters';
const MY_CODES_KEY = 'reliefai_citizen_tracking_codes';

export const CitizenPortal: React.FC<{ onSosSubmitted?: () => void }> = ({ onSosSubmitted }) => {
  const [lang, setLang] = useState<LangCode>('en');
  const t = CITIZEN_I18N[lang];

  const [offlineMode, setOfflineMode] = useState<boolean>(!navigator.onLine);
  const [queuedItems, setQueuedItems] = useState<QueuedSos[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const [myCodes, setMyCodes] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(MY_CODES_KEY) || '["SOS-LK-901"]');
    } catch {
      return ['SOS-LK-901'];
    }
  });

  const [region, setRegion] = useState('Lanka Island Villages');
  const {
    results: locResults,
    showDropdown: showLocDropdown,
    setShowDropdown: setShowLocDropdown,
    dropdownRef: locDropdownRef,
    searchNow: searchIndiaLocations,
    scheduleSearch: scheduleLocationSearch,
  } = useLocationSearch(offlineMode);

  const [description, setDescription] = useState('');
  const [peopleCount, setPeopleCount] = useState(4);
  const [vulnerableCount, setVulnerableCount] = useState(1);
  const [supplies, setSupplies] = useState<string[]>(['water', 'food']);
  const [shareLocation, setShareLocation] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({ lat: 16.462, lng: 80.715 });
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null);
  const [voiceName, setVoiceName] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState<{ trackingCode: string; aiSeverity: string } | null>(null);
  const [offlineQueuedMsg, setOfflineQueuedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [trackCode, setTrackCode] = useState('SOS-LK-901');
  const [trackResult, setTrackResult] = useState<{
    request: { tracking_code: string; region: string; status: string; ai_severity: string; verified_severity: string | null; requested_supplies: string[] };
    order: { status: string; eta_minutes: number | null } | null;
  } | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);

  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [sheltersFromCache, setSheltersFromCache] = useState(false);

  const loadShelters = async (lat = coords.lat, lng = coords.lng) => {
    try {
      const res = await apiFetch<{ shelters: Shelter[] }>(`/shelters/nearby?lat=${lat}&lng=${lng}`);
      setShelters(res.shelters);
      setSheltersFromCache(false);
      localStorage.setItem(SHELTER_CACHE_KEY, JSON.stringify({ data: res.shelters, cachedAt: new Date().toISOString() }));
    } catch {
      const cached = localStorage.getItem(SHELTER_CACHE_KEY);
      if (cached) {
        try {
          const parsed = JSON.parse(cached) as { data?: Shelter[] };
          if (Array.isArray(parsed.data)) {
            setShelters(parsed.data);
            setSheltersFromCache(true);
          }
        } catch {
          // Ignore malformed cached shelter payload
        }
      }
    }
  };

  useEffect(() => {
    loadShelters(coords.lat, coords.lng);
  }, [coords.lat, coords.lng]);

  useEffect(() => {
    const onOnline = () => setOfflineMode(false);
    const onOffline = () => setOfflineMode(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      if (mediaRecorderRef.current) {
        mediaRecorderRef.current.onstop = null;
        if (mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      }
      mediaStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      mediaStreamRef.current = null;
    };
  }, []);

  const rememberTrackingCode = (code: string) => {
    setMyCodes((prev) => {
      const next = Array.from(new Set([code, ...prev])).slice(0, 6);
      localStorage.setItem(MY_CODES_KEY, JSON.stringify(next));
      return next;
    });
  };

  const handleRegionInput = (val: string) => {
    setRegion(val);
    scheduleLocationSearch(val, 'all', 240);
  };

  const toggleSupply = (key: string) => {
    setSupplies((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const handleRequestGps = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setShareLocation(true);
        setError(null);
      },
      () => {
        setError('Location permission denied. Using approximate selected village/city area.');
      }
    );
  };

  const toggleVoiceRecording = async () => {
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mr = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      mr.onstop = () => {
        setVoiceBlob(new Blob(chunks, { type: 'audio/webm' }));
        setVoiceName('Recorded Voice SOS');
        stream.getTracks().forEach((tr) => tr.stop());
        mediaStreamRef.current = null;
      };
      mr.start();
      mediaRecorderRef.current = mr;
      setRecording(true);
    } catch {
      setError('Microphone unavailable in this browser. You can upload an audio clip or type your SOS details.');
    }
  };

  const saveToOfflineQueue = (item: QueuedSos) => {
    const next = [item, ...queuedItems];
    setQueuedItems(next);
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(next));
  };

  const submitSosPayload = async (isOneClick = false) => {
    setSubmitting(true);
    setError(null);
    setSubmitSuccess(null);
    setOfflineQueuedMsg(null);

    const finalDesc = isOneClick
      ? description.trim() || 'URGENT ONE-CLICK SOS: Immediate flood rescue, drinking water, and medical assistance needed.'
      : description.trim();

    if (finalDesc.length < 4) {
      setError('Please enter a short description or press One-Click Emergency SOS.');
      setSubmitting(false);
      return;
    }

    if (offlineMode) {
      saveToOfflineQueue({
        localId: `offline-${Date.now()}`,
        region,
        description: finalDesc,
        peopleCount,
        vulnerableCount,
        requestedSupplies: supplies,
        language: lang,
        lat: coords.lat,
        lng: coords.lng,
        locationPermission: shareLocation,
        queuedAt: new Date().toISOString(),
      });
      setDescription('');
      setOfflineQueuedMsg(`SOS saved locally to Offline Queue for ${region}. It will sync once connectivity returns.`);
      setSubmitting(false);
      return;
    }

    try {
      const fd = new FormData();
      fd.append('region', region);
      fd.append('description', finalDesc);
      fd.append('peopleCount', String(peopleCount));
      fd.append('vulnerableCount', String(vulnerableCount));
      fd.append('requestedSupplies', JSON.stringify(supplies));
      fd.append('language', lang);
      fd.append('lat', String(coords.lat));
      fd.append('lng', String(coords.lng));
      fd.append('locationPermission', String(shareLocation));
      if (photoFile) fd.append('photo', photoFile);
      if (voiceBlob) fd.append('voice', voiceBlob, voiceName || 'sos-voice.webm');

      const res = await apiFetch<{ trackingCode: string; aiSeverity: string }>('/sos', {
        method: 'POST',
        body: fd,
      });

      setSubmitSuccess(res);
      setTrackCode(res.trackingCode);
      rememberTrackingCode(res.trackingCode);
      setDescription('');
      setPhotoFile(null);
      setVoiceBlob(null);
      setVoiceName(null);
      onSosSubmitted?.();
    } catch {
      saveToOfflineQueue({
        localId: `offline-${Date.now()}`,
        region,
        description: finalDesc,
        peopleCount,
        vulnerableCount,
        requestedSupplies: supplies,
        language: lang,
        lat: coords.lat,
        lng: coords.lng,
        locationPermission: shareLocation,
        queuedAt: new Date().toISOString(),
      });
      setError('Connection failed. Saved to Offline Retry Queue.');
    } finally {
      setSubmitting(false);
    }
  };

  const syncOfflineQueue = async () => {
    if (queuedItems.length === 0) return;
    setSubmitting(true);
    const remaining: QueuedSos[] = [];
    for (const item of queuedItems) {
      try {
        const fd = new FormData();
        fd.append('region', item.region);
        fd.append('description', item.description);
        fd.append('peopleCount', String(item.peopleCount));
        fd.append('vulnerableCount', String(item.vulnerableCount));
        fd.append('requestedSupplies', JSON.stringify(item.requestedSupplies));
        fd.append('language', item.language);
        fd.append('lat', String(item.lat));
        fd.append('lng', String(item.lng));
        fd.append('locationPermission', String(item.locationPermission));
        fd.append('offlineQueued', 'true');
        const res = await apiFetch<{ trackingCode: string; aiSeverity: string }>('/sos', { method: 'POST', body: fd });
        setSubmitSuccess(res);
        setTrackCode(res.trackingCode);
        rememberTrackingCode(res.trackingCode);
      } catch {
        remaining.push(item);
      }
    }
    setQueuedItems(remaining);
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
    setSubmitting(false);
    onSosSubmitted?.();
  };

  const lookupTrackingCode = async (codeToLookup: string) => {
    setTrackError(null);
    setTrackResult(null);
    try {
      const res = await apiFetch<typeof trackResult>(`/sos/track/${encodeURIComponent(codeToLookup.trim())}`);
      setTrackResult(res);
    } catch (err) {
      setTrackError((err as Error).message);
    }
  };

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    await lookupTrackingCode(trackCode);
  };

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-6 space-y-6">
      {/* Header & Language / Offline Controls */}
      <div className="rounded-2xl border border-slate-800 bg-[#0b152b] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white">{t.title}</h2>
          <p className="text-sm text-slate-300 mt-1 flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
            {t.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-lg border border-slate-700 overflow-hidden bg-slate-900 text-xs font-semibold">
            {(['en', 'te', 'hi'] as LangCode[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                className={`px-3 py-1.5 cursor-pointer ${
                  lang === code ? 'bg-cyan-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {code === 'en' ? 'English' : code === 'te' ? 'తెలుగు' : 'हिन्दी'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setOfflineMode((v) => !v)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              offlineMode
                ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                : 'bg-slate-900 border-slate-700 text-slate-300'
            }`}
          >
            <WifiOff className="w-3.5 h-3.5" />
            {t.offlineMode}: {offlineMode ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {(offlineMode || queuedItems.length > 0) && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-amber-200">
            <strong>{t.offlineBanner}</strong> ({queuedItems.length} queued)
          </div>
          {!offlineMode && queuedItems.length > 0 && (
            <button
              type="button"
              onClick={syncOfflineQueue}
              className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> {t.syncQueue}
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: One-Click & Guided SOS Form */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-[#0b152b] p-5 space-y-5">
          <button
            type="button"
            disabled={submitting}
            onClick={() => submitSosPayload(true)}
            className="w-full py-4 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white font-extrabold text-lg tracking-wide shadow-lg shadow-rose-900/40 flex items-center justify-center gap-3 cursor-pointer"
          >
            <AlertOctagon className="w-6 h-6 animate-pulse" />
            {t.oneClickSos}
          </button>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div ref={locDropdownRef} className="md:col-span-1 relative">
              <label htmlFor="citizen-region-input" className="block text-xs font-medium text-slate-300 mb-1">{t.regionLabel}</label>
              <input
                id="citizen-region-input"
                type="text"
                value={region}
                onFocus={() => searchIndiaLocations(region)}
                onChange={(e) => handleRegionInput(e.target.value)}
                placeholder="Search State, District, Mandal, Village..."
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white focus:border-cyan-400 outline-none"
              />
              {showLocDropdown && locResults.length > 0 && (
                <div className="absolute left-0 right-0 top-16 rounded-xl border border-cyan-500/30 bg-[#081226]/95 backdrop-blur-xl shadow-2xl max-h-52 overflow-y-auto z-50">
                  {locResults.map((item, idx) => (
                    <button
                      key={`${item.name}-${idx}`}
                      type="button"
                      onClick={() => {
                        setRegion(`${item.name}, ${item.state}`);
                        setCoords({ lat: item.lat, lng: item.lng });
                        setShowLocDropdown(false);
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-cyan-500/20 border-b border-slate-800/70 last:border-0 text-xs flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="truncate text-slate-100">
                        {item.name} <span className="text-slate-400">({item.state})</span>
                      </span>
                      <span className="text-[10px] uppercase text-cyan-300 shrink-0">{item.kind}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div>
              <label htmlFor="citizen-people-input" className="block text-xs font-medium text-slate-300 mb-1">{t.peopleLabel}</label>
              <input
                id="citizen-people-input"
                type="number"
                min={1}
                value={peopleCount}
                onChange={(e) => setPeopleCount(Number(e.target.value))}
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label htmlFor="citizen-vulnerable-input" className="block text-xs font-medium text-slate-300 mb-1">{t.vulnerableLabel}</label>
              <input
                id="citizen-vulnerable-input"
                type="number"
                min={0}
                value={vulnerableCount}
                onChange={(e) => setVulnerableCount(Number(e.target.value))}
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div>
            <label htmlFor="citizen-desc-input" className="block text-xs font-medium text-slate-300 mb-1">{t.emergencyDesc}</label>
            <textarea
              id="citizen-desc-input"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g., Water rising fast, 6 people stranded on terrace, need drinking water and insulin..."
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2.5 text-sm text-white focus:border-cyan-500 outline-none"
            />
          </div>

          <div>
            <div className="text-xs font-medium text-slate-300 mb-2">{t.suppliesLabel}</div>
            <div className="flex flex-wrap gap-2">
              {Object.entries(t.supplies).map(([key, label]) => {
                const active = supplies.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleSupply(key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                      active
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleRequestGps}
              className={`px-3 py-2 rounded-lg text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
                shareLocation
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-cyan-500'
              }`}
            >
              <MapPin className="w-4 h-4" />
              {shareLocation ? `GPS Shared (~${coords.lat.toFixed(2)}, ${coords.lng.toFixed(2)})` : t.shareLocation}
            </button>

            <label className="px-3 py-2 rounded-lg text-xs font-semibold border border-slate-700 bg-slate-900 text-slate-200 hover:border-cyan-500 flex items-center gap-1.5 cursor-pointer">
              <Camera className="w-4 h-4 text-cyan-400" />
              {photoFile ? photoFile.name : t.uploadPhoto}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
              />
            </label>
            {photoFile && (
              <button
                type="button"
                onClick={() => setPhotoFile(null)}
                title="Remove photo"
                aria-label="Remove attached photo"
                className="p-1.5 rounded bg-slate-800 text-slate-300 hover:text-rose-400 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={toggleVoiceRecording}
              className={`px-3 py-2 rounded-lg text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
                recording
                  ? 'bg-rose-500/20 border-rose-500 text-rose-300'
                  : voiceBlob
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-900 border-slate-700 text-slate-200'
              }`}
            >
              {recording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-4 h-4 text-cyan-400" />}
              {recording ? t.stopVoice : voiceName || t.recordVoice}
            </button>

            <label className="px-3 py-2 rounded-lg text-xs font-semibold border border-slate-700 bg-slate-900 text-slate-200 hover:border-cyan-500 flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-cyan-400" />
              Audio File
              <input
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setVoiceBlob(f);
                    setVoiceName(f.name);
                  }
                }}
              />
            </label>
          </div>

          {error && <div role="alert" aria-live="assertive" className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">{error}</div>}

          {offlineQueuedMsg && (
            <div role="status" aria-live="polite" className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-200">
              {offlineQueuedMsg}
            </div>
          )}

          {submitSuccess && (
            <div role="status" aria-live="polite" className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-sm text-emerald-200 space-y-1">
              <div className="font-bold flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                SOS Received! Tracking Code: <span className="font-mono text-white">{submitSuccess.trackingCode}</span>
              </div>
              <div className="text-xs text-emerald-300">
                AI-Estimated Priority: <b>{submitSuccess.aiSeverity.toUpperCase()}</b> (Pending authorized responder verification).
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={submitting}
            onClick={() => submitSosPayload(false)}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            {submitting ? 'Sending...' : t.submitSos}
          </button>
        </div>

        {/* Right: Request Tracker & Nearby Shelters */}
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-800 bg-[#0b152b] p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">{t.trackTitle}</h3>
            <form onSubmit={handleTrack} className="flex gap-2">
              <label htmlFor="citizen-track-input" className="sr-only">{t.trackPlaceholder}</label>
              <input
                id="citizen-track-input"
                type="text"
                value={trackCode}
                onChange={(e) => setTrackCode(e.target.value)}
                placeholder={t.trackPlaceholder}
                className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white font-mono"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" /> {t.trackBtn}
              </button>
            </form>

            {myCodes.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {myCodes.map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => {
                      setTrackCode(code);
                      lookupTrackingCode(code);
                    }}
                    className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 hover:border-cyan-400 text-[11px] font-mono text-cyan-300 cursor-pointer"
                  >
                    {code}
                  </button>
                ))}
              </div>
            )}

            {trackError && <div className="text-xs text-rose-400">{trackError}</div>}
            {trackResult && (
              <div className="rounded-xl bg-slate-900/80 border border-slate-700 p-3 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="font-mono font-bold text-cyan-300">{trackResult.request.tracking_code}</span>
                  <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 font-semibold uppercase">
                    {trackResult.request.status}
                  </span>
                </div>
                <div className="text-slate-300">Area: {trackResult.request.region}</div>
                <div className="text-slate-300">
                  Severity: <b>{(trackResult.request.verified_severity || trackResult.request.ai_severity).toUpperCase()}</b>{' '}
                  {trackResult.request.verified_severity ? '(Responder Verified)' : '(AI-Estimated)'}
                </div>
                {trackResult.order && (
                  <div className="text-emerald-300 pt-1 border-t border-slate-800">
                    Relief Order: <b>{trackResult.order.status.toUpperCase()}</b>{' '}
                    {trackResult.order.eta_minutes ? `(ETA ~${trackResult.order.eta_minutes} min)` : ''}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#0b152b] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">{t.nearbyShelters}</h3>
              {sheltersFromCache && (
                <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">
                  CACHED
                </span>
              )}
            </div>
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {shelters.map((s) => (
                <div key={s.id} className="rounded-xl bg-slate-900/70 border border-slate-800 p-3 text-xs space-y-1">
                  <div className="flex justify-between items-start gap-2">
                    <span className="font-semibold text-slate-100">{s.name}</span>
                    <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-semibold uppercase text-[10px]">
                      {s.status}
                    </span>
                  </div>
                  <div className="text-slate-400">
                    {s.region} {s.distanceKm !== undefined ? `• ${s.distanceKm} km away` : ''}
                  </div>
                  <div className="text-slate-300">
                    Occupancy: {s.current_occupancy} / {s.capacity}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
