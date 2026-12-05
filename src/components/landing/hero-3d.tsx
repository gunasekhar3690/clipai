"use client";

import { useRef, useMemo } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float, RoundedBox, Sparkles, MeshDistortMaterial } from "@react-three/drei";
import * as THREE from "three";

function VideoReactorCore() {
  const ringRef = useRef<THREE.Mesh>(null);
  const innerRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    if (ringRef.current) {
      ringRef.current.rotation.z = t * 0.25;
      ringRef.current.rotation.x = Math.sin(t * 0.35) * 0.28 + 0.5;
    }
    if (innerRef.current) {
      innerRef.current.rotation.y = t * 0.4;
      innerRef.current.rotation.x = t * 0.2;
    }
  });

  return (
    <group position={[0, 0, 0]}>
      <mesh ref={innerRef}>
        <icosahedronGeometry args={[1.05, 4]} />
        <MeshDistortMaterial
          color="#7C3AED"
          emissive="#4C1D95"
          emissiveIntensity={0.85}
          roughness={0.2}
          metalness={0.75}
          distort={0.28}
          speed={2.2}
        />
      </mesh>
      <mesh ref={ringRef}>
        <torusGeometry args={[1.85, 0.045, 24, 120]} />
        <meshStandardMaterial
          color="#22D3EE"
          emissive="#06B6D4"
          emissiveIntensity={1.6}
          roughness={0.15}
          metalness={0.8}
        />
      </mesh>
    </group>
  );
}

function FloatingClipCard({
  position,
  rotation,
  color,
  scale = 1,
}: {
  position: [number, number, number];
  rotation: [number, number, number];
  color: string;
  scale?: number;
}) {
  return (
    <Float speed={1.8} rotationIntensity={0.45} floatIntensity={0.75}>
      <group position={position} rotation={rotation} scale={scale}>
        <RoundedBox args={[1.15, 1.95, 0.07]} radius={0.08} smoothness={4}>
          <meshStandardMaterial
            color="#12121D"
            metalness={0.65}
            roughness={0.22}
            emissive={color}
            emissiveIntensity={0.14}
          />
        </RoundedBox>
        {/* Glowing caption bar */}
        <RoundedBox
          args={[0.82, 0.14, 0.03]}
          radius={0.03}
          position={[0, -0.52, 0.05]}
        >
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={1.4}
          />
        </RoundedBox>
        {/* Score badge */}
        <RoundedBox
          args={[0.42, 0.14, 0.03]}
          radius={0.04}
          position={[-0.25, 0.72, 0.05]}
        >
          <meshStandardMaterial
            color="#A3E635"
            emissive="#84CC16"
            emissiveIntensity={1.2}
          />
        </RoundedBox>
      </group>
    </Float>
  );
}

function WaveformRibbon() {
  const bars = useMemo(() => Array.from({ length: 28 }, (_, i) => i), []);
  const groupRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    if (!groupRef.current) return;
    groupRef.current.children.forEach((child, idx) => {
      const s = 0.35 + Math.abs(Math.sin(t * 2.4 + idx * 0.45)) * 1.15;
      child.scale.y = s;
    });
  });

  return (
    <group ref={groupRef} position={[0, -1.95, -0.4]}>
      {bars.map((i) => (
        <mesh key={i} position={[(i - 13.5) * 0.22, 0, 0]}>
          <boxGeometry args={[0.09, 0.55, 0.09]} />
          <meshStandardMaterial
            color={i % 3 === 0 ? "#A3E635" : i % 2 === 0 ? "#22D3EE" : "#8B5CF6"}
            emissive={i % 3 === 0 ? "#84CC16" : i % 2 === 0 ? "#06B6D4" : "#7C3AED"}
            emissiveIntensity={0.8}
          />
        </mesh>
      ))}
    </group>
  );
}

export function Hero3DScene() {
  return (
    <div className="relative h-[420px] w-full sm:h-[480px] rounded-3xl border border-white/10 bg-gradient-to-b from-violet-950/20 via-[#0A0A0F]/60 to-[#0A0A0F] overflow-hidden glow-violet">
      <Canvas camera={{ position: [0, 0.2, 5.4], fov: 46 }} dpr={[1, 1.75]}>
        <color attach="background" args={["#0A0A0F"]} />
        <ambientLight intensity={0.65} />
        <pointLight position={[5, 5, 5]} intensity={2.2} color="#8B5CF6" />
        <pointLight position={[-5, -3, 4]} intensity={1.8} color="#22D3EE" />
        <spotLight position={[0, 6, 3]} intensity={1.4} color="#A3E635" angle={0.5} />

        <VideoReactorCore />

        <FloatingClipCard
          position={[-2.25, 0.45, -0.4]}
          rotation={[0.08, 0.35, -0.1]}
          color="#7C3AED"
          scale={0.85}
        />
        <FloatingClipCard
          position={[2.25, 0.35, -0.3]}
          rotation={[-0.06, -0.38, 0.08]}
          color="#22D3EE"
          scale={0.88}
        />
        <FloatingClipCard
          position={[0.1, 1.65, -1.6]}
          rotation={[0.14, 0.1, 0.03]}
          color="#A3E635"
          scale={0.65}
        />

        <WaveformRibbon />

        <Sparkles
          count={65}
          scale={[7, 5, 4]}
          size={2}
          speed={0.4}
          color="#A78BFA"
        />
      </Canvas>

      {/* Subtle HUD overlay */}
      <div className="pointer-events-none absolute inset-x-4 bottom-4 flex items-center justify-between rounded-2xl border border-white/10 bg-black/60 px-4 py-2.5 backdrop-blur-md">
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <span className="h-2 w-2 rounded-full bg-lime-400 animate-pulse" />
          AI Hook Detector • 9:16 Auto-Reframe • Whisper Word Sync
        </div>
        <span className="font-mono text-xs text-cyan-300">60 FPS STUDIO</span>
      </div>
    </div>
  );
}
