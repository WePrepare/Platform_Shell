/**
 * Stands in for M23 (Immersiveness) where its repo is not cloned beside this one: the interview screen still builds,
 * and every head faces the student.
 */
export const REDUCED_MOTION_TURN_SCALE = 0.5;

export interface GazeDirection {
  x: number;
  y: number;
}

export function createPanelGaze(_deps: { now: () => number; random: () => number }) {
  return { toward: (_room: unknown, _tiles: unknown, _id: string): GazeDirection | null => null };
}
