// Only retry the anonymous sign-in, never the seat claim or an order.
export async function waitForStudentSession(signIn, signal, onWait, sleep = delay) {
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    try {
      const user = await signIn();
      signal.throwIfAborted();
      return user;
    } catch (error) {
      signal.throwIfAborted();
      if (error.status !== 429 && error.code !== 'over_request_rate_limit') throw error;
      if (attempt >= 12) throw new Error('네트워크의 신규 입장 한도가 아직 가득 찼어요. 교사에게 알려 주세요. 입력한 내용으로 다시 시도할 수 있습니다.', { cause: error });
      const ms = 120000 + Math.floor(Math.random() * 12000);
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
