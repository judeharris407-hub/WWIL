'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Tooltip, Polyline, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { unwrapLongitudes, splitRouteAtCurrentPosition } from '@/lib/routing';

interface AdminLocationMapProps {
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
  shipmentId?: string;
  routeCoords?: [number, number][];
  originCoords?: [number, number];
  destCoords?: [number, number];
}

// Ensures Leaflet recalculates its container pixel geometry after modal mount/animations
function MapSizeInvalidator() {
  const map = useMap();

  useEffect(() => {
    map.invalidateSize({ animate: false });
    const t1 = setTimeout(() => map.invalidateSize({ animate: false }), 60);
    const t2 = setTimeout(() => map.invalidateSize({ animate: false }), 280);

    const container = map.getContainer();
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && container) {
      observer = new ResizeObserver(() => {
        map.invalidateSize({ animate: false });
      });
      observer.observe(container);
    }

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      observer?.disconnect();
    };
  }, [map]);

  return null;
}

// Map Click Listener Component: clicking anywhere immediately places the preview pin
function MapClickEvents({ onMapClick }: { onMapClick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onMapClick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    },
  });
  return null;
}

// Fits initial route bounds when opening a shipment, without yanking the map during click/drag
function ViewportController({
  shipmentId,
  lat,
  lng,
  originCoords,
  destCoords,
}: {
  shipmentId?: string;
  lat: number;
  lng: number;
  originCoords?: [number, number];
  destCoords?: [number, number];
}) {
  const map = useMap();
  const initializedForIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (initializedForIdRef.current !== shipmentId) {
      initializedForIdRef.current = shipmentId;
      const points: [number, number][] = [[lat, lng]];
      if (originCoords) points.push(originCoords);
      if (destCoords) points.push(destCoords);

      if (points.length > 1) {
        try {
          const bounds = L.latLngBounds(points);
          map.fitBounds(bounds, { padding: [45, 45], maxZoom: 7, animate: false });
          return;
        } catch {
          // Fall back to setView below
        }
      }
      map.setView([lat, lng], 5, { animate: false });
    }
  }, [shipmentId, lat, lng, originCoords, destCoords, map]);

  useEffect(() => {
    // Only pan gently if the marker was moved outside the visible viewport (e.g. Reset to Origin or manual input)
    if (!map.getBounds().contains([lat, lng])) {
      map.panTo([lat, lng], { animate: true });
    }
  }, [lat, lng, map]);

  return null;
}

