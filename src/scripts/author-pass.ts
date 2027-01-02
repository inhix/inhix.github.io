/**
 * The pass that lets this browser write as the author of the site. The private
 * page of the comments service opens the blog with it after the #.
 */
const name = 'comments-author';

const given = /^#author=(\d+\.[0-9a-f]{64})$/.exec(location.hash)?.[1];
if (given) {
  // Out of the address, so it isn't shared by accident
  history.replaceState(history.state, '', location.pathname + location.search);
  try {
    localStorage.setItem(name, given);
  } catch {
    // Without storage there is nowhere to keep it.
  }
}

export function readPass() {
  try {
    return localStorage.getItem(name);
  } catch {
    return null;
  }
}

export function forgetPass() {
  try {
    localStorage.removeItem(name);
  } catch {
    // Then there was none.
  }
}
