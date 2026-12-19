import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { Hud } from '@react-three/drei/core/Hud.js';
import { Physics, RigidBody } from '@react-three/rapier';

function InnerScene() {
  return (
    <Suspense fallback={null}>
      <Physics gravity={[0, 0, 0]}>
        <RigidBody>
          <mesh>
            <boxGeometry args={[1, 1, 1]} />
            <meshBasicMaterial color="#7C5CFF" />
          </mesh>
        </RigidBody>
      </Physics>
    </Suspense>
  );
}

export default function PhysicsRepro({ mode = 'root' }) {
  return (
    <div style={{ width: '100vw', height: '100vh', background: '#0A0A0A' }}>
      <Canvas camera={{ position: [0, 0, 5] }}>
        {mode === 'hud' ? (
          <Hud renderPriority={1}>
            <InnerScene />
          </Hud>
        ) : (
          <InnerScene />
        )}
      </Canvas>
    </div>
  );
}
