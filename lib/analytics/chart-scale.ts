export interface AdaptiveYAxisScale {
  domain: [number, number];
  ticks: number[];
  step: number;
  average: number;
  minVal: number;
  maxVal: number;
  isAdapted: boolean;
}

const NICE_MULTIPLIERS = [1, 2, 2.5, 5] as const;

function buildCandidateSteps(maxSpan: number): number[] {
  const steps: number[] = [];
  let power = 1;

  while (power <= Math.max(1000, maxSpan * 10)) {
    for (const mult of NICE_MULTIPLIERS) {
      const candidate = power * mult;
      if (candidate >= 1 && Number.isInteger(candidate)) {
        steps.push(candidate);
      }
    }
    power *= 10;
  }

  return Array.from(new Set(steps)).sort((a, b) => a - b);
}

/**
 * Calcula domínio e marcações (ticks) adaptativos para o eixo Y do gráfico de evolução,
 * centralizando a faixa visual na variação real em torno da média para destacar nuances
 * tanto na Estaca quanto nas Unidades.
 */
export function computeAdaptiveAttendanceYAxis(values: number[]): AdaptiveYAxisScale {
  const validValues = values.filter((v) => Number.isFinite(v) && v >= 0);

  if (validValues.length === 0) {
    return {
      domain: [0, 4],
      ticks: [0, 1, 2, 3, 4],
      step: 1,
      average: 0,
      minVal: 0,
      maxVal: 0,
      isAdapted: false,
    };
  }

  const minVal = Math.min(...validValues);
  const maxVal = Math.max(...validValues);
  const rawAverage = validValues.reduce((sum, v) => sum + v, 0) / validValues.length;
  const average = Math.round(rawAverage);

  if (maxVal === 0) {
    return {
      domain: [0, 4],
      ticks: [0, 1, 2, 3, 4],
      step: 1,
      average: 0,
      minVal: 0,
      maxVal: 0,
      isAdapted: false,
    };
  }

  const spread = maxVal - minVal;
  const pad = Math.max(spread * 0.25, rawAverage * 0.06, 1);

  let rawMin = minVal - pad;
  let rawMax = maxVal + pad;

  const minBand = Math.max(4, rawAverage * 0.2);
  if (rawMax - rawMin < minBand) {
    const mid = (minVal + maxVal) / 2;
    rawMin = mid - minBand / 2;
    rawMax = mid + minBand / 2;
  }

  rawMin = Math.max(0, rawMin);

  const candidateSteps = buildCandidateSteps(Math.max(rawMax - rawMin, maxVal));

  let chosenStep = candidateSteps[candidateSteps.length - 1] ?? 1;
  let chosenMin = 0;
  let chosenMax = Math.ceil(rawMax);

  for (const step of candidateSteps) {
    let yMin = Math.floor(rawMin / step) * step;
    let yMax = Math.ceil(rawMax / step) * step;

    if (minVal === 0 || yMin <= step) {
      yMin = 0;
    }

    if (yMax <= maxVal) {
      yMax += step;
    }

    if (yMin > 0 && yMin >= minVal) {
      yMin = Math.max(0, yMin - step);
      if (yMin <= step) {
        yMin = 0;
      }
    }

    const tickCount = Math.round((yMax - yMin) / step) + 1;
    if (tickCount <= 6) {
      chosenStep = step;
      chosenMin = yMin;
      chosenMax = yMax;
      break;
    }
  }

  const ticks: number[] = [];
  for (let tick = chosenMin; tick <= chosenMax; tick += chosenStep) {
    ticks.push(tick);
  }

  return {
    domain: [chosenMin, chosenMax],
    ticks,
    step: chosenStep,
    average,
    minVal,
    maxVal,
    isAdapted: chosenMin > 0,
  };
}
