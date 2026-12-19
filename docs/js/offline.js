/** Stores the app on the phone for use without internet, and looks for a new version when it is reopened. */
export async function setUpOffline() {
  // Missing over plain http, such as on the local Wi-Fi address.
  if (!navigator.serviceWorker) return;
  try {
    const registration = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return;
      registration.update().catch((error) => console.warn('Could not look for a new version', error));
    });
  } catch (error) {
    console.error('The app could not be stored for offline use', error);
  }
}
