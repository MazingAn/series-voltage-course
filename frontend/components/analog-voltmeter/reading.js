export const dial = Object.freeze({ x: 240, y: 272, radius: 105, start: -58, sweep: 116 });

// A disconnected or floating input does not establish a measured potential.
// Its mechanical rest position happens to coincide with zero on the scale.
export function meterReading({ red, black, voltage, range = 3, covered = false, zeroMessage }) {
  if (!(range > 0 && Number.isFinite(range))) throw new RangeError('量程须为有限正数');
  if (voltage !== null && !Number.isFinite(voltage)) throw new TypeError('电压须为有限数或 null');
  let fraction = 0;
  let status = 'ready';
  let message = '表笔已接好';
  if (!red || !black || voltage === null) {
    status = 'floating';
    message = red && black ? '这两处之间的电压未定' : !red && !black ? '两支表笔悬空' : !red ? '红表笔悬空' : '黑表笔悬空';
  } else if (red === black) {
    status = 'same';
    message = '两支表笔接在同一点';
  } else if (voltage < 0) {
    status = 'reverse';
    message = '表笔反接，指针反向触底';
    fraction = -.035;
  } else if (voltage > range + 4 * Number.EPSILON * range) {
    status = 'overrange';
    message = '超出量程，指针到达右侧限位';
    fraction = 1.035;
  } else {
    fraction = Math.min(1, voltage / range);
    if (voltage === 0 && zeroMessage) {
      status = 'open';
      message = zeroMessage;
    }
  }
  return {
    status: covered ? 'covered' : status,
    message: covered ? '表盘已遮住' : message,
    angle: dial.start + fraction * dial.sweep
  };
}
