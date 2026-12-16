// Extends Vitest's `expect` with jest-dom matchers (e.g. `toBeInTheDocument`)
// for component tests. Safe to load for every test file: it only adds
// matchers and does nothing in a "node" environment where no DOM exists.
import "@testing-library/jest-dom/vitest";