export default function AdminLocationMap({
  lat,
  lng,
  onChange,
  shipmentId,
  routeCoords,
  originCoords,
  destCoords,
}: AdminLocationMapProps) {
  const markerRef = useRef<L.Marker>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // Explicitly sync Leaflet marker position whenever lat/lng React state changes
  useEffect(() => {
    if (markerRef.current && Number.isFinite(lat) && Number.isFinite(lng)) {
      markerRef.current.setLatLng([lat, lng]);
    }
  }, [lat, lng]);

  // Compute clean unwrapped route directly from origin -> current pin -> destination
  // so dragging or clicking forward/backward always updates both legs accurately
  const { completedSegment, remainingSegment } = useMemo(() => {
    if (originCoords && destCoords) {
      return {
        completedSegment: unwrapLongitudes([originCoords, [lat, lng]]),
        remainingSegment: unwrapLongitudes([[lat, lng], destCoords]),
      };
    }

    if (routeCoords && routeCoords.length > 1) {
      const baseRoute = unwrapLongitudes(routeCoords);
      const split = splitRouteAtCurrentPosition(baseRoute, [lat, lng]);
      return {
        completedSegment: split.completedLeg,
        remainingSegment: split.remainingLeg,
      };
    }

    return { completedSegment: [], remainingSegment: [] };
  }, [routeCoords, originCoords, destCoords, lat, lng]);

  // Custom draggable marker icon
  const markerIcon = useMemo(() => {
    return L.divIcon({
      className: 'custom-admin-marker',
      html: `
        <div style="position: relative; width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; cursor: grab;">
          <span style="
            position: absolute;
            width: 44px;
            height: 44px;
            border-radius: 50%;
            background-color: rgba(37, 99, 235, 0.35);
            animation: beaconPulse 1.6s infinite ease-out;
            pointer-events: none;
          "></span>
          <div style="
            background-color: #2563EB;
            width: 28px;
            height: 28px;
            border-radius: 50%;
            border: 3px solid #FFFFFF;
            box-shadow: 0 0 15px rgba(37, 99, 235, 0.8);
            display: flex;
            align-items: center;
            justify-content: center;
            color: white;
            font-size: 11px;
            font-weight: bold;
            position: relative;
            z-index: 10;
          ">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/>
              <circle cx="12" cy="10" r="3" fill="#FFFFFF"/>
            </svg>
          </div>
        </div>
      `,
      iconSize: [44, 44],
      iconAnchor: [22, 22],
    });
  }, []);

  const originIcon = useMemo(() => {
    return L.divIcon({
      className: 'custom-admin-origin',
      html: `
        <div style="
          background-color: #2563EB;
          width: 26px;
          height: 26px;
          border-radius: 50%;
          border: 2px solid #FFFFFF;
          display: flex;
          align-items: center;
          justify-content: center;
          color: white;
          box-shadow: 0 2px 8px rgba(37,99,235,0.4);
        ">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 2a8 8 0 0 0-8 8c0 5.25 8 12 8 12s8-6.75 8-12a8 8 0 0 0-8-8z"/>
            <circle cx="12" cy="10" r="2.5" fill="#FFFFFF"/>
          </svg>
        </div>
      `,
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });
  }, []);

  const destIcon = useMemo(() => {
    return L.divIcon({
      className: 'custom-admin-dest',
      html: `
        <div style="
          background-color: #0F172A;
          width: 26px;
          height: 26px;
          border-radius: 50%;
          border: 2px solid #FFFFFF;
          display: flex;
          align-items: center;
          justify-content: center;
          color: white;
          box-shadow: 0 2px 8px rgba(15,23,42,0.4);
        ">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/>
            <line x1="4" y1="22" x2="4" y2="15"/>
          </svg>
        </div>
      `,
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });
  }, []);

  const eventHandlers = useMemo(
    () => ({
      dragend() {
        const marker = markerRef.current;
        if (marker != null) {
          const newPos = marker.getLatLng();
          onChangeRef.current(Number(newPos.lat.toFixed(6)), Number(newPos.lng.toFixed(6)));
        }
      },
    }),
    []
  );

  return (
    <div className="relative w-full h-[380px] rounded-xl overflow-hidden border border-slate-300 shadow-inner">
      <MapContainer
        center={[lat, lng]}
        zoom={5}
        scrollWheelZoom={true}
        touchZoom={true}
        className="w-full h-full cursor-crosshair"
      >
        {/* Esri World Street - free, keyless, zero watermarks */}
        <TileLayer
          attribution='Tiles &copy; Esri &mdash; Source: Esri, DeLorme, NAVTEQ, USGS, TomTom'
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}"
          maxZoom={19}
        />

        <MapSizeInvalidator />

        <ViewportController
          shipmentId={shipmentId}
          lat={lat}
          lng={lng}
          originCoords={originCoords}
          destCoords={destCoords}
        />

        <MapClickEvents
          onMapClick={(clickedLat, clickedLng) => {
            onChangeRef.current(clickedLat, clickedLng);
          }}
        />

        {/* 1. Completed Segment (Solid) */}
        {completedSegment.length > 1 && (
          <>
            <Polyline
              positions={completedSegment}
              interactive={false}
              pathOptions={{
                color: '#FFFFFF',
                weight: 5.5,
                opacity: 0.75,
              }}
            />
            <Polyline
              positions={completedSegment}
              interactive={false}
              pathOptions={{
                color: '#2563EB',
                weight: 4,
                opacity: 1.0,
              }}
            />
          </>
        )}

        {/* 2. Remaining Segment (Dashed) */}
        {remainingSegment.length > 1 && (
          <>
            <Polyline
              positions={remainingSegment}
              interactive={false}
              pathOptions={{
                color: '#FFFFFF',
                weight: 4.5,
                opacity: 0.5,
                dashArray: '6, 6',
              }}
            />
            <Polyline
              positions={remainingSegment}
              interactive={false}
              pathOptions={{
                color: '#2563EB',
                weight: 3,
                opacity: 0.85,
                dashArray: '6, 6',
              }}
            />
          </>
        )}

        {/* Origin Marker */}
        {originCoords && (
          <Marker position={originCoords} icon={originIcon} interactive={false} />
        )}

        {/* Destination Marker */}
        {destCoords && (
          <Marker position={destCoords} icon={destIcon} interactive={false} />
        )}

        {/* Draggable Active Waypoint Marker */}
        <Marker
          draggable={true}
          autoPan={true}
          zIndexOffset={1000}
          eventHandlers={eventHandlers}
          position={[lat, lng]}
          ref={markerRef}
          icon={markerIcon}
        >
          <Tooltip direction="top" offset={[0, -22]} opacity={0.95}>
            <span className="text-[11px] font-mono font-bold text-[#0F172A]">
              {shipmentId ? `${shipmentId}: ` : ''}
              {lat.toFixed(4)}°, {lng.toFixed(4)}°
            </span>
          </Tooltip>
        </Marker>
      </MapContainer>

      {/* Floating map hint */}
      <div className="absolute bottom-3 left-3 right-3 sm:right-auto z-[400] bg-slate-900/90 text-white backdrop-blur-md px-3 py-2 rounded-lg text-xs flex flex-wrap items-center justify-between gap-3 border border-slate-700 shadow-md pointer-events-none">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#2563EB] beacon-pulse"></span>
          <span>Click anywhere on map or drag pin to place shipment coordinates</span>
        </div>
        <div className="flex items-center gap-2.5 text-[10.5px] border-t sm:border-t-0 sm:border-l border-slate-700 pt-1 sm:pt-0 sm:pl-3">
          <span className="flex items-center gap-1 font-semibold text-white">
            <span className="w-3.5 h-1 bg-[#2563EB] rounded-full inline-block"></span> Solid (Completed)
          </span>
          <span className="flex items-center gap-1 font-semibold text-slate-300">
            <span className="w-3.5 h-0 border-t-2 border-dashed border-[#2563EB] inline-block"></span> Dashed (Remaining)
          </span>
        </div>
      </div>
    </div>
  );
}
