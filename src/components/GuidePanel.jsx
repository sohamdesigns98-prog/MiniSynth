import guideSteps from '../data/guideSteps';
import React from 'react';

function renderGuideContent(content) {
  const parts = content.split(/(\[[^\]]+\])/g);

  return parts.map((part, index) => {
    if (part.startsWith('[') && part.endsWith(']')) {
      return (
        <span key={`${part}-${index}`} className="guide-highlight-word">
          {part.slice(1, -1)}
        </span>
      );
    }

    return part;
  });
}

function GuidePanel({
  currentGuideStep,
  isStepFading,
  onBack,
  onClose,
  onNext,
  onSkip,
  showGuide,
}) {
  const step = guideSteps[currentGuideStep];
  const isFirstStep = currentGuideStep === 0;
  const isLastStep = currentGuideStep === guideSteps.length - 1;

  return (
    <aside className={`guide-panel${showGuide ? ' is-open' : ''}`} aria-live="polite">
      <div className="guide-header">
        <button aria-label="Close guide" className="guide-close" onClick={onClose} type="button">
          ×
        </button>
      </div>
      <div className={`guide-content${isStepFading ? ' is-fading' : ''}`}>
        <h2>{step.title}</h2>
        <p>{renderGuideContent(step.content)}</p>
      </div>
      <div className="guide-footer">
        <div>
          {!isFirstStep && (
            <button className="guide-nav-button" onClick={onBack} type="button">
              ← Back
            </button>
          )}
          {isFirstStep && (
            <button className="guide-skip" onClick={onSkip} type="button">
              Skip
            </button>
          )}
        </div>
        <button className="guide-nav-button" onClick={onNext} type="button">
          {isLastStep ? 'Start playing →' : 'Next →'}
        </button>
      </div>
    </aside>
  );
}

export default GuidePanel;
