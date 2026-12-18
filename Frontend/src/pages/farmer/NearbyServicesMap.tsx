import { t } from "@/lib/skl/i18n";
import { useEffect, useRef } from "react";
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import L, { type Marker as LeafletMarker } from "leaflet";
import "leaflet/dist/leaflet.css";
import type { NearbyService } from "@/lib/skl/nearbyServices";
import { SERVICE_CATEGORIES } from "@/lib/skl/nearbyServices";

interface SelectedLocation {
  label: string;
  latitude: number;
  longitude: number;
  isCurrentLocation: boolean;
}

interface NearbyServicesMapProps {
  services: NearbyService[];
  location: SelectedLocation;
  viewCenter: [number, number];
  radiusKm: number;
  selectedServiceId: string | null;
  onSelectService: (service: NearbyService) => void;
}

const locationIcon = L.divIcon({
  className: "nearby-marker-icon",
  html: '<span class="nearby-location-pin" aria-hidden="true"></span>',
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

const currentLocationIcon = L.divIcon({
  className: "nearby-marker-icon",
  html: '<span class="nearby-current-pin" aria-hidden="true"></span>',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

function serviceIcon(selected: boolean) {
  return L.divIcon({
    className: "nearby-marker-icon",
    html: `<span class="nearby-service-pin${selected ? " nearby-service-pin-selected" : ""}" aria-hidden="true"><span>•</span></span>`,
    iconSize: [32, 38],
    iconAnchor: [16, 36],
  });
}

function MapController({
  viewCenter,
  radiusKm,
}: {
  viewCenter: [number, number];
  radiusKm: number;
}) {
  const map = useMap();
  useEffect(() => {
    const zoom = radiusKm <= 5 ? 13 : radiusKm <= 10 ? 12 : 11;
    map.setView(viewCenter, zoom, { animate: true });
  }, [map, radiusKm, viewCenter]);
  return null;
}

function ServiceMarker({
  service,
  selected,
  onSelect,
}: {
  service: NearbyService;
  selected: boolean;
  onSelect: (service: NearbyService) => void;
}) {
  const markerRef = useRef<LeafletMarker | null>(null);
  const category =
    service.categoryLabel ||
    SERVICE_CATEGORIES.find((item) => item.value === service.category)?.label ||
    service.category;
  const name = service.name || category;

  useEffect(() => {
    if (selected) markerRef.current?.openPopup();
  }, [selected]);

  return (
    <Marker
      ref={markerRef}
      position={[service.latitude, service.longitude]}
      icon={serviceIcon(selected)}
      eventHandlers={{ click: () => onSelect(service) }}
    >
      <Popup>
        <div className="min-w-36 space-y-1">
          <p className="font-semibold">{name}</p>
          <p>{category}</p>
          {service.address && <p>{service.address}</p>}
          {service.phone && <p>{service.phone}</p>}
          {service.website && <p>{service.website}</p>}
          {service.openingHours && <p>{service.openingHours}</p>}
          <p>{service.distanceKm.toFixed(1)}{t(" km away")}</p>
        </div>
      </Popup>
    </Marker>
  );
}

export function NearbyServicesMap({
  services,
  location,
  viewCenter,
  radiusKm,
  selectedServiceId,
  onSelectService,
}: NearbyServicesMapProps) {
  const position: [number, number] = [location.latitude, location.longitude];
  const maharashtraBounds = L.latLngBounds([15.6, 72.6], [22.1, 80.9]);

  return (
    <MapContainer
      center={viewCenter}
      zoom={13}
      scrollWheelZoom
      bounds={maharashtraBounds}
      maxBounds={maharashtraBounds}
      maxBoundsViscosity={0.8}
      className="h-[24rem] w-full sm:h-[30rem]"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <MapController viewCenter={viewCenter} radiusKm={radiusKm} />
      <Circle
        center={position}
        radius={radiusKm * 1000}
        pathOptions={{ color: "#2e7d32", fillColor: "#4caf50", fillOpacity: 0.08, weight: 1 }}
      />
      <Marker
        position={position}
        icon={location.isCurrentLocation ? currentLocationIcon : locationIcon}
      >
        <Popup>{location.isCurrentLocation ? t("Your current location") : t(location.label)}</Popup>
      </Marker>
      {services.map((service) => (
        <ServiceMarker
          key={service.id}
          service={service}
          selected={service.id === selectedServiceId}
          onSelect={onSelectService}
        />
      ))}
    </MapContainer>
  );
}
