if (window.parent !== window) {
  // OpenMetadata reads this preference at startup. Replace any earlier preference in the frame.
  try {
    sessionStorage.setItem('omAppMode', JSON.stringify({
      personaAppMode: null,
      mode: 'ai',
      source: 'manual'
    }));
  } catch {
    // The component can still load when the browser blocks session storage.
  }
}
