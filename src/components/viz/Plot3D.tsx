"use client";

// Plot3D — a declarative convenience over <Scene3D>: hand it a Scene3DSpec (surfaces,
// fields, volumes, particles, trajectories, meshes) and it composes the matching GPU
// primitives. The 2D engine has <Plot scene={...}>; this is its 3D sibling. Studios
// that need per-frame control compose <Scene3D> + primitives directly instead.

import React from "react";
import { Scene3D, type Scene3DProps } from "./Scene3D";
import { Arrows3D, Axes3D, MeshObject3D, Particles3D, ScalarVolume3D, SurfaceMesh3D, TrajectoryLine3D } from "./primitives3d";
import type { Mesh3D, ParticleSystem3D, ScalarField3D, Surface3D, Trajectory3D, Vec3, VectorField3D } from "@/lib/viz3d/types";

export interface Scene3DSpec {
  surfaces?: Surface3D[];
  fields?: VectorField3D[];
  volumes?: ScalarField3D[];
  particles?: ParticleSystem3D[];
  trajectories?: Trajectory3D[];
  meshes?: Mesh3D[];
  axes?: { size?: number; labels?: [string, string, string]; origin?: Vec3 } | false;
}

export function Plot3D({
  spec,
  children,
  ...scene
}: { spec: Scene3DSpec; children?: React.ReactNode } & Omit<Scene3DProps, "children">) {
  return (
    <Scene3D {...scene}>
      {spec.axes && <Axes3D size={spec.axes.size} labels={spec.axes.labels} origin={spec.axes.origin} />}
      {spec.surfaces?.map((s, i) => (
        <SurfaceMesh3D key={`s${i}`} surface={s} />
      ))}
      {spec.meshes?.map((m, i) => (
        <MeshObject3D key={`m${i}`} mesh={m} />
      ))}
      {spec.volumes?.map((v, i) => (
        <ScalarVolume3D key={`v${i}`} field={v} />
      ))}
      {spec.fields?.map((f, i) => (
        <Arrows3D key={`f${i}`} field={f} />
      ))}
      {spec.particles?.map((p, i) => (
        <Particles3D key={`p${i}`} system={p} />
      ))}
      {spec.trajectories?.map((t, i) => (
        <TrajectoryLine3D key={`t${i}`} traj={t} />
      ))}
      {children}
    </Scene3D>
  );
}
