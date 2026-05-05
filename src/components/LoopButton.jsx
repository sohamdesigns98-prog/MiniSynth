import React, { useRef, useState } from 'react';
import { Text } from '@react-three/drei';
import { animated, useSpring } from '@react-spring/three';

function LoopButton({ loopState, onClear, onToggle, position }) {
  const clearTimerRef = useRef(null);
  const didLongPressRef = useRef(false);
  const [isPressed, setIsPressed] = useState(false);
  const isActive = loopState === 'recording' || loopState === 'playing';
  const { glow, pressZ } = useSpring({
    glow: isActive ? 0.46 : isPressed ? 0.18 : 0,
    pressZ: isPressed || isActive ? -0.026 : 0,
    config: { tension: 360, friction: 24 },
  });

  const handlePointerDown = (event) => {
    event.stopPropagation();
    event.target.setPointerCapture(event.pointerId);
    didLongPressRef.current = false;
    setIsPressed(true);
    clearTimerRef.current = window.setTimeout(() => {
      didLongPressRef.current = true;
      onClear();
    }, 600);
  };

  const finishPress = (event) => {
    event.stopPropagation();
    if (event.target.hasPointerCapture(event.pointerId)) {
      event.target.releasePointerCapture(event.pointerId);
    }
    window.clearTimeout(clearTimerRef.current);
    setIsPressed(false);

    if (!didLongPressRef.current) {
      onToggle();
    }
  };

  return (
    <animated.group
      position-x={position[0]}
      position-y={position[1]}
      position-z={pressZ.to((z) => position[2] + z)}
      onPointerDown={handlePointerDown}
      onPointerUp={finishPress}
      onPointerCancel={finishPress}
      onPointerOut={() => setIsPressed(false)}
    >
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.018]} castShadow receiveShadow>
        <cylinderGeometry args={[0.25, 0.27, 0.05, 48]} />
        <meshStandardMaterial color="#d9d2c5" roughness={0.48} metalness={0.1} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.21, 0.2, 0.07, 56]} />
        <animated.meshStandardMaterial
          color={isActive ? '#FF5800' : '#e8e4d9'}
          emissive="#FF5800"
          emissiveIntensity={glow}
          roughness={0.44}
          metalness={0.12}
        />
      </mesh>
      <Text
        position={[0, 0, 0.085]}
        fontSize={0.075}
        color={isActive ? '#fffaf3' : '#6f6a61'}
        anchorX="center"
        anchorY="middle"
        renderOrder={10}
      >
        LOOP
        <meshBasicMaterial
          attach="material"
          color={isActive ? '#fffaf3' : '#6f6a61'}
          depthTest={false}
        />
      </Text>
    </animated.group>
  );
}

export default LoopButton;
