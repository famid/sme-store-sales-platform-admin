// The platform admin's login, kept in this browser so a reload does not log out.
// (Tokens only; the password is never stored.)
const KEY = 'dokan-admin-session';

export const session = {
  get() {
    try {
      return JSON.parse(localStorage.getItem(KEY) || 'null');
    } catch (e) {
      return null;
    }
  },
  set(value) {
    try {
      localStorage.setItem(KEY, JSON.stringify(value));
    } catch (e) {
      /* storage blocked: the login lasts until the page is closed */
    }
  },
  clear() {
    try {
      localStorage.removeItem(KEY);
    } catch (e) {
      /* ignore */
    }
  },
};
