import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, Line, OrbitControls, Text } from '@react-three/drei';
import { Bloom, EffectComposer, SSAO } from '@react-three/postprocessing';
import GuidePanel from './components/GuidePanel';
import HelpButton from './components/HelpButton';
import LoopButton from './components/LoopButton';
import OledScreen from './components/OLEDDisplay';
import guideSteps from './data/guideSteps';
import { applyChordVoice, chromaticKeys, getChordNameForDegree, transposeChord } from './utils/chordLogic';
import { getLoopBeatTime, getLoopDurationBeats, getLoopStatusText } from './utils/looperLogic';
import { animated, useSpring } from '@react-spring/three';
import { ExtrudeGeometry, Object3D, Shape } from 'three';
import * as Tone from 'tone';
import './index.css';

let audioEngine = null;
const activeChordIds = new Set();
const activeChordNotes = new Map();
const effectNames = ['rev', 'dly', 'chr'];
const defaultFxLevels = {
  rev: 0.24,
  dly: 0.18,
  chr: 0.32,
};
const arpPatterns = [
  { id: 'up', label: 'ARP ↑', tonePattern: 'up' },
  { id: 'down', label: 'ARP ↓', tonePattern: 'down' },
  { id: 'upDown', label: 'ARP ↕', tonePattern: 'upDown' },
  { id: 'random', label: 'ARP ?', tonePattern: 'random' },
];
const voiceOptions = ['NORMAL', 'OPEN', 'BASS', 'SEVENTH', 'LIFT'];
const instrumentPresets = {
  saw: {
    oscillator: { type: 'sawtooth' },
    envelope: { attack: 0.012, decay: 0.16, sustain: 0.5, release: 0.34 },
  },
  strings: {
    oscillator: { type: 'fatsawtooth', count: 3, spread: 18 },
    envelope: { attack: 0.42, decay: 0.3, sustain: 0.78, release: 1.4 },
  },
  piano: {
    oscillator: { type: 'triangle' },
    envelope: { attack: 0.006, decay: 0.52, sustain: 0.18, release: 0.42 },
  },
  pad: {
    oscillator: { type: 'sine' },
    envelope: { attack: 0.72, decay: 0.52, sustain: 0.86, release: 1.8 },
  },
  organ: {
    oscillator: { type: 'square' },
    envelope: { attack: 0.018, decay: 0.08, sustain: 0.86, release: 0.32 },
  },
};
let currentInstrumentPreset = 'saw';
let currentFxLevels = { ...defaultFxLevels };
let currentArpPattern = null;
let currentArpChordId = null;

function ensureAudioEngine() {
  if (audioEngine) return audioEngine;

  const synth = new Tone.PolySynth(Tone.Synth, instrumentPresets[currentInstrumentPreset]);
  const filter = new Tone.Filter(2000, 'lowpass');
  const chorus = new Tone.Chorus(4, 2.5, 0.32).start();
  const delay = new Tone.FeedbackDelay('8n', 0.25);
  const reverb = new Tone.Reverb(2.5);
  const arp = new Tone.Pattern(
    (time, note) => {
      synth.triggerAttackRelease(note, '8n', time);
    },
    ['C4'],
    'up',
  );

  synth.volume.value = -12;
  chorus.wet.value = currentFxLevels.chr;
  delay.wet.value = currentFxLevels.dly;
  reverb.wet.value = currentFxLevels.rev;
  arp.interval = '8n';
  synth.chain(filter, chorus, delay, reverb, Tone.Destination);

  audioEngine = {
    arp,
    chorus,
    delay,
    filter,
    reverb,
    synth,
  };

  return audioEngine;
}

function startAudioContext() {
  if (Tone.context.state !== 'running') {
    return Tone.start();
  }

  return Promise.resolve();
}

function applyInstrumentPreset(preset) {
  currentInstrumentPreset = preset;
  const engine = ensureAudioEngine();
  engine.synth.set(instrumentPresets[preset]);
}

function applyEffectWet(effectName, value) {
  const engine = ensureAudioEngine();

  if (effectName === 'rev') {
    engine.reverb.wet.value = value;
  }

  if (effectName === 'dly') {
    engine.delay.wet.value = value;
  }

  if (effectName === 'chr') {
    engine.chorus.wet.value = value;
  }
}

function applyArpPattern(patternId) {
  currentArpPattern = patternId;
  const pattern = arpPatterns.find((arpPattern) => arpPattern.id === patternId);

  if (!pattern || !audioEngine) return;

  audioEngine.arp.pattern = pattern.tonePattern;
}

function stopArpeggiator() {
  if (!audioEngine) return;

  audioEngine.arp.stop();
  currentArpChordId = null;
}

function triggerChordAttack(id, notes, { strum = false } = {}) {
  const engine = ensureAudioEngine();
  activeChordNotes.set(id, notes);

  startAudioContext().then(() => {
    if (!activeChordNotes.has(id)) return;

    if (currentArpPattern) {
      currentArpChordId = id;
      engine.arp.values = notes;
      applyArpPattern(currentArpPattern);
      Tone.Transport.start();
      engine.arp.stop();
      engine.arp.start('+0');
      return;
    }

    activeChordIds.add(id);

    if (strum) {
      notes.forEach((note, index) => {
        engine.synth.triggerAttack(note, `+${index * 0.03}`);
      });
      return;
    }

    engine.synth.triggerAttack(notes);
  });
}

