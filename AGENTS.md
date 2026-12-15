# Application conventions

Use the duck-mvc and itch-html-game skills. Preserve the JSON model contract in src/core/BaseModel.js. StudioInterface registers domain constructors through ModelFactory and composes ScoreWarehouse, Observer and the injected player and export services. Views consume snapshots and issue commands. Keep music definitions shared. Validate imports before replacing a project.

Run npm test and npm run itch:zip. Test the extracted ZIP over HTTP under a nested URL. The runtime allowlist in tools/build.mjs excludes output, including downloaded reference recordings. Read the calibration section of README.md before rebuilding the instrument profiles.
