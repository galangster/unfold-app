/** @type {import('tailwindcss').Config} */

// NativeWind stays in the build because its JSX runtime is wired through Babel
// and Metro, but the app is styled with the tokens in src/constants. This file
// carries no theme on purpose: colors and fonts here would be a second source
// of truth. ESLint rejects className.
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
};
