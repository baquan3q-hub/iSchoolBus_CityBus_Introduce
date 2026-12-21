// TV window <-> laptop panel, same browser, no network.
const ch = new BroadcastChannel('citybus-tour');
export const send = (type, data = {}) => ch.postMessage({ type, ...data });
export const onMessage = (fn) => ch.addEventListener('message', (e) => fn(e.data));
