One folder per place in the app. A feature owns its `routes.ts` (paths and lazy pages), its pages,
its CSS modules, and pure logic with a test next to it. Features never import each other: they link
through `src/lib/paths`, share data through `src/api`, and share looks through `src/ui/kit` and
`src/ui/atlas`.
