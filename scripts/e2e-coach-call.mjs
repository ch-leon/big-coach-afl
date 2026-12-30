/** A break can cover the speed button between taps, including on the way back to
 * ×8 after a successful call. Only the final whistle removes the need to set it. */
export async function setCoachSpeed(speed, { matchSpeed, halfTimePending, playHalfTime, finished }) {
  if (await finished()) return false;
  if (await halfTimePending()) await playHalfTime();
  try {
    await matchSpeed(speed);
  } catch (err) {
    if (err?.name !== 'TimeoutError') throw err;
    if (await finished()) return false;
    if (!(await halfTimePending())) throw err;
    await playHalfTime();
    // Read the button again. One or two taps may already have landed.
    await matchSpeed(speed);
  }
  return true;
}

/** Poll an actual set call, handling half-time even if it appears after polling starts.
 * The game deliberately waits on that sheet; an empty tray there is not a defect.
 * Still fail at the caller if no genuine call lands within the bounded attempts. */
export async function pollCoachCall({ halfTimePending, playHalfTime, attemptCall, wait, finished = async () => false, attempts = 120 }) {
  let empty = 0;
  const refused = [];
  for (let i = 0; i < attempts; i++) {
    if (await halfTimePending()) await playHalfTime();
    const got = await attemptCall();
    if (got?.made) return { call: got, empty, refused };
    if (got) refused.push(got.call); else empty++;
    if (!got && await finished()) return { call: null, finished: true, empty, refused };
    await wait(250);
  }
  return { call: null, empty, refused };
}
