import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CanvasTexture, LinearFilter } from 'three';

const chromaticKeys = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const keyChipLayout = { width: 56, height: 22, gap: 8, startX: 72, startY: 114 };
const effectNames = ['rev', 'dly', 'chr'];
const fxPresetLayout = { width: 78, height: 22, gap: 9, startX: 38, startY: 158 };
const fxBarLayout = { width: 112, height: 6, startX: 78, startY: 112, rowGap: 30 };
const arpPatterns = [
  { id: 'up', label: 'ARP ↑', tonePattern: 'up' },
  { id: 'down', label: 'ARP ↓', tonePattern: 'down' },
  { id: 'upDown', label: 'ARP ↕', tonePattern: 'upDown' },
  { id: 'random', label: 'ARP ?', tonePattern: 'random' },
];
const arpChipLayout = { width: 104, height: 24, gap: 10, startX: 24, startY: 86 };
const modeChipLayout = { width: 96, height: 24, gap: 12, startX: 24, startY: 142 };
const voiceChipLayout = { height: 24, startX: 348, startY: 142, width: 140 };
const instrumentPresets = { saw: {}, strings: {}, piano: {}, pad: {}, organ: {} };

function OLEDDisplay({
  activeDegree,
  activeKey,
  activePanel,
  activePreset,
  arpPattern,
  bpm,
  bpmFlash,
  chordVoice,
  currentChord,
  fxLevels,
  holdEnabled,
  loopStatus,
  selectedBpmControl,
  selectedFx,
  strumEnabled,
  onArpSelect,
  onBpmChange,
  onEffectChange,
  onKeySelect,
  onModeToggle,
  onPresetSelect,
  onTapTempo,
  onVoiceSelect,
  onVoiceStep,
}) {
  const clickRegionsRef = useRef([]);
  const lastStaticRenderKey = useRef('');
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 200;

    const canvasTexture = new CanvasTexture(canvas);
    canvasTexture.minFilter = LinearFilter;
    canvasTexture.magFilter = LinearFilter;
    canvasTexture.anisotropy = 4;
    return canvasTexture;
  }, []);

  useFrame(({ clock }) => {
    const canvas = texture.image;
    const context = canvas.getContext('2d');
    const elapsed = clock.getElapsedTime();
    const pulse = 0.5 + Math.sin(elapsed * 4.2) * 0.18;
    const scan = (elapsed * 46) % canvas.height;
    const staticRenderKey = JSON.stringify({
      activeKey,
      activePanel,
      activePreset,
      arpPattern,
      bpm,
      bpmFlash,
      chordVoice,
      fxLevels,
      holdEnabled,
      loopStatus,
      selectedBpmControl,
      selectedFx,
      strumEnabled,
    });

    if (activePanel !== null && lastStaticRenderKey.current === staticRenderKey) {
      return;
    }
    if (activePanel !== null) {
      lastStaticRenderKey.current = staticRenderKey;
    } else {
      lastStaticRenderKey.current = '';
    }
    const nextClickRegions = [];
    const addClickRegion = (region) => {
      nextClickRegions.push(region);
    };
    const drawModeHeader = (label, value) => {
      context.textBaseline = 'top';
      context.textAlign = 'left';
      context.shadowBlur = 0;
      context.font = '700 11px "Space Mono", "SFMono-Regular", Menlo, Consolas, monospace';
      context.fillStyle = '#6a625c';
      context.fillText(label, 24, 18);

      if (value) {
        context.textAlign = 'right';
        context.font = '700 14px "Space Mono", "SFMono-Regular", Menlo, Consolas, monospace';
        context.fillStyle = '#ff7a35';
        context.fillText(value, 488, 16);
        context.textAlign = 'left';
      }
    };
    const drawMainValue = (value, x = 24, y = 48, size = 34) => {
      context.textAlign = 'left';
      context.textBaseline = 'top';
      context.shadowColor = 'rgba(232, 93, 4, 0.42)';
      context.shadowBlur = 8;
      context.font = `700 ${size}px "Space Mono", "SFMono-Regular", Menlo, Consolas, monospace`;
      context.fillStyle = '#ff7a35';
      context.fillText(value, x, y);
      context.shadowBlur = 0;
    };
    const drawChip = ({ h, isActive, isSelected, label, w, x, y }) => {
      context.beginPath();
      context.roundRect(x, y, w, h, 4);
      context.fillStyle = isActive ? '#e85d04' : '#171413';
      context.fill();
      context.strokeStyle = isSelected ? '#e85d04' : 'rgba(120, 105, 96, 0.34)';
      context.lineWidth = isSelected ? 1.5 : 1;
      context.stroke();

      context.font = '700 10px "Space Mono", "SFMono-Regular", Menlo, Consolas, monospace';
      context.fillStyle = isActive ? '#110b08' : isSelected ? '#e85d04' : '#69615b';
      context.textAlign = 'center';
      context.textBaseline = 'top';
      context.fillText(label, x + w / 2, y + 6);
      context.textAlign = 'left';
    };

    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#0d0b0a';
    context.fillRect(0, 0, canvas.width, canvas.height);

    if (activePanel === null) {
      const chordName = currentChord ?? '--';
      const degrees = [
        ['1', 'I'],
        ['2', 'II'],
        ['3', 'III'],
        ['4', 'IV'],
        ['5', 'V'],
        ['6', 'VI'],
        ['7', 'VII'],
      ];

      drawModeHeader('CHORD', loopStatus || `${bpm} BPM`);
      drawMainValue(chordName, 24, 46, chordName.length > 6 ? 30 : 36);

      context.font = '700 13px "Space Mono", "SFMono-Regular", Menlo, Consolas, monospace';
      degrees.forEach(([degree, label], index) => {
        context.fillStyle = activeDegree === degree ? '#e85d04' : '#333';
        context.fillText(label, 40 + index * 62, 108);
      });

      context.beginPath();
      context.strokeStyle = 'rgba(232, 93, 4, 0.4)';
      context.lineWidth = 1.5;
      const waveY = 158;
      const amplitude = 8;
      const frequency = (Math.PI * 2 * 3) / canvas.width;
      const phase = elapsed * 2.4;

      for (let x = 0; x <= canvas.width; x += 2) {
        const y = waveY + Math.sin(x * frequency + phase) * amplitude;
        if (x === 0) {
          context.moveTo(x, y);
        } else {
          context.lineTo(x, y);
        }
      }
      context.stroke();

      clickRegionsRef.current = nextClickRegions;
      texture.needsUpdate = true;
      return;
    }

    if (activePanel === 'key') {
      const { gap, height, startX, startY, width } = keyChipLayout;

      drawModeHeader('KEY MODE', loopStatus || currentChord || 'CHORD --');
      drawMainValue(activeKey, 24, 48, 44);

      chromaticKeys.forEach((key, index) => {
        const col = index % 6;
        const row = Math.floor(index / 6);
        const chipX = startX + col * (width + gap);
        const chipY = startY + row * (height + gap);
        const isActive = key === activeKey;

        drawChip({ h: height, isActive, isSelected: isActive, label: key, w: width, x: chipX, y: chipY });
        addClickRegion({
          action: () => onKeySelect(key),
          h: height,
          w: width,
          x: chipX,
          y: chipY,
        });
      });
      context.textAlign = 'left';

      clickRegionsRef.current = nextClickRegions;
      texture.needsUpdate = true;
      return;
    }

    if (activePanel === 'fx') {
      const presets = Object.keys(instrumentPresets);
      const { gap, height, startX, startY, width } = fxPresetLayout;
      const selectedEffectValue = Math.round((fxLevels[selectedFx] ?? 0) * 100);

      drawModeHeader('FX MODE', loopStatus || activePreset.toUpperCase());
      drawMainValue(`${selectedFx.toUpperCase()} ${selectedEffectValue}%`, 24, 48, 32);

      presets.forEach((preset, index) => {
        const chipX = startX + index * (width + gap);
        const isActive = preset === activePreset;

        drawChip({
          h: height,
          isActive,
          isSelected: isActive,
          label: preset.toUpperCase(),
          w: width,
          x: chipX,
          y: startY,
        });
        addClickRegion({
          action: () => onPresetSelect(preset),
          h: height,
          w: width,
          x: chipX,
          y: startY,
        });
      });
      context.textAlign = 'left';

      effectNames.forEach((effectName, index) => {
        const label = effectName.toUpperCase();
        const barX = fxBarLayout.startX + index * (fxBarLayout.width + 46);
        const barY = fxBarLayout.startY;
        const isSelected = selectedFx === effectName;
        const value = fxLevels[effectName];

        context.font = '700 10px "Space Mono", "SFMono-Regular", Menlo, Consolas, monospace';
        context.fillStyle = isSelected ? '#e85d04' : '#666';
        context.fillText(label, barX, barY - 18);

        context.fillStyle = '#222';
        context.fillRect(barX, barY, fxBarLayout.width, fxBarLayout.height);
        context.fillStyle = '#e85d04';
        context.fillRect(barX, barY, fxBarLayout.width * value, fxBarLayout.height);

        if (isSelected) {
          context.strokeStyle = '#e85d04';
          context.lineWidth = 1;
          context.strokeRect(
            barX - 3,
            barY - 4,
            fxBarLayout.width + 6,
            fxBarLayout.height + 8,
          );
        }
        addClickRegion({
          action: (px) => {
            const value = Math.min(1, Math.max(0, (px - barX) / fxBarLayout.width));
            onEffectChange(effectName, value);
          },
          h: fxBarLayout.height + 12,
          w: fxBarLayout.width,
          x: barX,
          y: barY - 6,
        });
      });

      clickRegionsRef.current = nextClickRegions;
      texture.needsUpdate = true;
      return;
    }

    if (activePanel === 'bpm') {
      const activeArpLabel = arpPatterns.find((pattern) => pattern.id === arpPattern)?.label ?? 'ARP OFF';
      const mainBpmValue = selectedBpmControl === 'voice' ? chordVoice : String(bpm);
      const mainBpmLabel = selectedBpmControl === 'voice' ? 'VOICE' : 'BPM';

      drawModeHeader('BPM MODE', loopStatus || activeArpLabel);
      drawMainValue(`${mainBpmValue} ${mainBpmLabel}`, 24, 46, mainBpmValue.length > 4 ? 28 : 36);

      arpPatterns.forEach((pattern, index) => {
        const chipX = arpChipLayout.startX + index * (arpChipLayout.width + arpChipLayout.gap);
        const isActive = arpPattern === pattern.id;
        const isSelected = selectedBpmControl === pattern.id;

        drawChip({
          h: arpChipLayout.height,
          isActive,
          isSelected,
          label: pattern.label,
          w: arpChipLayout.width,
          x: chipX,
          y: arpChipLayout.startY,
        });
        addClickRegion({
          action: () => onArpSelect(pattern.id),
          h: arpChipLayout.height,
          w: arpChipLayout.width,
          x: chipX,
          y: arpChipLayout.startY,
        });
      });

      [
        ['hold', 'HOLD', holdEnabled],
        ['strum', 'STRUM', strumEnabled],
        ['tap', 'TAP', bpmFlash],
      ].forEach((mode, index) => {
        const [, label, isActive] = mode;
        const chipX = modeChipLayout.startX + index * (modeChipLayout.width + modeChipLayout.gap);
        const isSelected = selectedBpmControl === mode[0];

        drawChip({
          h: modeChipLayout.height,
          isActive,
          isSelected,
          label,
          w: modeChipLayout.width,
          x: chipX,
          y: modeChipLayout.startY,
        });
        addClickRegion({
          action: () => {
            if (mode[0] === 'tap') {
              onTapTempo();
            } else {
              onModeToggle(mode[0]);
            }
          },
          h: modeChipLayout.height,
          w: modeChipLayout.width,
          x: chipX,
          y: modeChipLayout.startY,
        });
      });
      context.textAlign = 'left';

      const isVoiceSelected = selectedBpmControl === 'voice';
      drawChip({
        h: voiceChipLayout.height,
        isActive: false,
        isSelected: isVoiceSelected,
        label: `VOICE ${chordVoice}`,
        w: voiceChipLayout.width,
        x: voiceChipLayout.startX,
        y: voiceChipLayout.startY,
      });
      addClickRegion({
        action: () => onVoiceSelect(),
        h: voiceChipLayout.height,
        w: voiceChipLayout.width,
        x: voiceChipLayout.startX,
        y: voiceChipLayout.startY,
      });

      clickRegionsRef.current = nextClickRegions;
      texture.needsUpdate = true;
      return;
    }

    const screens = {
    };
    const screen = screens[activePanel];

    context.globalAlpha = 0.2;
    context.fillStyle = '#f05a24';
    for (let y = 18; y < canvas.height; y += 20) {
      context.fillRect(0, y, canvas.width, 1);
    }

    context.globalAlpha = 0.3;
    context.fillRect(0, scan, canvas.width, 2);
    context.globalAlpha = 1;

    context.font = '700 46px "SFMono-Regular", Menlo, Consolas, monospace';
    context.textBaseline = 'top';
    context.shadowColor = '#ff6a2b';
    context.shadowBlur = 8 + pulse * 8;
    context.fillStyle = '#ff6a2b';
    context.fillText(screen.title, 24, 20);

    context.font = '600 30px "SFMono-Regular", Menlo, Consolas, monospace';
    context.shadowBlur = 7;
    context.fillStyle = '#ff8a45';
    context.fillText(screen.primary, 26, 70);

    context.font = '500 22px "SFMono-Regular", Menlo, Consolas, monospace';
    context.shadowBlur = 5;
    context.fillStyle = '#ff6a2b';
    context.fillText(screen.secondary, 28, 112);

    context.shadowBlur = 8 + pulse * 7;
    context.strokeStyle = '#f05a24';
    context.lineWidth = 5;
    context.beginPath();
    for (let x = 28; x <= 486; x += 14) {
      const y = 166 + Math.sin(elapsed * 3 + x * 0.035) * 10;
      if (x === 28) {
        context.moveTo(x, y);
      } else {
        context.lineTo(x, y);
      }
    }
    context.stroke();

    context.shadowBlur = 0;
    texture.needsUpdate = true;
  });

  const handlePointerDown = (event) => {
    if (!event.uv) return;

    event.stopPropagation();
    const canvas = texture.image;
    const px = event.uv.x * canvas.width;
    const py = (1 - event.uv.y) * canvas.height;
    const hit = clickRegionsRef.current.find(
      (region) =>
        px >= region.x && px <= region.x + region.w && py >= region.y && py <= region.y + region.h,
    );

    if (hit) {
      hit.action(px, py);
      lastStaticRenderKey.current = '';
      texture.needsUpdate = true;
    }
  };

  const handleWheel = (event) => {
    if (activePanel !== 'bpm') return;

    event.stopPropagation();
    onBpmChange(event.deltaY < 0 ? 1 : -1);
  };

  return (
    <mesh
      position={[0.78, 0.88, 0.31]}
      castShadow
      receiveShadow
      onPointerDown={handlePointerDown}
      onWheel={handleWheel}
    >
      <planeGeometry args={[2.44, 0.52]} />
      <meshStandardMaterial
        map={texture}
        color="#ffffff"
        emissive="#f05a24"
        emissiveIntensity={0.05}
        roughness={0.32}
        metalness={0.18}
      />
    </mesh>
  );
}

export default OLEDDisplay;
