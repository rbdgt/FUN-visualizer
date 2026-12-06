export type FunSlotId = 'fun1' | 'fun2' | 'fun3' | 'fun4';

export type SignalSourceId =
  | 'manualA'
  | 'manualB'
  | 'lfo1'
  | 'lfo2'
  | 'env1'
  | 'constantZero'
  | 'constantMax'
  | 'constantMin'
  | FunSlotId;

export type FunCategory =
  | 'arithmetic'
  | 'shaping'
  | 'trig-warp'
  | 'logic-sample'
  | 'filter-ramp'
  | 'feedback';

export interface FunState {
  prevY: number;
  prevA: number;
  prevB: number;
  heldValue: number;
  filterState: number;
  rampPhase: number;
}

export interface FunDefinition {
  id: string;
  label: string;          // e.g. "a(y+b)"
  name: string;           // e.g. "Feedback Multiply Sum"
  category: FunCategory;
  description: string;
  evaluate: (a: number, b: number, state: FunState, dt: number) => number;
}

export interface FunSlotConfig {
  id: FunSlotId;
  inputA: SignalSourceId;
  inputB: SignalSourceId;
  equationId: string;
}

export type LfoWaveform = 'sine' | 'triangle' | 'square' | 'sawUp' | 'sawDown' | 'sampleHold';

export interface LfoConfig {
  waveform: LfoWaveform;
  rateHz: number;         // 0.05 to 20 Hz
  bipolar: boolean;       // true: [-1, 1], false: [0, 1]
  phaseOffset: number;    // 0 to 1
}

export interface EnvelopeConfig {
  attackSec: number;
  decaySec: number;
  sustainLevel: number;   // [0, 1]
  releaseSec: number;
  bipolar: boolean;
}

export interface ScopeBuffers {
  capacity: number;
  writeIndex: number;
  inputsA: Record<FunSlotId, Float32Array>;
  inputsB: Record<FunSlotId, Float32Array>;
  outputsY: Record<FunSlotId, Float32Array>;
}