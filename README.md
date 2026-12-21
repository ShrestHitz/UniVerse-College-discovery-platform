# UniVerse

UniVerse helps students compare Indian engineering colleges and see which programmes matched their JEE rank in previous admission rounds. The catalogue covers 22 institutes, 237 four-year B.Tech programmes and 3,370 historical cutoff records.

![UniVerse college search with filters and campus cards](universe-preview.jpg)

## Run locally

Use Node.js 22.13 or newer and npm. From the project root run

```sh
npm ci
npm run dev
```

Open [UniVerse](http://127.0.0.1:3000). One Express process serves the React client and the API. Local development applies the Prisma migrations to an embedded PostgreSQL database in `.data/universe` and loads the catalogue on first start. Run a single local instance per data directory. To preview the optimised client, stop the dev server, run `npm run build` and then `npm start`.

### Demo walkthrough

1. Search for a city, filter by programme or institute type, then open a college to explore its 2023–25 cutoffs.
2. In **Rank predictor**, select JEE Advanced, OPEN, rank 170 and Computer Science and Engineering. IIT Madras closed at 171 in 2025 and 159 in 2024. The result shows why a one-place margin puts it in the Target band.
3. Compare up to three colleges. Change the programme and monthly living costs. Copy the comparison link to reopen the same scenario.
4. Bookmark a college and write a note. Create an account to sync the shortlist, save comparisons and revisit recent predictions. An existing account note takes precedence when merging the same college.

## How it works

The React and TypeScript client uses React Router and Vite. Filters live in the URL, guest saves use browser storage and account records live in PostgreSQL. Express validates requests with Zod, uses parameterised queries and scopes private data to the session owner. Passwords use salted scrypt. Only a hash of the random session token is persisted. Sessions expire after 14 days.

The matching logic in [server/matches.js](server/matches.js) groups records by programme after selecting exam and seat type. A lower rank is better. **Consistent** requires at least two years of data, all observed cutoffs met and a margin of at least 15% in the latest year. **Target** covers other programmes that met the latest cutoff. **Reach** covers ranks up to 15% outside it. These bands describe historical fit. They carry no admission probability.

### Data coverage

- [JoSAA archive](https://github.com/JIGGLEO/JOSAA-CUTOFF_DATASET) and [official results](https://josaa.nic.in/or-cr/) cover rounds 6, 5 and 6 for 2023, 2024 and 2025 respectively. The snapshot includes selected programmes offered in 2025, gender-neutral non-PwD seats, All India for IITs and IIITs, and Other State for NITs. OPEN uses CRL. Reserved seats use category ranks.
- [NIRF Engineering 2025](https://www.nirfindia.org/Rankings/2025/EngineeringRanking.html) supplies the directory ranking. Annual tuition is an estimate before waivers, additional fees and housing. The comparison adds 48 months of user-selected living expenses to four years of tuition.
- [Catalogue snapshot](prisma/catalog.json) stores each observation as `[year, seat type, opening rank, closing rank]`. Seeding skips existing college names to protect edits. Updating an existing catalogue requires a data migration. The current snapshot is historical and has no automatic refresh.
- The [photo credits](src/credits.json) and in-app **Data & credits** page link to the Wikimedia Commons originals, authors and licences. The [cover](public/assets/campus-hero.jpg) illustrates a fictional campus.

## Production

Use a PostgreSQL database and a Node host behind HTTPS. Configure the host using [.env.example](.env.example). Set `DATABASE_URL`, `NODE_ENV=production` and `APP_ORIGIN` to the HTTPS origin without a trailing slash. Set `TRUST_PROXY_HOPS` to the number of trusted reverse proxies on the request path if applicable. The process listens on `PORT`, defaulting to 3000.

```sh
npm ci --include=dev
npm run build
npm run db:migrate
npm run db:seed
npm start
```

Deploy migrations and seed once per database. The Prisma commands and explicit seed use `DATABASE_URL`. To use that database during development, set `DB_MODE=postgres`. The API uses the same schema with the pg driver. The production server serves only the compiled `dist` folder and API. Use `GET /api/health` as the readiness probe. Request limits run per process.

### Vercel

Vercel builds the Vite client and serves the Express API as a Node.js function. The repository configuration sets the build command, output directory and client-side route fallback.

Set `DATABASE_URL` in the relevant Vercel environments to enable accounts, synced notes, saved comparisons and prediction history. Run `npm run db:migrate` and `npm run db:seed` against an initialized UniVerse database before deploying. Without a database URL, the deployment uses the bundled catalogue for browsing and prediction. Bookmarks and notes remain in browser storage in this mode.

## Verification

`npm test` runs the HTTP and recommendation tests on a fresh in-memory PostgreSQL instance. `npm run db:validate` checks the schema. `npm run build` type-checks and bundles the client. [CI](.github/workflows/check.yml) also deploys the migrations and seed against PostgreSQL.

<details>
<summary>Cover artwork prompt · built-in ImageGen</summary>

Create one wide 3:2 photorealistic editorial cover photograph for UniVerse, an Indian college discovery product. A fictional Indian university campus at golden hour. Seen over a sweeping garden path and lush dark green lawn, a warm ivory stone collegiate academic building with a strong central clock tower and arched windows rises on the RIGHT side. Mature spreading trees frame the shot, a few tiny distant student silhouettes give scale, no foreground people. Rich, natural emerald foliage and warm muted sand masonry, grounded documentary photography, slight grain, sophisticated print prospectus art direction. Main architecture framed on the right with darker evergreen foliage at the left for text overlay. No text, no type, no logos, no graphic overlay. This is illustrative, not an image of a real named institution.

</details>
