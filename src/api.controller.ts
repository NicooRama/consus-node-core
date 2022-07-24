import {success} from "./responses";
import {NextFunction, Request, Response} from "express";
import {MongoRequest} from "./middlewares/queryParams.middleware";
import {Types} from "mongoose";
import {ApiLogger, LoggedRequest, Result} from "./logger";
import pluralize from 'pluralize';

export interface ApiMessages {
    created?: string,
    updated?: string,
    removed?: string,
    notFound?: string,
}

export interface ApiControllerReturn {
    create: (Request, Response, NextFunction) => Promise<void>,
    update: (Request, Response, NextFunction) => Promise<void>,
    find: (Request, Response, NextFunction) => Promise<void>,
    all: (Request, Response, NextFunction) => Promise<void>,
    allOfUser: (Request, Response, NextFunction) => Promise<void>,
    remove: (Request, Response, NextFunction) => Promise<void>
}

//TODO: deshardcodear userId key y name key
const filterDuplicatedBetweenSystemAndUserAggregation = () => {
    const aggregations = [];
    aggregations.push({
        $sort: {
            name: 1,
            userId: 1,
        }
    })

    /** Agrupo los que tiene el mismo nombre y obtengo el ultimo que, por el ordenamiento anterior, se que es el del usuario.
     * (el del usuario tiene mas prioridad que el del sistema)
     */
    aggregations.push({ $group: {
            _id: {name: "$name"},
            entity: { $last: "$$ROOT" }
        }}
    )

    /**
     * Reemplazo el root con la estructura inicial, para no afectar las otras agregaciones.
     */
    aggregations.push(
        { $replaceRoot: { newRoot: "$entity" } }
    )
    return aggregations;
}

