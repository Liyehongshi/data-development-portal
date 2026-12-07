if (window.parent !== window) {
  // OpenMetadata reads this session preference when its application bundle starts and then
  // keeps any value whose source is not "boot". Seed it only when nothing is stored yet so a
  // mode the user switches to inside the frame survives the next navigation.
  try {
    if (sessionStorage.getItem('omAppMode') === null) {
      sessionStorage.setItem('omAppMode', JSON.stringify({
        personaAppMode: null,
        mode: 'ai',
        source: 'manual'
      }));
    }
  } catch (error) {
    // Storage blocked (private mode or a stricter CSP): OpenMetadata keeps its own default.
  }
}
