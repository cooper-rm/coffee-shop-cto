#!/usr/bin/env node
// Injects the core rules (skills/coffee-shop-cto/SKILL.md, frontmatter stripped)
// into every session and every sub-agent, so nobody has to ask for them.
// SessionStart context never reaches sub-agents, hence the second hook.
const fs = require('fs');
const path = require('path');

const event = process.argv[2] || 'SessionStart';
try {
  const body = fs
    .readFileSync(path.join(__dirname, '..', 'skills', 'coffee-shop-cto', 'SKILL.md'), 'utf8')
    .replace(/^---[\s\S]*?---\s*/, '');
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: { hookEventName: event, additionalContext: 'COFFEE SHOP CTO ACTIVE\n\n' + body },
  }));
} catch (e) {
  // Never block a session over the rules file.
}