function triggerChordRelease(id, notes = activeChordNotes.get(id)) {
  if (!audioEngine || !notes) return;

  if (currentArpChordId === id) {
    stopArpeggiator();
  } else {
    audioEngine.synth.triggerRelease(notes);
  }

  activeChordIds.delete(id);
  activeChordNotes.delete(id);
}

function createRoundedRectangleShape(width, height, radius) {
  const x = -width / 2;
  const y = -height / 2;
  const shape = new Shape();

  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);

  return shape;
}

function RoundedExtrusion({ width, height, radius, depth, bevelSize, children, ...props }) {
  const geometry = useMemo(() => {
    const shape = createRoundedRectangleShape(width, height, radius);
    const extrusion = new ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelSegments: 10,
      bevelSize,
      bevelThickness: bevelSize,
      curveSegments: 18,
      steps: 1,
    });

    extrusion.center();
    return extrusion;
  }, [bevelSize, depth, height, radius, width]);

  return (
    <mesh geometry={geometry} castShadow receiveShadow {...props}>
      {children}
    </mesh>
  );
}

function SpeakerGrille({ position = [-2.32, 0.34, 0.289], radius = 0.46, spacing = 0.092 }) {
  const meshRef = useRef();
  const dots = useMemo(() => {
    const positions = [];
    const rowHeight = spacing * Math.sqrt(3) * 0.5;
    const maxRows = Math.ceil((radius * 2) / rowHeight);

    for (let row = -maxRows; row <= maxRows; row += 1) {
      const y = row * rowHeight;
      const offset = Math.abs(row) % 2 === 1 ? spacing * 0.5 : 0;
      const maxCols = Math.ceil((radius * 2) / spacing);

      for (let col = -maxCols; col <= maxCols; col += 1) {
        const x = col * spacing + offset;

        if (Math.hypot(x, y) <= radius) {
          positions.push([x, y, 0]);
        }
      }
    }

    return positions;
  }, [radius, spacing]);

  useEffect(() => {
    const dummy = new Object3D();

    dots.forEach(([x, y, z], index) => {
      dummy.position.set(x, y, z);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(index, dummy.matrix);
    });

    meshRef.current.instanceMatrix.needsUpdate = true;
  }, [dots]);

  return (
    <instancedMesh ref={meshRef} args={[null, null, dots.length]} position={position}>
      <circleGeometry args={[0.022, 18]} />
      <meshStandardMaterial color="#171717" roughness={0.48} metalness={0.18} />
    </instancedMesh>
  );
}

function PanelLine({ x, y = 0, height = 1.8 }) {
  return (
    <mesh position={[x, y, 0.284]}>
      <boxGeometry args={[0.018, height, 0.024]} />
      <meshStandardMaterial color="#3d3a35" roughness={0.36} metalness={0.32} />
    </mesh>
  );
}

function RoundButton({ position, radius = 0.16, color = '#e7e2da', accent = false }) {
  return (
    <group position={position}>
      <mesh position={[0, 0, -0.006]} castShadow receiveShadow>
        <cylinderGeometry args={[radius * 1.1, radius * 1.1, 0.045, 40]} />
        <meshStandardMaterial color="#c8c3bb" roughness={0.4} metalness={0.18} />
      </mesh>
      <mesh position={[0, 0, 0.026]} castShadow receiveShadow>
        <cylinderGeometry args={[radius, radius * 0.94, 0.08, 40]} />
        <meshStandardMaterial
          color={accent ? '#f05a24' : color}
          roughness={accent ? 0.34 : 0.46}
          metalness={accent ? 0.28 : 0.12}
        />
      </mesh>
    </group>
  );
}

