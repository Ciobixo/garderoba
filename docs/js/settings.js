/** Small choices kept on this phone. The app must keep working when they are unavailable. */
export function readSetting(key) {
  try {
    return localStorage.getItem(key);
  } catch (error) {
    console.error('Settings are unavailable', error);
    return null;
  }
}

export function writeSetting(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (error) {
    console.error('The setting could not be saved', error);
  }
}
