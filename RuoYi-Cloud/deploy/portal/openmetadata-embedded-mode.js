if (window.parent !== window) {
  // OpenMetadata reads this session preference when its application bundle starts.
  sessionStorage.setItem('omAppMode', JSON.stringify({
    personaAppMode: null,
    mode: 'ai',
    source: 'manual'
  }));
}
