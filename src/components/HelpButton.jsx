import React from 'react';

function HelpButton({ onClick }) {
  return (
    <button className="guide-help-button" onClick={onClick} type="button">
      ?
    </button>
  );
}

export default HelpButton;
