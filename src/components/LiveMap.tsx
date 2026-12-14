import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { GeoPoint, Ride } from '../types';

interface LiveMapProps {
  heightClass?: string;
  origin?: GeoPoint | null;
  destination?: GeoPoint | null;
  rides?: Ride[];
  selectedRideId?: string | null;
  liveDriverPos?: { lat: number; lng: number } | null;
  livePassengerPos?: { lat: number; lng: number } | null;
  interactivePick?: boolean;
  onMapPick?: (lat: number, lng: number) => void;
  onSelectRide?: (rideId: string) => void;
}

function makePinIcon(color: string, label: string): L.DivIcon {
  return L.divIcon({
    className: 'custom-leaflet-pin',
    html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:${color};color:#fff;font-weight:700;font-size:11px;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35);">${label}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

export function LiveMap({
  heightClass = 'h-80',
  origin,
  destination,
  rides = [],
  selectedRideId,
  liveDriverPos,
  livePassengerPos,
  interactivePick = false,
  onMapPick,
  onSelectRide,
}: LiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const onMapPickRef = useRef(onMapPick);
  onMapPickRef.current = onMapPick;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [12.9516, 77.6412], // Bengaluru center
      zoom: 11,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    if (interactivePick) {
      map.on('click', (e: L.LeafletMouseEvent) => {
        onMapPickRef.current?.(
          Math.round(e.latlng.lat * 10000) / 10000,
          Math.round(e.latlng.lng * 10000) / 10000
        );
      });
    }

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, [interactivePick]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints: L.LatLngExpression[] = [];

    if (origin && Number.isFinite(origin.lat) && Number.isFinite(origin.lng)) {
      const m = L.marker([origin.lat, origin.lng], { icon: makePinIcon('#0d9488', 'A') }).bindPopup(
        `<strong>Pickup:</strong> ${origin.name}`
      );
      m.addTo(group);
      boundsPoints.push([origin.lat, origin.lng]);
    }

    if (destination && Number.isFinite(destination.lat) && Number.isFinite(destination.lng)) {
      const m = L.marker([destination.lat, destination.lng], { icon: makePinIcon('#0f172a', 'B') }).bindPopup(
        `<strong>Destination:</strong> ${destination.name}`
      );
      m.addTo(group);
      boundsPoints.push([destination.lat, destination.lng]);
    }

    if (origin && destination) {
      L.polyline(
        [
          [origin.lat, origin.lng],
          [destination.lat, destination.lng],
        ],
        { color: '#0d9488', weight: 4, opacity: 0.75, dashArray: '6, 8' }
      ).addTo(group);
    }

    rides.forEach((ride, idx) => {
      const isSelected = ride._id === selectedRideId;
      const lineColor = isSelected ? '#0d9488' : '#64748b';
      const weight = isSelected ? 4 : 2;

      L.polyline(
        [
          [ride.origin.lat, ride.origin.lng],
          [ride.destination.lat, ride.destination.lng],
        ],
        { color: lineColor, weight, opacity: isSelected ? 0.9 : 0.45 }
      ).addTo(group);

      const startMarker = L.marker([ride.origin.lat, ride.origin.lng], {
        icon: makePinIcon(isSelected ? '#0d9488' : '#334155', String(idx + 1)),
      }).bindPopup(
        `<div style="font-size:12px;">
          <strong>${ride.origin.name} → ${ride.destination.name}</strong><br/>
          ${ride.departureDate} · ${ride.departureTime} · ₹${ride.pricePerSeat}
        </div>`
      );
      startMarker.on('click', () => onSelectRide?.(ride._id));
      startMarker.addTo(group);

      boundsPoints.push([ride.origin.lat, ride.origin.lng], [ride.destination.lat, ride.destination.lng]);
    });

    if (liveDriverPos && Number.isFinite(liveDriverPos.lat) && Number.isFinite(liveDriverPos.lng)) {
      L.marker([liveDriverPos.lat, liveDriverPos.lng], {
        icon: makePinIcon('#0284c7', 'D'),
      })
        .bindPopup('<strong>Live Driver Location</strong>')
        .addTo(group);
      boundsPoints.push([liveDriverPos.lat, liveDriverPos.lng]);
    }

    if (livePassengerPos && Number.isFinite(livePassengerPos.lat) && Number.isFinite(livePassengerPos.lng)) {
      L.marker([livePassengerPos.lat, livePassengerPos.lng], {
        icon: makePinIcon('#d97706', 'P'),
      })
        .bindPopup('<strong>Live Passenger Location</strong>')
        .addTo(group);
      boundsPoints.push([livePassengerPos.lat, livePassengerPos.lng]);
    }

    if (boundsPoints.length >= 2) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [36, 36], maxZoom: 13 });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 13);
    }
  }, [origin, destination, rides, selectedRideId, liveDriverPos, livePassengerPos, onSelectRide]);

  return (
    <div
      ref={containerRef}
      className={`w-full ${heightClass} rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-100 dark:bg-slate-900`}
    />
  );
}
