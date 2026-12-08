export type CalculatorOperator = '+' | '−' | '×' | '÷';
export type CalculatorState = {
  display: string;
  accumulator: number | null;
  operator: CalculatorOperator | null;
  awaitingOperand: boolean;
  error: string;
};

export function initialCalculator(): CalculatorState {
  return { display: '0', accumulator: null, operator: null, awaitingOperand: false, error: '' };
}

function applyOperation(left: number, operator: CalculatorOperator, right: number): number {
  if (operator === '+') return left + right;
  if (operator === '−') return left - right;
  if (operator === '×') return left * right;
  return right === 0 ? Number.NaN : left / right;
}

function tidyNumber(value: number): string {
  return String(Number(value.toFixed(8)));
}

export function pressCalculatorKey(current: CalculatorState, key: string): CalculatorState {
  if (key === 'C') return initialCalculator();
  if (key === '⌫') {
    if (current.awaitingOperand) return { ...current, display: '0', awaitingOperand: false, error: '' };
    const shortened = current.display.length > 1 ? current.display.slice(0, -1) : '0';
    return { ...current, display: shortened === '-' ? '0' : shortened, error: '' };
  }
  if (/^\d$/.test(key)) {
    const display = current.awaitingOperand || current.display === '0' ? key : `${current.display}${key}`;
    return { ...current, display, awaitingOperand: false, error: '' };
  }
  if (key === '.') {
    if (current.awaitingOperand) return { ...current, display: '0.', awaitingOperand: false, error: '' };
    return current.display.includes('.') ? current : { ...current, display: `${current.display}.`, error: '' };
  }

  const operators: CalculatorOperator[] = ['+', '−', '×', '÷'];
  if (operators.includes(key as CalculatorOperator)) {
    const operator = key as CalculatorOperator;
    const displayedValue = Number(current.display);
    if (current.operator && current.accumulator !== null && !current.awaitingOperand) {
      const result = applyOperation(current.accumulator, current.operator, displayedValue);
      if (!Number.isFinite(result)) return { ...initialCalculator(), error: 'لا يمكن القسمة على صفر.' };
      const normalized = Number(tidyNumber(result));
      return { display: tidyNumber(normalized), accumulator: normalized, operator, awaitingOperand: true, error: '' };
    }
    return {
      ...current,
      accumulator: current.operator && current.accumulator !== null ? current.accumulator : displayedValue,
      operator,
      awaitingOperand: true,
      error: '',
    };
  }

  if (key === '=') {
    if (!current.operator || current.accumulator === null || current.awaitingOperand) return current;
    const result = applyOperation(current.accumulator, current.operator, Number(current.display));
    if (!Number.isFinite(result)) return { ...initialCalculator(), error: 'لا يمكن القسمة على صفر.' };
    return {
      display: tidyNumber(result),
      accumulator: null,
      operator: null,
      awaitingOperand: true,
      error: '',
    };
  }

  return current;
}

export function calculatorResult(state: CalculatorState): number | null {
  const result = Number(state.display);
  return !state.error && Number.isFinite(result) && result >= 0 ? result : null;
}
