import { useState } from 'react';
import { calculatorResult, initialCalculator, pressCalculatorKey } from '../lib/calculator';

type MiniCalculatorProps = {
  onUseResult: (result: number) => void;
};

const buttons = [
  { label: 'مسح', key: 'C', className: 'calc-clear' },
  { label: '⌫', key: '⌫', className: '' },
  { label: '÷', key: '÷', className: 'calc-operator' },
  { label: '×', key: '×', className: 'calc-operator' },
  { label: '7', key: '7', className: '' },
  { label: '8', key: '8', className: '' },
  { label: '9', key: '9', className: '' },
  { label: '−', key: '−', className: 'calc-operator' },
  { label: '4', key: '4', className: '' },
  { label: '5', key: '5', className: '' },
  { label: '6', key: '6', className: '' },
  { label: '+', key: '+', className: 'calc-operator' },
  { label: '1', key: '1', className: '' },
  { label: '2', key: '2', className: '' },
  { label: '3', key: '3', className: '' },
  { label: '=', key: '=', className: 'calc-equals' },
  { label: '0', key: '0', className: 'calc-zero' },
  { label: '.', key: '.', className: '' },
];

export function MiniCalculator({ onUseResult }: MiniCalculatorProps) {
  const [calculator, setCalculator] = useState(initialCalculator);
  const result = calculatorResult(calculator);

  return (
    <div className="calculator-panel" aria-label="الحاسبة الجانبية">
      <div className="calculator-display" dir="ltr" aria-live="polite">{calculator.display}</div>
      <div className="calculator-keys">
        {buttons.map((button) => (
          <button
            key={button.key}
            type="button"
            className={`calc-key ${button.className}`}
            onClick={() => setCalculator((current) => pressCalculatorKey(current, button.key))}
          >
            {button.label}
          </button>
        ))}
      </div>
      {calculator.error && <small className="calculator-error">{calculator.error}</small>}
      <button
        className="btn calc-use-result"
        type="button"
        disabled={result === null}
        onClick={() => { if (result !== null) onUseResult(result); }}
      >
        استخدام الناتج في الساعات
      </button>
    </div>
  );
}