function SetupButton({
  guideDim = false,
  guideTarget = false,
  isActive,
  onPress,
  position,
  symbol,
  width = 0.46,
  height = 0.36,
}) {
  const { glow, pressDepth } = useSpring({
    glow: guideTarget ? 0.95 : isActive ? 0.58 : 0,
    pressDepth: isActive ? -0.052 : 0,
    config: { tension: 280, friction: 24 },
  });

  return (
    <animated.group
      position-x={position[0]}
      position-y={position[1]}
      position-z={pressDepth.to((depth) => position[2] + depth)}
      onPointerDown={onPress}
    >
      <RoundedExtrusion
        width={width + 0.025}
        height={height + 0.025}
        radius={0.07}
        depth={0.045}
        bevelSize={0.02}
        position={[0, 0, -0.04]}
      >
        <meshStandardMaterial
          color={guideDim ? '#7a2b08' : isActive ? '#cc4300' : '#ba3a00'}
          emissive={guideTarget || isActive ? '#4a1600' : '#000000'}
          emissiveIntensity={guideTarget ? 0.45 : isActive ? 0.18 : 0}
          opacity={guideDim ? 0.45 : 1}
          roughness={0.58}
          metalness={0.12}
          transparent={guideDim}
        />
      </RoundedExtrusion>
      <RoundedExtrusion width={width} height={height} radius={0.065} depth={0.095} bevelSize={0.035}>
        <animated.meshStandardMaterial
          color={guideTarget ? '#ff8b4a' : guideDim ? '#a64012' : isActive ? '#ff7430' : '#FF5800'}
          emissive="#FF5800"
          emissiveIntensity={glow}
          opacity={guideDim ? 0.45 : 1}
          roughness={isActive ? 0.26 : 0.3}
          metalness={isActive ? 0.28 : 0.22}
          transparent={guideDim}
        />
      </RoundedExtrusion>
      {isActive && (
        <mesh position={[0, -height / 2 - 0.065, 0.065]}>
          <circleGeometry args={[0.014, 18]} />
          <meshStandardMaterial color="#ff8b4a" emissive="#e85d04" emissiveIntensity={1.2} />
        </mesh>
      )}
      <Text
        position={[0, 0, 0.135]}
        fontSize={0.105}
        color="#fffaf3"
        anchorX="center"
        anchorY="middle"
        renderOrder={10}
      >
        {symbol}
        <meshBasicMaterial
          attach="material"
          color={guideDim ? '#d3a08a' : '#fffaf3'}
          depthTest={false}
          opacity={guideDim ? 0.5 : 1}
          transparent={guideDim}
        />
      </Text>
    </animated.group>
  );
}

function ModeButtons({ activePanel, onPanelPress }) {
  const buttons = [
    { panel: 'key', symbol: 'KEY', x: -0.08 },
    { panel: 'fx', symbol: 'FX', x: 0.78 },
    { panel: 'bpm', symbol: 'BPM', x: 1.64 },
  ];

  return (
    <group>
      {buttons.map((button) => (
        <SetupButton
          key={button.panel}
          isActive={activePanel === button.panel}
          symbol={button.symbol}
          onPress={(event) => {
            event.stopPropagation();
            onPanelPress(button.panel);
          }}
          width={0.72}
          height={0.28}
          position={[button.x, 0.38, 0.326]}
        />
      ))}
    </group>
  );
}

function OledStepperButton({ direction, onPress, position }) {
  const [isHovered, setIsHovered] = useState(false);
  const [isPressed, setIsPressed] = useState(false);
  const { glow, pressZ } = useSpring({
    glow: isPressed ? 0.22 : isHovered ? 0.1 : 0,
    pressZ: isPressed ? -0.016 : 0,
    config: { tension: 360, friction: 24 },
  });
  const chevronPoints =
    direction === 'up'
      ? [
          [-0.034, -0.014, 0.022],
          [0, 0.02, 0.022],
          [0.034, -0.014, 0.022],
        ]
      : [
          [-0.034, 0.014, 0.022],
          [0, -0.02, 0.022],
          [0.034, 0.014, 0.022],
        ];
  const handlePointerDown = (event) => {
    event.stopPropagation();
    event.target.setPointerCapture(event.pointerId);
    setIsPressed(true);
    onPress(event);
  };
  const handlePointerUp = (event) => {
    event.stopPropagation();
    if (event.target.hasPointerCapture(event.pointerId)) {
      event.target.releasePointerCapture(event.pointerId);
    }
    setIsPressed(false);
  };
  const handlePointerCancel = () => {
    setIsPressed(false);
  };

  return (
    <animated.group
      position-x={position[0]}
      position-y={position[1]}
      position-z={pressZ.to((z) => position[2] + z)}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onPointerOver={(event) => {
        event.stopPropagation();
        setIsHovered(true);
      }}
      onPointerOut={(event) => {
        event.stopPropagation();
        setIsHovered(false);
        setIsPressed(false);
      }}
    >
      <RoundedExtrusion width={0.13} height={0.22} radius={0.032} depth={0.036} bevelSize={0.01}>
        <animated.meshStandardMaterial
          color={isHovered || isPressed ? '#f2eee5' : '#e8e4d9'}
          emissive="#e85d04"
          emissiveIntensity={glow}
          roughness={0.5}
          metalness={0.08}
        />
      </RoundedExtrusion>
      <Line
        points={chevronPoints}
        color={isPressed ? '#e85d04' : isHovered ? '#4c4740' : '#6f6a61'}
        lineWidth={2}
        renderOrder={10}
        depthTest={false}
      />
    </animated.group>
  );
}

function OledSteppers({ onStepKey }) {
  return (
    <group position={[-0.66, 0.88, 0.292]}>
      <OledStepperButton
        direction="up"
        position={[0, 0.15, 0]}
        onPress={(event) => {
          event.stopPropagation();
          onStepKey(1);
        }}
      />
      <OledStepperButton
        direction="down"
        position={[0, -0.15, 0]}
        onPress={(event) => {
          event.stopPropagation();
          onStepKey(-1);
        }}
      />
    </group>
  );
}

