interface CallAttempt { call: string; made: boolean; badge: string; lit: boolean }
interface HalfTime {
  halfTimePending(): Promise<boolean>;
  playHalfTime(): Promise<void>;
}
interface PollOptions extends HalfTime {
  attemptCall(): Promise<CallAttempt | null>;
  wait(milliseconds: number): Promise<void>;
  attempts?: number;
  finished?(): Promise<boolean>;
}
export function setCoachSpeed(speed: number, options: HalfTime & {
  matchSpeed(speed: number): Promise<void>;
  finished(): Promise<boolean>;
}): Promise<boolean>;
export function pollCoachCall(options: PollOptions): Promise<{ call: CallAttempt | null; empty: number; refused: string[]; finished?: true }>;
