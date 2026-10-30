#!/bin/bash

# Setup script for testing the AutoLink Backlinks plugin
# This creates a test vault and installs the plugin for development

echo "🔧 Setting up test vault for AutoLink Backlinks plugin..."

# Create test vault directory
TEST_VAULT_DIR="$HOME/Obsidian-Test-Vault"
PLUGIN_DIR="$TEST_VAULT_DIR/.obsidian/plugins/autolink-backlinks"

echo "📁 Creating test vault at: $TEST_VAULT_DIR"

# Create the vault structure
mkdir -p "$PLUGIN_DIR"

# Copy plugin files to test vault
echo "📦 Installing plugin files..."
cp dist/main.js "$PLUGIN_DIR/"
cp manifest.json "$PLUGIN_DIR/"
cp styles.css "$PLUGIN_DIR/"

# Create some test notes
echo "📝 Creating test notes..."
mkdir -p "$TEST_VAULT_DIR"

# Create test notes with various scenarios
cat > "$TEST_VAULT_DIR/Test Note 1.md" << 'EOF'
# Test Note 1

This is a test note for the AutoLink plugin.

## Content

Here's some content that should trigger auto-linking when we type:
- Project Management
- Meeting Notes
- Daily Journal

EOF

cat > "$TEST_VAULT_DIR/Project Management.md" << 'EOF'
# Project Management

This note should be auto-linked when typing "Project Management".

## Tasks
- [ ] Review requirements
- [ ] Create timeline
- [ ] Assign resources

EOF

cat > "$TEST_VAULT_DIR/Meeting Notes.md" << 'EOF'
# Meeting Notes

This note should be auto-linked when typing "Meeting Notes".

## Agenda
1. Review progress
2. Discuss blockers
3. Plan next steps

EOF

cat > "$TEST_VAULT_DIR/Daily Journal.md" << 'EOF'
# Daily Journal

This note should be auto-linked when typing "Daily Journal".

## Today's Tasks
- Work on AutoLink plugin
- Test functionality
- Document findings

EOF

# Create a note with aliases for testing
cat > "$TEST_VAULT_DIR/PM.md" << 'EOF'
---
aliases: ["Project Management", "PM", "Project Manager"]
---

# PM

This note has aliases and should be linked when typing any of them.

## Content
This is the PM note with multiple aliases for testing.

EOF

echo "✅ Test vault setup complete!"
echo ""
echo "🚀 Next steps:"
echo "1. Open Obsidian and create/open vault at: $TEST_VAULT_DIR"
echo "2. Go to Settings > Community plugins"
echo "3. Turn off 'Safe mode' if it's on"
echo "4. Find 'AutoLink Backlinks' in the installed plugins list"
echo "5. Enable the plugin"
echo ""
echo "🧪 Test scenarios:"
echo "- Open 'Test Note 1.md' and try typing 'Project Management'"
echo "- Try typing 'PM' (should link to PM.md due to alias)"
echo "- Try typing 'Meeting Notes' and 'Daily Journal'"
echo "- Test with different trigger characters (space, comma, period, etc.)"
echo ""
echo "🔄 For development:"
echo "- Run 'npm run dev:obsidian' to rebuild and copy files"
echo "- Reload Obsidian (Ctrl/Cmd+R) to see changes"