function ChordPad({
  activeKey,
  chord,
  chordVoice,
  guideDim,
  guideTarget,
  holdEnabled,
  label,
  onChordPress,
  onChordRelease,
  position,
  strumEnabled,
  width,
  height,
}) {
  const isPressedRef = useRef(false);
  const [{ pressZ, scale }, api] = useSpring(() => ({
    pressZ: 0,
    scale: 1,
    config: { mass: 0.55, tension: 520, friction: 19 },
  }));

  const press = (event) => {
    event.stopPropagation();
    event.target.setPointerCapture(event.pointerId);
    if (isPressedRef.current) return;
    isPressedRef.current = true;
    const transposedChord = applyChordVoice(transposeChord(chord, activeKey), chordVoice);
    onChordPress(label, transposedChord);
    triggerChordAttack(label, transposedChord, { strum: strumEnabled });
    api.start({ pressZ: -0.055, scale: 0.965 });
  };

  const release = (event) => {
    event.stopPropagation();
    if (!isPressedRef.current) return;
    if (event.target.hasPointerCapture(event.pointerId)) {
      event.target.releasePointerCapture(event.pointerId);
    }
    isPressedRef.current = false;
    const transposedChord = applyChordVoice(transposeChord(chord, activeKey), chordVoice);
    onChordRelease(label, transposedChord, !holdEnabled);
    if (!holdEnabled) {
      triggerChordRelease(label, transposedChord);
    }
    api.start({ pressZ: 0, scale: 1 });
  };

  return (
    <animated.group
      position-x={position[0]}
      position-y={position[1]}
      position-z={pressZ.to((z) => position[2] + z)}
      scale={scale}
      onPointerDown={press}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <RoundedExtrusion width={width} height={height} radius={0.07} depth={0.09} bevelSize={0.026}>
        <meshStandardMaterial
          color={guideTarget ? '#fff4df' : guideDim ? '#bdb8ae' : '#e8e4d9'}
          emissive={guideTarget ? '#e85d04' : '#000000'}
          emissiveIntensity={guideTarget ? 0.28 : 0}
          opacity={guideDim ? 0.42 : 1}
          roughness={0.5}
          metalness={0.08}
          transparent={guideDim}
        />
      </RoundedExtrusion>
      <Text
        position={[0, 0, 0.13]}
        fontSize={height > 0.55 ? 0.18 : 0.15}
        color="#6f6a61"
        anchorX="center"
        anchorY="middle"
        renderOrder={10}
      >
        {label}
        <meshBasicMaterial
          attach="material"
          color={guideTarget ? '#e85d04' : '#6f6a61'}
          depthTest={false}
          opacity={guideDim ? 0.5 : 1}
          transparent={guideDim}
        />
      </Text>
    </animated.group>
  );
}

function ChordPads({
  activeKey,
  chordVoice,
  holdEnabled,
  onChordPress,
  onChordRelease,
  strumEnabled,
}) {
  const pads = [
    { chord: ['D4', 'F4', 'A4'], label: '2', position: [-0.08, -0.07, 0.34], width: 0.72, height: 0.42 },
    { chord: ['F4', 'A4', 'C5'], label: '4', position: [0.78, -0.07, 0.34], width: 0.72, height: 0.42 },
    { chord: ['A4', 'C5', 'E5'], label: '6', position: [1.64, -0.07, 0.34], width: 0.72, height: 0.42 },
    { chord: ['C4', 'E4', 'G4'], label: '1', position: [-0.19, -0.74, 0.34], width: 0.5, height: 0.72 },
    { chord: ['E4', 'G4', 'B4'], label: '3', position: [0.46, -0.74, 0.34], width: 0.5, height: 0.72 },
    { chord: ['G4', 'B4', 'D5'], label: '5', position: [1.1, -0.74, 0.34], width: 0.5, height: 0.72 },
    { chord: ['B4', 'D5', 'F5'], label: '7', position: [1.75, -0.74, 0.34], width: 0.5, height: 0.72 },
  ];

  return (
    <group>
      {pads.map((pad) => (
        <ChordPad
          key={pad.label}
          activeKey={activeKey}
          chord={pad.chord}
          chordVoice={chordVoice}
          holdEnabled={holdEnabled}
          label={pad.label}
          onChordPress={onChordPress}
          onChordRelease={onChordRelease}
          position={pad.position}
          strumEnabled={strumEnabled}
          width={pad.width}
          height={pad.height}
        />
      ))}
    </group>
  );
}

function KeyStrip() {
  const keys = Array.from({ length: 10 }, (_, index) => index);

  return (
    <group position={[0.82, -0.78, 0.306]}>
      {keys.map((key) => (
        <RoundedExtrusion
          key={key}
          width={0.36}
          height={0.68}
          radius={0.1}
          depth={0.06}
          bevelSize={0.035}
          position={[-1.78 + key * 0.42, 0, 0]}
        >
          <meshStandardMaterial color="#e5dfd6" roughness={0.5} metalness={0.08} />
        </RoundedExtrusion>
      ))}
    </group>
  );
}

