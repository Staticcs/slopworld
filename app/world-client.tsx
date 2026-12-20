"use client";
import dynamic from "next/dynamic";

// The world is client-only: PixiJS needs the DOM and the scene must stay mounted across panel changes.
const WorldScreen = dynamic(() => import("@/ui/WorldScreen"), { ssr: false });

export default function WorldClient() {
  return <WorldScreen />;
}