export const ApiController = (
    model,
    messages: ApiMessages,
    logging?: {
        logger: ApiLogger,
        entityName: string,
    }
): ApiControllerReturn => {
    if(!logging) {
        logging = {
            logger: {
                info: () => {},
                error: () => {},
            },
            entityName: ''
        } as any;
    }

    const {logger, entityName} = logging;
    const entityNames = pluralize(entityName);

    const create = async (req: LoggedRequest, res: Response, next: NextFunction) => {
        logger.info(`Creating ${entityName}`, {
            req,
            result: Result.IN_PROGRESS,
        });
        let propertyCreated;
        try {
            propertyCreated = await new model(req.body).save();
        } catch (error) {
            logger.error(`Error found on creating ${entityName}`, {
                req,
                error,
            });
            return next(error);
        }
        propertyCreated.__v = undefined;
        logger.info(`${entityName} created successfully`, {
            req,
            result: Result.SUCCESS,
        });
        res.json(success(messages.created, propertyCreated));
    };

    const all = async (req: MongoRequest & LoggedRequest, res: Response, next: NextFunction) => {
        logger.info(`Looking for ${entityNames}`, {
            req,
            result: Result.IN_PROGRESS,
            params: {
                mongoParams: req.mongoParams
            }
        });
        const {query, projection, sort, skip, limit} = req.mongoParams;
        const statement = model.find(query, projection).sort(sort);
        if (skip !== null && limit !== null) {
            statement.limit(limit).skip(skip);
        }
        let documents;
        try {
            documents = await statement.exec();
        } catch (error) {
            logger.error(`Error found on looking for ${entityNames}`, {
                req,
                error,
            });
            return next(error);
        }
        let count;
        try {
            count = await model.countDocuments(query);
        } catch (error) {
            logger.error(`Error found on counting ${entityNames}`, {
                req,
                error,
            });
            return next(error);
        }
        logger.info(`${entityNames} found successfully`, {
            req,
            result: Result.SUCCESS,
            params: {
                mongoParams: req.mongoParams
            }
        });
        res.setHeader('X-Total-Count', count);
        res.json(documents);
    };

    const allOfUser = async (req: MongoRequest & LoggedRequest, res: Response, next: NextFunction) => {
        logger.info(`Looking for user ${entityNames}`, {
            req,
            result: Result.IN_PROGRESS,
            params: {
                mongoParams: req.mongoParams
            }
        });
        let {query, projection, sort, skip, limit} = req.mongoParams;

        const aggregations: any[] = [];
        aggregations.push(...filterDuplicatedBetweenSystemAndUserAggregation());
        if (sort) { aggregations.push({$sort: sort}) }
        if (query) { aggregations.push({$match: query}) }
        if (query) { aggregations.push({$match: query}) } //TODO: por que esta doble?

        skip = !isNaN(skip) ? skip : 0;
        aggregations.push({ $skip: skip })
        if (!isNaN(limit)) { aggregations.push({ $limit: limit }) }

        if (projection) { aggregations.push({$project: projection}) }

        let documents;
        try {
            documents = await model.aggregate(aggregations).exec();
        } catch (error) {
            logger.error(`Error found on looking for user ${entityNames}`, {
                req,
                error,
            });
            return next(error);
        }
        //fixme: el count deberia ser otro aggregation
        let count
        try {
            count = await model.countDocuments(query);
        } catch (error) {
            logger.error(`Error found on counting user ${entityNames}`, {
                req,
                error,
            });
            return next(error);
        }
        logger.info(`User ${entityNames} found successfully`, {
            req,
            result: Result.SUCCESS,
            params: {
                mongoParams: req.mongoParams
            }
        });
        res.setHeader('X-Total-Count', count);
        res.json(documents);
    };

    const find = async (req: MongoRequest & LoggedRequest, res: Response, next: NextFunction) => {
        logger.info(`Looking for ${entityName}`, {
            req,
            result: Result.IN_PROGRESS,
            params: {
                id: req.params.id,
                mongoParams: req.mongoParams
            }
        });
        const {id} = req.params;
        const {projection} = req.mongoParams;
        let document
        try {
            document = await model.findById(id, projection);
        } catch (error) {
            logger.error(`Error found on looking for ${entityName}`, {
                req,
                error,
                params: {
                    id: req.params.id,
                    mongoParams: req.mongoParams
                }
            });
            return next(error);
        }
        logger.info(`${entityName} found`, {
            req,
            result: Result.SUCCESS,
            params: {
                id: req.params.id,
                mongoParams: req.mongoParams
            }
        });
        res.json(document);
    };

    const update = async (req: LoggedRequest, res: Response, next: NextFunction) => {
        logger.info(`Updating ${entityName}`, {
            req,
            result: Result.IN_PROGRESS,
            params: {
                id: req.params.id,
            }
        });
        const {id} = req.params;
        let updated;
        try {
            updated = await model.findOneAndUpdate(
                {
                    //@ts-ignore
                    _id: Types.ObjectId(id),
                },
                {$set: {...req.body}},
                {new: true}
            );
        } catch (error) {
            logger.error(`Error found on updating for ${entityName}`, {
                req,
                error,
                params: {
                    id: req.params.id,
                }
            });
            return next(error);
        }
        updated.__v = undefined;
        logger.info(`${entityName} updated`, {
            req,
            result: Result.SUCCESS,
            params: {
                id: req.params.id,
            }
        });
        res.json(success(messages.updated, updated));
    };

    const remove = async (req: LoggedRequest, res: Response, next: NextFunction) => {
        logger.info(`Removing ${entityName}`, {
            req,
            result: Result.IN_PROGRESS,
            params: {
                id: req.params.id,
            }
        });
        const {id} = req.params;
        let removed;
        try {
            removed = await model.deleteOne(
                {
                    //@ts-ignore
                    _id: Types.ObjectId(id),
                },
            );
        } catch (error) {
            logger.error(`Error found on removing for ${entityName}`, {
                req,
                error,
                params: {
                    id: req.params.id,
                }
            });
            return next(error);
        }
        const wasRemoved = removed.deletedCount > 0;
        const message = wasRemoved ? messages.removed : messages.notFound;
        if(wasRemoved) {
            logger.info(`${entityName} removed`, {
                req,
                result: Result.SUCCESS,
                params: {
                    id: req.params.id,
                }
            });
        } else {
            logger.info(`${entityName} not found`, {
                req,
                result: Result.FAIL,
                params: {
                    id: req.params.id,
                }
            });
        }
        res.json(success(message, removed));
    };

    return {
        create,
        all,
        allOfUser,
        find,
        update,
        remove,
    }
};
