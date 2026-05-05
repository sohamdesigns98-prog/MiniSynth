import React from 'react';

function VolumeControl({ className = '', max = 0, min = -40, onChange, value = 0 }) {
  return (
    <input
      aria-label="Volume"
      className={className}
      max={max}
      min={min}
      onChange={(event) => onChange?.(Number(event.target.value))}
      type="range"
      value={value}
    />
  );
}

export default VolumeControl;
