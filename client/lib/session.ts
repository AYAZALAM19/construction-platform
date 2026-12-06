// Kept in its own file so tests can replace it (jsdom cannot really navigate).
export function redirectToLogin() {
  window.location.assign('/login');
}
