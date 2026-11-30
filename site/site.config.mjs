// The one file you edit per project. Everything else reads from here.
// Placeholders are filled by the skill's scripts/init.sh from `git remote`.
const owner = "moneytosms";
const repoName = "Sva";

export default {
  name: "Sva",
  tagline: "Turns what a doctor says into a care plan the patient checks and follows, in English, Malayalam and Hindi.",
  description: "Sva turns a doctor's spoken instructions into a care plan. Every value sits beside the words it came from, and nothing reaches Today until the patient ticks it. Demo prototype, fictional data only.",
  owner,
  repoName,
  branch: "main",
  repoUrl: `https://github.com/${owner}/${repoName}`,
  // Project Pages live at https://OWNER.github.io/REPO/. For a custom domain
  // set site to https://docs.example.com and base to "".
  site: `https://${owner}.github.io`,
  base: `/${repoName}`,
  // Shown in the footer. State real constraints (synthetic data, alpha, etc.).
  footnote: "Demo prototype with fictional data only. Sva is not a medical device and gives no medical advice.",
  // Markdown rendered in place under /guide (repo-relative globs, "!" excludes).
  // No copies: a doc fixed in the repo is fixed on the site at the next build.
  guide: ["README.md", "docs/*.md", "!docs/urgent-phrases-review.md", "!docs/submission-evidence.md"],
  guideRoot: "README.md", // becomes /guide/readme; docs/README.md becomes /guide/
};
