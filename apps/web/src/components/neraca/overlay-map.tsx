"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Map as MlMap,
  NavigationControl,
  AttributionControl,
  setWorkerUrl,
  type GeoJSONSource,
  type LayerSpecification,
  type LngLatBoundsLike,
  type MapGeoJSONFeature,
} from "maplibre-gl";
import { cn } from "@/components/neraca/ui";

setWorkerUrl("/maplibre-gl-worker.mjs");

export type OverlayLayer = {
  id: string;
  data: GeoJSON.FeatureCollection | null;
  /** MapLibre layers drawn from this source; ids must be unique across the map. */
  layers: Omit<LayerSpecification, "source">[];
  visible?: boolean;
};

type Props = {
  overlays: OverlayLayer[];
  bounds: LngLatBoundsLike;
  onFeatureClick?: (layerId: string, feature: MapGeoJSONFeature) => void;
  clickableLayers?: string[];
  /** Layers that show `tooltip` under the pointer and set feature-state `hover` (usable in paint). */
  hoverLayers?: string[];
  tooltip?: (layerId: string, feature: MapGeoJSONFeature) => ReactNode;
  /** Called once with the new map, for markers the overlays cannot draw. */
  onMap?: (map: MlMap) => void;
  className?: string;
};

type Tip = { x: number; y: number; left: boolean; up: boolean; content: ReactNode };

// OpenStreetMap vector basemap, no API key. The overlays are fitted to the OSM coast (backend fit_coastline.py), so a
// basemap with another coastline (Esri, CARTO raster) leaves gaps along the shore. The style is a recoloured copy of
// OpenFreeMap "positron", kept local so the overlays still draw when the tile server is down.
const BASEMAP = "/map/basemap-style.json";

/** A light street basemap with GeoJSON overlays. Overlays are added in order (first = bottom). */
export function OverlayMap({
  overlays,
  bounds,
  onFeatureClick,
  clickableLayers = [],
  hoverLayers = [],
  tooltip,
  onMap,
  className,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MlMap | null>(null);
  const readyRef = useRef(false);
  const overlaysRef = useRef(overlays);
  const clickRef = useRef(onFeatureClick);
  const tooltipRef = useRef(tooltip);
  const hoveredRef = useRef<{ source: string; id: string | number } | null>(null);
  const dataRef = useRef(new Map<string, OverlayLayer["data"]>());
  const [tip, setTip] = useState<Tip | null>(null);
  overlaysRef.current = overlays;
  clickRef.current = onFeatureClick;
  tooltipRef.current = tooltip;

  const clearHover = (map: MlMap) => {
    if (hoveredRef.current && map.getSource(hoveredRef.current.source)) {
      map.setFeatureState(hoveredRef.current, { hover: false });
    }
    hoveredRef.current = null;
  };

  const sync = (map: MlMap) => {
    clearHover(map); // new data regenerates feature ids
    setTip(null);
    for (const overlay of overlaysRef.current) {
      const empty: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };
      const source = map.getSource(overlay.id) as GeoJSONSource | undefined;
      if (source && dataRef.current.get(overlay.id) !== overlay.data) source.setData(overlay.data ?? empty);
      else if (!source) map.addSource(overlay.id, { type: "geojson", data: overlay.data ?? empty, generateId: true });
      dataRef.current.set(overlay.id, overlay.data);
      for (const layer of overlay.layers) {
        if (!map.getLayer(layer.id)) map.addLayer({ ...layer, source: overlay.id } as LayerSpecification);
        map.setLayoutProperty(layer.id, "visibility", overlay.visible === false ? "none" : "visible");
      }
    }
  };

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new MlMap({
      container: containerRef.current,
      style: BASEMAP,
      bounds,
      fitBoundsOptions: { padding: 24 },
      attributionControl: false,
      // on phones the map sits in a scrolling page: one finger scrolls, two move the map
      cooperativeGestures: window.matchMedia("(width < 48rem)").matches,
    });
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    map.addControl(new AttributionControl({ compact: true }), "bottom-right");
    mapRef.current = map;
    onMap?.(map);
    map.on("load", () => {
      readyRef.current = true;
      sync(map);
      for (const id of clickableLayers) {
        map.on("click", id, (event) => {
          const feature = event.features?.[0];
          if (feature) clickRef.current?.(id, feature);
        });
        map.on("mouseenter", id, () => (map.getCanvas().style.cursor = "pointer"));
        map.on("mouseleave", id, () => (map.getCanvas().style.cursor = ""));
      }
      for (const id of hoverLayers) {
        map.on("mousemove", id, (event) => {
          const feature = event.features?.[0];
          if (!feature || feature.id === undefined) return;
          if (hoveredRef.current?.id !== feature.id || hoveredRef.current?.source !== feature.source) {
            clearHover(map);
            hoveredRef.current = { source: feature.source, id: feature.id };
            map.setFeatureState(hoveredRef.current, { hover: true });
          }
          const content = tooltipRef.current?.(id, feature);
          const canvas = map.getCanvas();
          const { x, y } = event.point;
          setTip(content ? { x, y, left: x > canvas.clientWidth - 300, up: y > canvas.clientHeight - 200, content } : null);
        });
        map.on("mouseleave", id, () => {
          clearHover(map);
          setTip(null);
        });
      }
    });
    return () => {
      map.remove();
      mapRef.current = null;
      readyRef.current = false;
    };
    // The map is created once; overlay changes go through the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (mapRef.current && readyRef.current) sync(mapRef.current);
  }, [overlays]);

  return (
    <div className={cn("relative h-full w-full overflow-hidden bg-sea", className)}>
      <div ref={containerRef} className="h-full w-full" />
      {tip && (
        <div
          className="pointer-events-none absolute z-30 w-max max-w-[280px] rounded-lg bg-surface px-3 py-2 text-[14px] leading-5 text-ink-2 shadow-pop"
          style={{
            left: tip.left ? undefined : tip.x + 14,
            right: tip.left ? `calc(100% - ${tip.x - 14}px)` : undefined,
            top: tip.up ? undefined : tip.y + 14,
            bottom: tip.up ? `calc(100% - ${tip.y - 14}px)` : undefined,
          }}
        >
          {tip.content}
        </div>
      )}
    </div>
  );
}
