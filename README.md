# apistry

APIstry - build and start APIs directly from an OpenAPI specification.

## Quick start

APIstry requires Node.js 26 or later. Local development and CI use the version pinned in `.nvmrc`.

Install globally:

```sh
npm install -g apistry
```

Or run locally from the project:

```sh
cd apistry
npm install
npm run build
node dist/apistry.js start --config ./config.yml
```

See `src/apistry.js` for available CLI options.

## Lambda release ZIP

Pushing a tag such as `release-1.6.0` runs the GitHub Actions release workflow. The tag sets the npm package version and the GitHub Release asset names. CI builds and tests the npm package, then uses `scripts/package-lambda.mjs` to package the same build output in the AWS Node.js 26 build environment on Linux x86_64. CI verifies that `index.handler` loads from the extracted ZIP and serves a health request before publishing.

Download `apistry-<version>.zip` and `apistry-<version>.zip.sha256` from the corresponding GitHub Release. For example, on Linux:

```sh
version=1.6.0
gh release download "release-$version" --repo apitapestry/apistry \
  --pattern "apistry-$version.zip" --pattern "apistry-$version.zip.sha256"
sha256sum --check "apistry-$version.zip.sha256"
```

The ZIP includes the built application, default configuration, demo API contracts, and locked production dependencies. The separate `apistry-infra` repository retrieves the verified ZIP, uploads it to S3, and deploys it through CloudFormation. Supply environment-specific configuration and credentials at deployment time.

Lambda requires a PostgreSQL or MongoDB connection. Set `DB_CONN` to the connection URI, or set `database.connection` in the file specified by `CONFIG`. SQLite is available in the standard npm package.

For the hosted recipe UI, set these optional Lambda environment variables to allow browser requests from the site.

```dotenv
CORS_ORIGINS=https://www.apistry.net
CORS_METHODS=GET,HEAD,POST,PATCH,DELETE
CORS_ALLOWED_HEADERS=Content-Type,Authorization,apiKey
```

Each variable replaces only its corresponding CORS list at Lambda startup. Unset variables keep the file settings or built-in defaults. Use exact origins without trailing slashes and uppercase HTTP methods. Separate entries with commas. Surrounding whitespace is trimmed and empty entries cause startup to fail. If the configuration file disables CORS, these variables leave it disabled.

## Docker Desktop

Build the local Docker image:

```sh
docker build -f image/Dockerfile -t apistry:local .
```

Run it on `127.0.0.1:3000`:

```sh
docker run --name apistry --rm -p 127.0.0.1:3000:3000 apistry:local
```

The image includes the default runtime site under `/home/node/site`:

```sh
/home/node/site/config.yml
/home/node/site/contracts
/home/node/site/sqlite.db
```

The container starts with:

```sh
node dist/apistry.js start --config "$APISTRY_CONFIG_PATH"
```

`APISTRY_CONFIG_PATH` defaults to:

```sh
/home/node/site/config.yml
```

To override the default site filesystem, mount a host directory with the same layout:

```sh
docker run --name apistry --rm \
  -p 127.0.0.1:3000:3000 \
  -v /absolute/path/to/site:/home/node/site:ro \
  apistry:local
```

## Notes

Apistry accepts `.yml`, `.yaml`, and `.json` config files. The Docker image defaults to `/home/node/site/config.yml`.

## License

MIT © Apistry contributors
