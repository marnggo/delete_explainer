// Open questions for the playground. They have no order, and each one ticks itself off when it happens.
import { PIECES } from './drive.js';

export const IDEAS = [
  ['Can a deleted photo come back whole?', 'Yes, because nothing had been saved in its squares yet.'],
  ['Can one come back with pieces missing?', 'Yes, because a new photo had taken some of its squares.'],
  ['Can you lose every piece of a photo?', 'Yes, once other photos have been saved in all twelve squares.'],
  ['What does a solid state drive do differently?', 'It clears freed squares by itself. Choose SSD at the top to use one.'],
];

/** Which ideas the drive shows right now. `count` is how many squares a recovery just read, `wiped` how many the drive cleared. */
export function discover(drive, { count = 0, wiped = 0 } = {}) {
  const lost = drive.type === 'disk' && Object.values(drive.state.files).some((f) => f.status === 'gone' && !drive.readable(f.id));
  return [count === PIECES, count > 0 && count < PIECES, lost, wiped > 0].flatMap((yes, i) => (yes ? [i] : []));
}