function DeviceBody() {
  const [activePanel, setActivePanel] = useState(null);
  const [activeKey, setActiveKey] = useState('C');
  const [activePreset, setActivePreset] = useState(currentInstrumentPreset);
  const [bpm, setBpm] = useState(92);
  const [currentDegree, setCurrentDegree] = useState(null);
  const [activeDegree, setActiveDegree] = useState(null);
  const [fxLevels, setFxLevels] = useState(defaultFxLevels);
  const [selectedFx, setSelectedFx] = useState('rev');
  const [selectedBpmControl, setSelectedBpmControl] = useState('up');
  const [chordVoice, setChordVoice] = useState('NORMAL');
  const [arpPattern, setArpPattern] = useState(null);
  const [holdEnabled, setHoldEnabled] = useState(false);
  const [strumEnabled, setStrumEnabled] = useState(false);
  const [bpmFlash, setBpmFlash] = useState(false);
  const [loopState, setLoopState] = useState('idle');
  const [loopFlash, setLoopFlash] = useState(null);
  const tapTimesRef = useRef([]);
  const flashTimeoutRef = useRef(null);
  const loopEventsRef = useRef([]);
  const loopStartTimeRef = useRef(0);
  const loopDurationRef = useRef(0);
  const loopDurationBeatsRef = useRef(0);
  const loopTimeoutsRef = useRef([]);
  const loopActiveIdsRef = useRef(new Map());
  const loopStateRef = useRef('idle');
  const loopFlashTimeoutRef = useRef(null);
  const bpmRef = useRef(bpm);

  const loopStatusText = getLoopStatusText(loopState, loopFlash);

  const handlePanelPress = (panel) => {
    setActivePanel((currentPanel) => (currentPanel === panel ? null : panel));
  };

  const setLoopMode = (nextState) => {
    loopStateRef.current = nextState;
    setLoopState(nextState);
  };

  const clearLoopTimers = () => {
    loopTimeoutsRef.current.forEach((timeoutId) => window.clearTimeout(timeoutId));
    loopTimeoutsRef.current = [];
  };

  const releaseLoopPlaybackNotes = () => {
    loopActiveIdsRef.current.forEach((notes, id) => {
      triggerChordRelease(id, notes);
    });
    loopActiveIdsRef.current.clear();
  };

  const stopLoopPlayback = () => {
    clearLoopTimers();
    releaseLoopPlaybackNotes();
  };

  const flashLoopStatus = (message) => {
    setLoopFlash(message);
    if (loopFlashTimeoutRef.current) {
      window.clearTimeout(loopFlashTimeoutRef.current);
    }
    loopFlashTimeoutRef.current = window.setTimeout(() => setLoopFlash(null), 900);
  };

  const scheduleLoopPlayback = () => {
    stopLoopPlayback();

    if (loopEventsRef.current.length === 0 || loopDurationBeatsRef.current <= 0.05) return;

    const scheduleCycle = () => {
      if (loopStateRef.current !== 'playing') return;

      const beatDuration = 60 / bpmRef.current;
      releaseLoopPlaybackNotes();
      loopEventsRef.current.forEach((loopEvent) => {
        const timeoutId = window.setTimeout(() => {
          if (loopStateRef.current !== 'playing') return;

          const loopId = `loop-${loopEvent.degree}`;
          if (loopEvent.type === 'chordOn') {
            triggerChordAttack(loopId, loopEvent.notes, { strum: loopEvent.strum });
            loopActiveIdsRef.current.set(loopId, loopEvent.notes);
          } else {
            triggerChordRelease(loopId, loopEvent.notes);
            loopActiveIdsRef.current.delete(loopId);
          }
        }, loopEvent.beatTime * beatDuration * 1000);

        loopTimeoutsRef.current.push(timeoutId);
      });

      const nextCycleId = window.setTimeout(
        scheduleCycle,
        loopDurationBeatsRef.current * beatDuration * 1000,
      );
      loopTimeoutsRef.current.push(nextCycleId);
    };

    scheduleCycle();
  };

  const recordLoopEvent = (event) => {
    if (loopStateRef.current !== 'recording') return;

    loopEventsRef.current.push({
      ...event,
      beatTime: getLoopBeatTime(loopStartTimeRef.current, bpmRef.current),
      time: (performance.now() - loopStartTimeRef.current) / 1000,
    });
  };

  const clearLoop = () => {
    stopLoopPlayback();
    loopEventsRef.current = [];
    loopDurationRef.current = 0;
    loopDurationBeatsRef.current = 0;
    loopStartTimeRef.current = 0;
    setLoopMode('idle');
    flashLoopStatus('LOOP CLEARED');
  };

  const handleLoopToggle = () => {
    if (loopStateRef.current === 'idle') {
      stopLoopPlayback();
      loopEventsRef.current = [];
      loopStartTimeRef.current = performance.now();
      loopDurationRef.current = 0;
      setLoopMode('recording');
      return;
    }

    if (loopStateRef.current === 'recording') {
      loopDurationRef.current = Math.max(0.5, (performance.now() - loopStartTimeRef.current) / 1000);
      loopDurationBeatsRef.current = getLoopDurationBeats(loopDurationRef.current, bpmRef.current);
      setLoopMode('playing');
      scheduleLoopPlayback();
      return;
    }

    if (loopStateRef.current === 'playing') {
      stopLoopPlayback();
      setLoopMode('stopped');
      return;
    }

    if (loopStateRef.current === 'stopped') {
      setLoopMode('playing');
      scheduleLoopPlayback();
    }
  };

  useEffect(
    () => () => {
      stopLoopPlayback();
      if (loopFlashTimeoutRef.current) {
        window.clearTimeout(loopFlashTimeoutRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    bpmRef.current = bpm;
  }, [bpm]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setActivePanel(null);
        return;
      }

      const key = event.key.toLowerCase();
      const shortcutPanel = {
        b: 'bpm',
        f: 'fx',
        k: 'key',
      }[key];

      if (shortcutPanel) {
        setActivePanel((currentPanel) => (currentPanel === shortcutPanel ? null : shortcutPanel));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleChordPress = (degree, notes) => {
    setCurrentDegree(degree);
    setActiveDegree(degree);
    recordLoopEvent({
      degree,
      notes,
      strum: strumEnabled,
      type: 'chordOn',
    });
  };
  const handleChordRelease = (degree, notes, shouldRelease) => {
    setActiveDegree((currentDegree) => (currentDegree === degree ? null : currentDegree));
    if (shouldRelease) {
      recordLoopEvent({
        degree,
        notes,
        type: 'chordOff',
      });
    }
  };
  const stepChordVoice = (direction) => {
    setChordVoice((currentVoice) => {
      const currentIndex = voiceOptions.indexOf(currentVoice);
      const nextIndex =
        (Math.max(0, currentIndex) + direction + voiceOptions.length) % voiceOptions.length;

      return voiceOptions[nextIndex];
    });
  };
  const stepActiveKey = (direction) => {
    if (activePanel === 'fx') {
      setSelectedFx((currentFx) => {
        const currentIndex = effectNames.indexOf(currentFx);
        const nextIndex = (currentIndex + direction + effectNames.length) % effectNames.length;

        return effectNames[nextIndex];
      });
      return;
    }

    if (activePanel === 'bpm') {
      if (selectedBpmControl === 'voice') {
        stepChordVoice(direction);
        return;
      }

      const controls = ['up', 'down', 'upDown', 'random', 'hold', 'strum', 'tap', 'voice'];

      setSelectedBpmControl((currentControl) => {
        const currentIndex = controls.indexOf(currentControl);
        const nextControl = controls[
          (Math.max(0, currentIndex) + direction + controls.length) % controls.length
        ];

        if (arpPatterns.some((pattern) => pattern.id === nextControl)) {
          setArpPattern(nextControl);
          applyArpPattern(nextControl);
        }

        if (nextControl === 'hold') {
          setHoldEnabled((enabled) => !enabled);
        }

        if (nextControl === 'strum') {
          setStrumEnabled((enabled) => !enabled);
        }

        if (nextControl === 'tap') {
          handleTapTempo();
        }

        if (nextControl === 'voice') {
          stepChordVoice(direction);
        }

        return nextControl;
      });
      return;
    }

    setActivePanel('key');
    setActiveKey((currentKey) => {
      const currentIndex = chromaticKeys.indexOf(currentKey);
      const nextIndex = (currentIndex + direction + chromaticKeys.length) % chromaticKeys.length;

      return chromaticKeys[nextIndex];
    });
  };
  const handlePresetSelect = (preset) => {
    setActivePreset(preset);
    applyInstrumentPreset(preset);
  };
  const handleEffectChange = (effectName, value) => {
    currentFxLevels = {
      ...currentFxLevels,
      [effectName]: value,
    };
    setSelectedFx(effectName);
    setFxLevels((levels) => ({
      ...levels,
      [effectName]: value,
    }));
    applyEffectWet(effectName, value);
  };
  const changeBpm = (delta) => {
    setBpm((currentBpm) => {
      const nextBpm = Math.min(200, Math.max(40, currentBpm + delta));
      Tone.Transport.bpm.value = nextBpm;

      return nextBpm;
    });
  };
  const flashBpm = () => {
    setBpmFlash(true);
    if (flashTimeoutRef.current) {
      window.clearTimeout(flashTimeoutRef.current);
    }
    flashTimeoutRef.current = window.setTimeout(() => setBpmFlash(false), 180);
  };
  const handleTapTempo = () => {
    const now = performance.now();
    const nextTapTimes = [...tapTimesRef.current, now].slice(-5);
    tapTimesRef.current = nextTapTimes;

    if (nextTapTimes.length >= 2) {
      const gaps = nextTapTimes.slice(1).map((time, index) => time - nextTapTimes[index]).slice(-4);
      const averageGap = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
      const tappedBpm = Math.round(60000 / averageGap);
      const nextBpm = Math.min(200, Math.max(40, tappedBpm));

      setBpm(nextBpm);
      Tone.Transport.bpm.value = nextBpm;
    }

    flashBpm();
  };
  const handleArpSelect = (patternId) => {
    setSelectedBpmControl(patternId);
    setArpPattern(patternId);
    applyArpPattern(patternId);
  };
  const handleModeToggle = (mode) => {
    setSelectedBpmControl(mode);

    if (mode === 'hold') {
      setHoldEnabled((enabled) => !enabled);
    }

    if (mode === 'strum') {
      setStrumEnabled((enabled) => !enabled);
    }
  };
  const handleVoiceSelect = () => {
    setSelectedBpmControl('voice');
  };

  return (
    <group rotation={[-0.12, -0.22, 0.015]} position={[0.02, 0.06, 0]}>
      <RoundedExtrusion width={4.4} height={3.15} radius={0.18} depth={0.42} bevelSize={0.065}>
        <meshStandardMaterial color="#F4F3EF" roughness={0.34} metalness={0.18} />
      </RoundedExtrusion>

      <RoundedExtrusion
        width={2.86}
        height={2.64}
        radius={0.06}
        depth={0.035}
        bevelSize={0.012}
        position={[0.66, -0.06, 0.232]}
      >
        <meshStandardMaterial color="#F4F3EF" roughness={0.46} metalness={0.06} />
      </RoundedExtrusion>

      <SpeakerGrille position={[-1.43, 0.45, 0.29]} radius={0.6} spacing={0.082} />

      <LoopButton
        loopState={loopState}
        position={[-1.43, -0.65, 0.34]}
        onClear={clearLoop}
        onToggle={handleLoopToggle}
      />

      <OledScreen
        activeDegree={activeDegree}
        activeKey={activeKey}
        activePanel={activePanel}
        activePreset={activePreset}
        arpPattern={arpPattern}
        bpm={bpm}
        bpmFlash={bpmFlash}
        chordVoice={chordVoice}
        currentChord={currentDegree ? getChordNameForDegree(activeKey, currentDegree) : null}
        fxLevels={fxLevels}
        holdEnabled={holdEnabled}
        loopStatus={loopStatusText}
        selectedBpmControl={selectedBpmControl}
        selectedFx={selectedFx}
        strumEnabled={strumEnabled}
        onArpSelect={handleArpSelect}
        onBpmChange={changeBpm}
        onEffectChange={handleEffectChange}
        onKeySelect={setActiveKey}
        onModeToggle={handleModeToggle}
        onPresetSelect={handlePresetSelect}
        onTapTempo={handleTapTempo}
        onVoiceSelect={handleVoiceSelect}
        onVoiceStep={stepChordVoice}
      />
      <OledSteppers onStepKey={stepActiveKey} />
      <ModeButtons activePanel={activePanel} onPanelPress={handlePanelPress} />
      <ChordPads
        activeKey={activeKey}
        chordVoice={chordVoice}
        holdEnabled={holdEnabled}
        onChordPress={handleChordPress}
        onChordRelease={handleChordRelease}
        strumEnabled={strumEnabled}
      />
    </group>
  );
}

function Scene() {
  return (
    <>
      <color attach="background" args={['#FF5800']} />
      <fog attach="fog" args={['#FF5800', 14, 32]} />

      <Environment preset="studio" background={false} environmentIntensity={0.55} />
      <ambientLight intensity={0.24} />

      <directionalLight
        castShadow
        position={[3.8, 5.6, 4.2]}
        intensity={2.35}
        shadow-mapSize={[2048, 2048]}
      />
      <directionalLight position={[-3.8, 3.4, -3.2]} intensity={0.8} color="#ffffff" />
      <directionalLight position={[0, 2.5, -5]} intensity={0.75} color="#fff4ea" />

      <DeviceBody />

      <OrbitControls
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        minDistance={4}
        maxDistance={8}
        minPolarAngle={Math.PI * 0.26}
        maxPolarAngle={Math.PI * 0.62}
      />

      <EffectComposer enableNormalPass>
        <SSAO samples={24} radius={0.16} intensity={10} luminanceInfluence={0.5} />
        <Bloom intensity={0.08} luminanceThreshold={0.82} luminanceSmoothing={0.16} />
      </EffectComposer>
    </>
  );
}

function SplashScreen({ isExiting, onEnter }) {
  const paragraphOne =
    "What if you didn't need to know anything\nabout music to make something that\nactually sounds good?";
  const paragraphTwo =
    "This is a synthesiser. but don't let\nthat word put you off. you'll figure\nout what everything does by doing it.\nthat's kind of the point.";
  const [isVisible, setIsVisible] = useState(false);
  const [typedOne, setTypedOne] = useState(0);
  const [typedTwo, setTypedTwo] = useState(0);
  const isParagraphOneDone = typedOne >= paragraphOne.length;
  const isParagraphTwoDone = typedTwo >= paragraphTwo.length;
  const isTypingDone = isParagraphOneDone && isParagraphTwoDone;

  useEffect(() => {
    const showTimer = window.setTimeout(() => setIsVisible(true), 200);
    return () => window.clearTimeout(showTimer);
  }, []);

  useEffect(() => {
    const timers = [];

    timers.push(
      window.setTimeout(() => {
        const interval = window.setInterval(() => {
          setTypedOne((count) => {
            if (count >= paragraphOne.length) {
              window.clearInterval(interval);
              return count;
            }

            return count + 1;
          });
        }, 24);
        timers.push(interval);
      }, 600),
    );

    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [paragraphOne.length]);

  useEffect(() => {
    if (!isParagraphOneDone || isParagraphTwoDone) return undefined;

    let intervalId;
    const pauseTimer = window.setTimeout(() => {
      intervalId = window.setInterval(() => {
        setTypedTwo((count) => {
          if (count >= paragraphTwo.length) {
            window.clearInterval(intervalId);
            return count;
          }

          return count + 1;
        });
      }, 24);
    }, 350);

    return () => {
      window.clearTimeout(pauseTimer);
      if (intervalId) {
        window.clearInterval(intervalId);
      }
    };
  }, [isParagraphOneDone, isParagraphTwoDone, paragraphTwo.length]);

  useEffect(() => {
    const skipTyping = () => {
      if (isTypingDone) return;

      setTypedOne(paragraphOne.length);
      setTypedTwo(paragraphTwo.length);
    };

    document.addEventListener('click', skipTyping);
    return () => document.removeEventListener('click', skipTyping);
  }, [isTypingDone, paragraphOne.length, paragraphTwo.length]);

  return (
    <section
      className={`splash-screen${isVisible ? ' is-visible' : ''}${isExiting ? ' is-exiting' : ''}`}
    >
      <div className="splash-line splash-line-1" />
      <div className="splash-line splash-line-2" />
      <div className="splash-line splash-line-3" />
      <div className="splash-line splash-line-4" />
      <div className="splash-content">
        <p className="splash-copy">
          {paragraphOne.slice(0, typedOne)}
          {!isParagraphOneDone && <span className="splash-cursor">▋</span>}
        </p>

        <p className="splash-copy">
          {paragraphTwo.slice(0, typedTwo)}
          {isParagraphOneDone && !isParagraphTwoDone && <span className="splash-cursor">▋</span>}
        </p>

        <button
          className={`splash-enter${isTypingDone ? ' is-ready' : ''}`}
          disabled={!isTypingDone}
          onClick={(event) => {
            event.stopPropagation();
            onEnter();
          }}
          type="button"
        >
          ENTER EXPERIENCE
        </button>
      </div>
    </section>
  );
}

function TouchCursor() {
  const cursorRef = useRef(null);

  useEffect(() => {
    const handlePointerMove = (event) => {
      if (!cursorRef.current) return;

      cursorRef.current.style.transform = `translate3d(${event.clientX}px, ${event.clientY}px, 0) translate(-50%, -50%)`;
      cursorRef.current.classList.add('is-visible');
    };

    const handlePointerLeave = () => {
      cursorRef.current?.classList.remove('is-visible');
    };

    window.addEventListener('pointermove', handlePointerMove);
    document.addEventListener('pointerleave', handlePointerLeave);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, []);

  return <div ref={cursorRef} className="touch-cursor" />;
}

function App() {
  const [hasEntered, setHasEntered] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [currentGuideStep, setCurrentGuideStep] = useState(0);
  const [isStepFading, setIsStepFading] = useState(false);
  const guideStepTimeoutRef = useRef(null);

  useEffect(() => {
    setShowGuide(!localStorage.getItem('hichord_guide_seen'));
  }, []);

  const closeGuide = (persist = false) => {
    if (persist) {
      localStorage.setItem('hichord_guide_seen', 'true');
    }
    setShowGuide(false);
    setIsStepFading(false);
  };

  const openGuide = () => {
    window.clearTimeout(guideStepTimeoutRef.current);
    setCurrentGuideStep(0);
    setIsStepFading(false);
    setShowGuide(true);
  };

  const changeGuideStep = (nextStep) => {
    window.clearTimeout(guideStepTimeoutRef.current);
    setIsStepFading(true);
    guideStepTimeoutRef.current = window.setTimeout(() => {
      setCurrentGuideStep(nextStep);
      setIsStepFading(false);
    }, 150);
  };

  const goToPreviousGuideStep = () => {
    changeGuideStep(Math.max(0, currentGuideStep - 1));
  };

  const goToNextGuideStep = () => {
    if (currentGuideStep === guideSteps.length - 1) {
      closeGuide(true);
      return;
    }

    changeGuideStep(Math.min(guideSteps.length - 1, currentGuideStep + 1));
  };

  useEffect(
    () => () => {
      window.clearTimeout(guideStepTimeoutRef.current);
    },
    [],
  );

  const handleEnter = () => {
    ensureAudioEngine();
    startAudioContext();
    setIsExiting(true);
    window.setTimeout(() => setHasEntered(true), 500);
  };

  return (
    <div
      style={{
        background: '#fff',
        height: '100vh',
        position: 'relative',
        width: '100vw',
      }}
    >
      {!hasEntered && <SplashScreen isExiting={isExiting} onEnter={handleEnter} />}
      <div className="canvas-fade" style={{ opacity: hasEntered ? 1 : 0 }}>
        {hasEntered && (
          <main className="app-shell">
            <TouchCursor />
            <Canvas
              shadows
              camera={{ position: [4.5, 3.2, 5.5], fov: 42 }}
              gl={{ antialias: true }}
            >
              <Scene />
            </Canvas>
            <HelpButton onClick={openGuide} />
            {showGuide && (
              <GuidePanel
                currentGuideStep={currentGuideStep}
                isStepFading={isStepFading}
                showGuide={showGuide}
                onBack={goToPreviousGuideStep}
                onClose={() => closeGuide(false)}
                onNext={goToNextGuideStep}
                onSkip={() => closeGuide(true)}
              />
            )}
          </main>
        )}
      </div>
    </div>
  );
}

export default App;
