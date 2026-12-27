"use client";

import dynamic from "next/dynamic";
import { StackAcresLoading } from "./stackacres-loading";

/** `ssr: false` is not allowed in the route, an async Server Component, so the boundary lives here. */
export const StackAcresFarmDynamic = dynamic(
  () => import("./stackacres-farm").then((module) => module.StackAcresFarm),
  { ssr: false, loading: () => <StackAcresLoading fullscreen /> },
);
