# Security

## API key

Do not hardcode your OpenAI API key into `app.js`, `index.html`, GitHub Actions secrets for frontend builds, or any public file.

This GitHub Pages version stores the key in the user's browser `localStorage`. This is only acceptable for personal usage or BYOK apps where users provide their own keys.

For a public product, use a backend proxy and store the OpenAI API key on the server.
