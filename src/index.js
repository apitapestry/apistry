import path from 'path';
import { fileURLToPath } from 'url';
import awsLambdaFastify from '@fastify/aws-lambda';

import { buildServer } from './commands/serverStart.js';
import { loadConfigFile, loadDefaultConfig, mergeConfigs } from './utils/configLoader.js';
import {
    getContractPath,
    getCorsConfig,
    getLocalSitePath,
    getSecurityConfig,
    resolveEnvVarOrValue,
    resolveServerConfig,
    validateConfig
} from './utils/configHelpers.js';
import { ConfigurationError } from './utils/errors.js';

let proxyPromise;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function handler(event, context) {
    const proxy = await getProxy();
    return proxy(event, context);
}

async function getProxy() {
    if (!proxyPromise) {
        proxyPromise = buildServer(getLambdaConfig(), { ready: false })
            .then(async (app) => {
                const proxy = awsLambdaFastify(app, {
                    binaryMimeTypes: ['image/jpeg', 'image/png']
                });
                await app.ready();
                return proxy;
            });
    }

    return proxyPromise;
}

function getLambdaConfig() {
    const defaultConfig = loadDefaultConfig();
    const configPath = process.env.CONFIG;
    const mergedConfig = configPath
        ? mergeConfigs(defaultConfig, loadConfigFile(configPath, true))
        : defaultConfig;

    validateConfig(mergedConfig);

    const { host, port } = resolveServerConfig(mergedConfig.server);
    const databaseConnection = getLambdaDatabaseConnection(mergedConfig.database.connection);
    const security = getLambdaSecurityConfig(mergedConfig.security);

    return {
        contractPath: process.env.CONTRACT
            ? path.resolve(process.cwd(), process.env.CONTRACT)
            : getContractPath(mergedConfig.contracts),
        dbConnection: databaseConnection,
        logLevel: getLogLevel(process.env.LOG_LEVEL ?? mergedConfig.logging?.level),
        port,
        host,
        swaggerEnabled: mergedConfig.server?.swaggerUiEnabled ?? true,
        serviceName: mergedConfig.server?.serviceName ?? 'APIstry',
        serviceDesc: mergedConfig.server?.serviceDescription ?? 'OpenAPI contracts -> running services without writing code!',
        webDir: getLocalSitePath(mergedConfig.localSite),
        defaultOrchestrationActionsPath: path.join(__dirname, 'orchestration/actions'),
        cors: getLambdaCorsConfig(mergedConfig.cors ?? mergedConfig.security?.cors),
        security,
        raw: {
            ...mergedConfig,
            database: {
                ...mergedConfig.database,
                connection: databaseConnection
            },
            server: {
                ...mergedConfig.server,
                host,
                port
            }
        }
    };
}

function getLambdaCorsConfig(configCors) {
    const cors = getCorsConfig(configCors) ?? {};
    if (cors.enabled === false) return cors;

    for (const [key, name] of Object.entries({
        origins: 'CORS_ORIGINS',
        methods: 'CORS_METHODS',
        allowedHeaders: 'CORS_ALLOWED_HEADERS'
    })) {
        const value = process.env[name];
        if (value === undefined) continue;

        const entries = value.split(',').map(entry => entry.trim());
        if (entries.includes('')) {
            throw new ConfigurationError(
                { envVar: name },
                { message: `${name} must be a comma-separated list without empty entries.` }
            );
        }
        cors[key] = entries;
    }
    return cors;
}

function getLambdaDatabaseConnection(configConnection) {
    const connection = process.env.DB_CONN
        ?? resolveEnvVarOrValue(configConnection);

    if (!/^(?:postgres(?:ql)?|mongodb(?:\+srv)?):\/\//.test(connection)) {
        throw new ConfigurationError(
            {},
            { message: 'Lambda requires a PostgreSQL or MongoDB connection. Set DB_CONN or database.connection in the CONFIG file.' }
        );
    }

    return connection;
}

function getLambdaSecurityConfig(configSecurity) {
    const security = getSecurityConfig(configSecurity);
    if (security) {
        return security;
    }

    const apiKey = process.env.API_KEY?.trim();
    if (!apiKey) {
        return undefined;
    }

    return {
        bearerToken: apiKey,
        apiKey: {
            key: 'apiKey',
            value: apiKey
        }
    };
}

function getLogLevel(configLogLevel) {
    const level = (configLogLevel || 'info').toLowerCase();
    const validLevels = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'];

    if (!validLevels.includes(level)) {
        throw new ConfigurationError(
            { level, validLevels },
            { message: `Invalid log level '${level}'. Valid levels: ${validLevels.join(', ')}` }
        );
    }

    return level;
}
