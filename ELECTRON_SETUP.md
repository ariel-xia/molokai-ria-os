# Electron Integration Guide

This project has been integrated with Electron to create a desktop application that non-technical users can install locally. The app includes automatic updates via GitHub releases.

## Development Setup

### Prerequisites
- Node.js >= 20.0.0
- npm >= 10.0.0
- Git

### Running the App in Development

To run the Electron app with the full monorepo in development mode:

```bash
npm run electron:dev
```

This will start:
1. All development servers (advisor-hub on port 3000, client-portal on port 3001, and API)
2. Electron window with the launcher

Alternatively, you can run them separately:

```bash
# Terminal 1: Start the web apps and API
npm run dev

# Terminal 2: Start Electron
npm run electron
```

### Building the App

To package the application for your current platform:

```bash
npm run electron:make
```

This will create distributables in the `out/` directory.

## Publishing and Auto-Updates

### Setting Up GitHub Releases

1. **Create a Personal Access Token (PAT)**
   - Go to GitHub Settings > Developer settings > Personal access tokens
   - Create a new token with `public_repo` scope
   - Copy the token

2. **Set the GITHUB_TOKEN environment variable**
   
   On macOS/Linux:
   ```bash
   export GITHUB_TOKEN=your_token_here
   ```
   
   On Windows PowerShell:
   ```powershell
   $env:GITHUB_TOKEN="your_token_here"
   ```

3. **Publish a Release**
   ```bash
   npm run electron:publish
   ```
   
   This command will:
   - Build the app for your platform
   - Create a draft release on GitHub
   - Upload the distributables

4. **Finalize the Release**
   - Go to your GitHub repository's Releases page
   - Find the draft release
   - Add release notes
   - Click "Publish release"

### Auto-Update Configuration

The app is configured to:
- Check for updates every hour
- Use the free `update.electronjs.org` service (for open-source apps)
- Automatically download and install updates when the app is closed
- Notify users about available updates

The configuration is in `forge.config.js` and `main.js`.

## Architecture

### Main Files
- `main.js` - Electron main process
- `preload.js` - Preload script for secure IPC communication
- `forge.config.js` - Electron Forge configuration
- `launcher/` - Launcher UI (app selector)

### How It Works

1. **On Startup**: The launcher window opens, allowing users to choose which app to run
2. **App Selection**: Users click "Launch" to open either Advisor Hub or Client Portal
3. **App Window**: The selected app runs in a new window
4. **Return to Launcher**: Users can close the app window to return to the launcher
5. **Auto-Updates**: Running the app will check for updates and automatically install them

### Port Configuration

Development mode uses:
- Advisor Hub: http://localhost:3000
- Client Portal: http://localhost:3001
- API: http://localhost:3002 (or as configured in src/)

## Platform-Specific Notes

### macOS
- Requires code signing for App Store distribution (optional for direct distribution)
- Creates `.dmg` installer
- Auto-updates work with signed apps

### Windows
- Creates `.exe` installer with auto-updater
- Requires `WINDOWS_CERTIFICATE_FILE` and `WINDOWS_CERTIFICATE_PASSWORD` for signing

### Linux
- Creates `.deb` package
- Also created on macOS/Windows via cross-compilation

## Available Commands

```bash
# Development
npm run electron              # Start Electron in dev mode
npm run electron:dev         # Start all services + Electron
npm run dev                  # Start just the web apps

# Building
npm run electron:package    # Package the app
npm run electron:make       # Create installers for current platform
npm run build              # Build all workspaces

# Publishing
npm run electron:publish    # Publish to GitHub releases (requires GITHUB_TOKEN)

# Testing
npm run test               # Run all tests
npm run test:e2e          # Run end-to-end tests
```

## Troubleshooting

### App won't start
- Make sure Node.js >= 20.0.0 is installed: `node --version`
- Clear node_modules and reinstall: `npm run clean && npm install`

### Updates not working
- Verify `GITHUB_TOKEN` is set correctly
- Check that releases are published (not still drafts)
- On Windows, ensure builds are signed

### Dev tools not opening
- Comment out the conditional in `main.js` to force DevTools open

## Next Steps

1. Build your first release: `npm run build`
2. Publish it: `npm run electron:publish` (with GITHUB_TOKEN set)
3. Test auto-updates by waiting for the next version
4. Configure code signing for production (optional)

## Additional Resources

- [Electron Documentation](https://www.electronjs.org/docs)
- [Electron Forge Documentation](https://www.electronforge.io/docs)
- [update.electronjs.org](https://update.electronjs.org)
