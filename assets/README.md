# Application Assets

This directory contains application icons and images used by Electron Forge to create installers.

## Required Files

### Icons
- `icon.png` - 512x512 PNG icon (used for Linux, general fallback)
- `icon.ico` - ICO file for Windows installer
- `icon.icns` - ICNS file for macOS installer and DMG

### Mac DMG Background
- `dmg-background.png` - Background image for macOS DMG installer (optional)

## Icon Generation

If you don't have these files, you can:

1. **Use an online tool**: 
   - [Icon converter](https://icoconvert.com/)
   - Upload your 512x512 PNG and download the converted formats

2. **Use ImageMagick** (if installed):
   ```bash
   # PNG to ICO
   convert icon.png -define icon:auto-resize=256,128,96,64,48,32,16 icon.ico
   
   # PNG to ICNS (macOS)
   sips -s format icns icon.png -o icon.icns
   ```

3. **Use Electron Forge defaults**:
   If not provided, Electron will create a default placeholder icon

## References

- [Electron Forge Maker DMG](https://www.electronforge.io/config/makers/dmg)
- [Electron Forge Maker Squirrel](https://www.electronforge.io/config/makers/squirrel)
