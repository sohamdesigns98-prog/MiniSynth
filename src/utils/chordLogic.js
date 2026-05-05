import * as Tone from 'tone';

export const chromaticKeys = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const majorScaleSemitoneOffsets = [0, 2, 4, 5, 7, 9, 11];
export const majorKeyChordQualities = ['MAJ', 'MIN', 'MIN', 'MAJ', 'MAJ', 'MIN', 'DIM'];

export function getKeySemitoneOffset(activeKey) {
  return Math.max(0, chromaticKeys.indexOf(activeKey));
}

export function transposeChord(notes, activeKey) {
  const semitones = getKeySemitoneOffset(activeKey);

  return notes.map((note) => Tone.Frequency(note).transpose(semitones).toNote());
}

export function transposeNote(note, semitones) {
  return Tone.Frequency(note).transpose(semitones).toNote();
}

export function getChordVariation(notes, voice) {
  if (notes.length === 0 || voice === 'NORMAL') return notes;

  const [root, third, fifth] = notes;

  if (voice === 'OPEN') {
    return [root, transposeNote(fifth, 12), transposeNote(third, 12)];
  }

  if (voice === 'BASS') {
    return [transposeNote(root, -12), root, third, fifth];
  }

  if (voice === 'SEVENTH') {
    const seventhInterval = notes.length >= 3 ? 10 : 11;
    return [...notes, transposeNote(root, seventhInterval)];
  }

  if (voice === 'LIFT') {
    return [third, fifth, transposeNote(root, 12)];
  }

  return notes;
}

export const applyChordVoice = getChordVariation;

export function getChordNameForDegree(activeKey, degree) {
  const degreeIndex = Number(degree) - 1;
  const keyIndex = getKeySemitoneOffset(activeKey);

  if (degreeIndex < 0 || degreeIndex >= majorScaleSemitoneOffsets.length) {
    return '--';
  }

  const root = chromaticKeys[(keyIndex + majorScaleSemitoneOffsets[degreeIndex]) % chromaticKeys.length];
  return `${root} ${majorKeyChordQualities[degreeIndex]}`;
}
