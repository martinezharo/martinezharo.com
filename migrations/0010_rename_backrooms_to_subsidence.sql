-- The Backrooms game was renamed Subsidence, and its repositories with it.
-- The slug follows the name; src/middleware.ts moves /projects/backrooms to
-- the new address. The game's URL changes with its domain move, separately.
UPDATE projects SET
  slug = 'subsidence',
  name = 'Subsidence',
  github_url = 'https://github.com/martinezharo/subsidence'
WHERE slug = 'backrooms';
