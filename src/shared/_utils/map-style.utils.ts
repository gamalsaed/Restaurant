import type { ExpressionSpecification, StyleSpecification } from "maplibre-gl";
import { mapTilerKey } from "./geocoding.utils";

// Map colors only, the rest of the page uses the design system
const colors = {
  land: "#F0EBE1",
  water: "#C8DFDB",
  park: "#D6E0C6",
  road: "#FFFFFF",
  roadEdge: "#DDD3C5",
  mainRoad: "#E9BE80",
  text: "#6F5750",
};

const mainRoads: ExpressionSpecification = [
  "match",
  ["get", "class"],
  ["motorway", "trunk", "primary"],
  true,
  false,
];
const smallRoads: ExpressionSpecification = [
  "match",
  ["get", "class"],
  ["secondary", "tertiary", "minor", "service"],
  true,
  false,
];

function roadWidth(small: number, large: number): ExpressionSpecification {
  return ["interpolate", ["exponential", 1.5], ["zoom"], 10, small, 18, large];
}

const line = { "line-cap": "round", "line-join": "round" } as const;

// Our own few layers on MapTiler Planet v4, their ready styles are too busy for this design
export function getMapStyle(locale: string): StyleSpecification {
  const name: ExpressionSpecification = ["coalesce", ["get", `name:${locale}`], ["get", "name"]];
  const labelPaint = {
    "text-color": colors.text,
    "text-halo-color": colors.land,
    "text-halo-width": 1.5,
  };
  const font = ["Noto Sans Regular"];

  return {
    version: 8,
    glyphs: `https://api.maptiler.com/fonts/{fontstack}/{range}.pbf?key=${mapTilerKey}`,
    sources: {
      planet: {
        type: "vector",
        url: `https://api.maptiler.com/tiles/v4/tiles.json?key=${mapTilerKey}`,
      },
    },
    layers: [
      { id: "land", type: "background", paint: { "background-color": colors.land } },
      {
        id: "grass",
        type: "fill",
        source: "planet",
        "source-layer": "grass",
        paint: { "fill-color": colors.park },
      },
      {
        id: "forest",
        type: "fill",
        source: "planet",
        "source-layer": "forest",
        paint: { "fill-color": colors.park },
      },
      {
        id: "water",
        type: "fill",
        source: "planet",
        "source-layer": "water",
        filter: ["==", ["geometry-type"], "Polygon"],
        paint: { "fill-color": colors.water },
      },
      {
        id: "small-road-edge",
        type: "line",
        source: "planet",
        "source-layer": "road",
        filter: smallRoads,
        layout: line,
        paint: { "line-color": colors.roadEdge, "line-width": roadWidth(1, 22) },
      },
      {
        id: "small-road",
        type: "line",
        source: "planet",
        "source-layer": "road",
        filter: smallRoads,
        layout: line,
        paint: { "line-color": colors.road, "line-width": roadWidth(0.5, 19) },
      },
      {
        id: "main-road-edge",
        type: "line",
        source: "planet",
        "source-layer": "road",
        filter: mainRoads,
        layout: line,
        paint: { "line-color": colors.road, "line-width": roadWidth(3, 30) },
      },
      {
        id: "main-road",
        type: "line",
        source: "planet",
        "source-layer": "road",
        filter: mainRoads,
        layout: line,
        paint: { "line-color": colors.mainRoad, "line-width": roadWidth(1.5, 24) },
      },
      {
        id: "road-name",
        type: "symbol",
        source: "planet",
        "source-layer": "road_label",
        minzoom: 14,
        layout: {
          "symbol-placement": "line",
          "text-field": name,
          "text-font": font,
          "text-size": 11,
        },
        paint: labelPaint,
      },
      ...["place_label", "town_label", "city_label"].map((layer) => ({
        id: layer,
        type: "symbol" as const,
        source: "planet",
        "source-layer": layer,
        layout: { "text-field": name, "text-font": font, "text-size": 13 },
        paint: labelPaint,
      })),
    ],
  };
}
