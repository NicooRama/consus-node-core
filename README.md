# @consus/node-core

Shared building blocks for Consus Express + Mongoose APIs: generic CRUD controllers, query-string → Mongo query parsing, Joi validation middlewares, a consistent error format, structured Winston logging, and JWT / Auth0 user middlewares.

## Installation

```bash
npm install @consus/node-core
```

`mongoose` is a peer dependency (`>=6.11.3 <9`), so the app installs its own copy:

```bash
npm install mongoose
```

## Quick start

```ts
import express from 'express';
import Joi from 'joi';
import {
    ApiController,
    ApiLogger,
    apiLogging,
    createErrorHandlerMiddleware,
    logId,
    parseQueryParams,
    validateBody,
    metadataSchema,
    timemstampSchema,
    addUpdatedAt,
} from '@consus/node-core';
import {Category} from './category.model';

const logger = new ApiLogger('logs/api-%DATE%.log');

const controller = ApiController(
    Category,
    {
        created: 'Category created',
        manyCreated: 'Categories created',
        updated: 'Category updated',
        removed: 'Category removed',
        notFound: 'Category not found',
    },
    apiLogging(logger, 'category'),
);

const schema = Joi.object({
    ...metadataSchema,
    ...timemstampSchema,
    name: Joi.string(),
});

const router = express.Router();
router.get('/', parseQueryParams, controller.all);
router.get('/:id', parseQueryParams, controller.find);
router.post('/', validateBody(schema, 'required'), controller.create);
router.put('/:id', validateBody(schema), addUpdatedAt, controller.update);
router.delete('/:id', controller.remove);

const app = express();
app.use(express.json());
app.use(logId);
app.use('/categories', router);
app.use(createErrorHandlerMiddleware(logger));
```

## Features

### CRUD controller — `ApiController(model, messages, logging?)`

Returns Express handlers for a Mongoose model:

| Handler      | Behavior                                                                                   |
|--------------|--------------------------------------------------------------------------------------------|
| `create`     | Saves `req.body` and responds `{message, data}`.                                           |
| `createMany` | `insertMany(req.body)`.                                                                    |
| `all`        | `find` using `req.mongoParams`; sets the `X-Total-Count` header.                           |
| `allOfUser`  | Aggregation returning system + user elements, the user's version winning on duplicate `name`. |
| `find`       | `findById(req.params.id)`.                                                                 |
| `update`     | `$set` of `req.body` on `req.params.id`, returns the updated document.                     |
| `remove`     | Deletes by `req.params.id`; uses `messages.notFound` when nothing was deleted.             |

`all`, `allOfUser` and `find` require `parseQueryParams` to run first. Pass `apiLogging(logger, 'entityName')` to log the start, end and errors of each operation.

`ApiService(model, mainProperty, joiSchema).saveManyOfUser(entities, userId)` inserts the entities that are valid and don't already exist for the user or the system.

### Query params — `parseQueryParams` / `createParseQueryParams({maxLimit})`

Turns the query string into `req.mongoParams` (`query`, `projection`, `sort`, `skip`, `limit`):

| Param     | Example                                  | Result                                   |
|-----------|------------------------------------------|------------------------------------------|
| `filters` | `filters=name=Juan,age=30`               | `{name: 'Juan', age: '30'}`              |
| `fields`  | `fields=name,-password`                  | projection `{name: 1, password: 0}`      |
| `sort`    | `sort=name,-age`                         | `{name: 1, age: -1}`                     |
| `offset`  | `offset=20`                              | `skip: 20`                               |
| `limit`   | `limit=10`                               | `limit: 10` (capped at `maxLimit`, default `DEFAULT_MAX_LIMIT` = 1000) |

Filter value modifiers:

| Value                  | Mongo query                                  |
|------------------------|----------------------------------------------|
| `null` / `!null`       | `null` / `{$ne: null}`                       |
| `contains:text`        | case-insensitive regex (input is escaped)    |
| `a\|b\|c`              | `{$in: ['a', 'b', 'c']}`                     |
| `withId:id1\|id2`      | `{$in: [ObjectId(id1), ObjectId(id2)]}`      |
| `some:a\|b` on `items.tag` | `{items: {$elemMatch: {tag: {$in: ['a', 'b']}}}}` |

Fields starting with `$`, non-string filter values, and invalid `limit`/`offset` are rejected with a `400`.

Extra middlewares that adjust `req.mongoParams`: `addPopulate(...)`, `addProjection({...})`, `addLookup({...})`, `addForeignLookupWithStringField(from, field)`.

### Validation

- `validateBody(joiSchema, presence?, config?)` / `validateParams(joiSchema, config?)` — respond `400` with every invalid field.
- `metadataSchema` (`_id`, `__v`) and `timemstampSchema` (`createdAt`, `updatedAt`) to spread into Joi schemas.
- `checkExistsInSystem(model, property)` / `checkExists(model, property, userIdKey?)` — reject a body whose `property` is already in use (case-insensitive).
- `validateExists` / `validateManyExists` — require that referenced entities exist.

### Errors

- `ApiError(status, title, detail, invalids?)` — errors serialized as JSON by the error middleware.
- `bodyError(...)`, `paramsError(...)`, `joiBodyError(...)`, `joiParamsError(...)` — `400` factories.
- `ProviderError(axiosError, providerName)` — wraps failures from external services.
- `createErrorHandlerMiddleware(logger)` — logs and responds to `ApiError`s; passes everything else on.
- `uncaughtExceptionHandler(logger)` — logs uncaught exceptions.

### Logging

- `ApiLogger(filename?)` — Winston logger to the console and, if `filename` is given, to a daily rotating file. Each line includes the request id, user, IP, action, result and params.
- `logId` — middleware that assigns a UUID to each request (`req.logId`).
- `apiLogging(logger, entityName)` — ready-made logging for `ApiController`.

### Users and authentication

- `checkAuth0Jwt({domain, audience})` + `auth0ToUserRequest(customClaimKey)` + `auth0ErrorMiddleware` — validate Auth0 tokens (RS256 / JWKS) and populate `req.user`.
- `validateToken(jwtSecret)` — validate a JWT signed with a shared secret.
- `apiKeyValidator(apiKey)` — require the `x-api-key` header.
- `addUserIdToQuery`, `addIsSystemElementToQuery`, `addUserToBody` — scope queries and bodies to the current user.
- `validateOwnership(model)` / `validateOwnershipOrSystem(model)` — `401` if the element doesn't belong to the user (or to the system).

## Development

```bash
npm install
npm run build          # compile to dist/
npm run test:coverage  # jest tests (uses mongodb-memory-server)
```

A Husky `pre-push` hook runs the test suite before every push.
