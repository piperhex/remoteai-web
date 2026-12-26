export function detachedId() {
  const route = new URLSearchParams(location.search).get('window') || location.hash;
  return /^#?\/?android-display\/([\da-f-]{36})$/i.exec(route)?.[1];
}
