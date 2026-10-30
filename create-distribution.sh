#!/bin/bash

# Create distribution package for AutoLink Backlinks plugin
# This script creates a zip file with all necessary files for manual installation

echo "📦 Creating distribution package for AutoLink Backlinks..."

# Create dist directory
mkdir -p dist-package

# Build the plugin
echo "🔨 Building plugin..."
npm run build

# Copy necessary files
echo "📋 Copying files..."
cp dist/main.js dist-package/
cp manifest.json dist-package/
cp styles.css dist-package/
cp README.md dist-package/

# Create installation instructions
cat > dist-package/INSTALL.md << 'EOF'
# Installation Instructions

## Manual Installation

1. **Download the plugin files**:
   - `main.js` (compiled plugin)
   - `manifest.json` (plugin metadata)
   - `styles.css` (optional styling)

2. **Install in Obsidian**:
   - Open Obsidian
   - Go to Settings → Community plugins
   - Turn off "Safe mode" if enabled
   - Click the folder icon next to "Installed plugins"
   - Navigate to your vault's `.obsidian/plugins/` folder
   - Create a new folder called `autolink-backlinks`
   - Copy the plugin files into this folder
   - Restart Obsidian
   - Go to Settings → Community plugins
   - Find "AutoLink Backlinks" and enable it

## Alternative: Use BRAT (Beta Reviewers Auto-update Tool)

1. Install the BRAT plugin from Community plugins
2. Add this repository: `jspada200/autolink-backlinks`
3. Install and enable AutoLink Backlinks

## Troubleshooting

- Make sure all three files are in the plugin folder
- Check that the folder is named exactly `autolink-backlinks`
- Restart Obsidian after copying files
- Check the console for any error messages
EOF

# Create zip file
echo "🗜️ Creating zip package..."
cd dist-package
zip -r ../autolink-backlinks-plugin.zip .
cd ..

# Clean up
rm -rf dist-package

echo "✅ Distribution package created: autolink-backlinks-plugin.zip"
echo ""
echo "📋 Package contents:"
echo "  - main.js (compiled plugin)"
echo "  - manifest.json (plugin metadata)"
echo "  - styles.css (optional styling)"
echo "  - README.md (documentation)"
echo "  - INSTALL.md (installation instructions)"
echo ""
echo "🚀 Ready for distribution!"
