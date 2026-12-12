// Replay only a throttled or timed-out seat request with the same device ID.
// Invalid passwords and trade requests must never be retried here.
export async function waitForStudentSession(enter, signal, onWait, sleep = delay) {
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    try {
      const player = await enter();
      signal.throwIfAborted();
      return player;
    } catch (error) {
      signal.throwIfAborted();
      if (error.status !== 429 && !['57014','55P03'].includes(error.code)) throw error;
      if (attempt >= 3) throw new Error('입장 요청이 몰리고 있어요. 입력한 내용으로 잠시 후 다시 시도하세요.', { cause: error });
      const ms = 1500 * (2 ** attempt) + Math.floor(Math.random() * 1500);
      onWait(Date.now() + ms);
      await sleep(ms, signal);
      onWait(null);
    }
  }
}

function delay(ms, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', cancel);
      resolve();
    }, ms);
    function cancel() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener('abort', cancel, { once: true });
  });
}

// Only replay the same learning record after a database timeout. A draft
// replaces its own fields, and the server returns the first sealed report.
export async function retryLearningWrite(op, send, sleep = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await send();
    } catch (error) {
      if (!['save', 'submit'].includes(op) || !['57014', '55P03', 'PGRST003'].includes(error?.code) || attempt >= 2) throw error;
      await sleep(800 * 2 ** attempt + Math.floor(Math.random() * 700));
    }
  }
}
