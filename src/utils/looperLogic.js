export function getLoopStatusText(loopState, loopFlash = null) {
  return (
    loopFlash ??
    {
      idle: 'LOOP READY',
      playing: 'LOOP PLAY',
      recording: 'LOOP REC',
      stopped: 'LOOP STOP',
    }[loopState]
  );
}

export function getLoopBeatTime(startTime, bpm, now = performance.now()) {
  return ((now - startTime) / 1000) * (bpm / 60);
}

export function getLoopDurationBeats(durationSeconds, bpm) {
  return Math.max(0.5, durationSeconds * (bpm / 60));
}
