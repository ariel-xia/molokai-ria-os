function launchApp(appType) {
  if (window.electronAPI && window.electronAPI.launchApp) {
    window.electronAPI.launchApp(appType);
  } else {
    console.error('Electron API not available');
  }
}

function handleKeyPress(event, appType) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    launchApp(appType);
  }
}

// Add keyboard navigation
document.addEventListener('DOMContentLoaded', () => {
  const appCards = document.querySelectorAll('.app-card');
  
  appCards.forEach((card) => {
    card.addEventListener('click', (e) => {
      const appType = e.currentTarget.getAttribute('onclick').match(/'([^']+)'/)[1];
      launchApp(appType);
    });
  });
});
