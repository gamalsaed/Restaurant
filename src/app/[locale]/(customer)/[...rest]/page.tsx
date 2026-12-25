import { notFound } from "next/navigation";

// This page always ends in a 404, so skip the dev check that expects it to render
export const instant = false;

// Catches links that have no page, so they show our 404 instead of the default one
export default function CatchAllPage() {
    notFound();
}
