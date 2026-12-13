// One message that survives a page change (e.g. "shop created" shown on the shop page).
let message = null;
export const setFlash = (kind, text) => { message = { kind, text }; };
export const takeFlash = () => { const m = message; message = null; return m; };
