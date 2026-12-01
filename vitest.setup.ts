import "@testing-library/jest-dom/vitest";
import { configure } from "@testing-library/react";

// Under the full suite, jsdom renders run in parallel and a component can take more than the
// default 1 s to appear; findBy and waitFor then failed while the same test passed alone
// (account-checklist, media-route-panel, boost-dialog, 2026-12-01). A longer wait changes nothing
// for a passing test, which returns as soon as the element shows.
configure({ asyncUtilTimeout: 5000 });
