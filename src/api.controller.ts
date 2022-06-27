import {success} from "./responses";
import {NextFunction, Request, Response} from "express";
import {MongoRequest} from "./middlewares/queryParams.middleware";
import {Types} from "mongoose";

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

export const ApiController = (model, messages: ApiMessages): ApiControllerReturn => {
    const create = async (req: Request, res: Response, next: NextFunction) => {
        let propertyCreated;
        try {
            propertyCreated = await new model(req.body).save();
        } catch (e) {
            return next(e);
        }
        propertyCreated.__v = undefined;
        res.json(success(messages.created, propertyCreated));
    };

    const all = async (req: MongoRequest, res: Response) => {
        const {query, projection, sort, skip, limit} = req.mongoParams;
        const statement = model.find(query, projection).sort(sort);
        if (skip !== null && limit !== null) {
            statement.limit(limit).skip(skip);
        }
        const documents = await statement.exec();
        res.setHeader('X-Total-Count', await model.countDocuments(query));
        res.json(documents);
    };

    const allOfUser = async (req: MongoRequest, res: Response) => {
        let {query, projection, sort, skip, limit} = req.mongoParams;

        const aggregations: any[] = [];
        aggregations.push(...filterDuplicatedBetweenSystemAndUserAggregation());
        if (sort) { aggregations.push({$sort: sort}) }
        if (query) { aggregations.push({$match: query}) }
        if (query) { aggregations.push({$match: query}) }

        skip = !isNaN(skip) ? skip : 0;
        aggregations.push({ $skip: skip })
        if (!isNaN(limit)) { aggregations.push({ $limit: limit }) }

        if (projection) { aggregations.push({$project: projection}) }

        const documents = await model.aggregate(aggregations).exec();
        res.setHeader('X-Total-Count', await model.countDocuments(query));
        res.json(documents);
    };

    const find = async (req: MongoRequest, res: Response) => {
        const {id} = req.params;
        const {projection} = req.mongoParams;
        const document = await model.findById(id, projection);
        res.json(document);
    };

    const update = async (req: Request, res: Response, next: NextFunction) => {
        const {id} = req.params;
        let updated;
        try {
            updated = await model.findOneAndUpdate(
                {
                    _id: Types.ObjectId(id),
                },
                {$set: {...req.body}},
                {new: true}
            );
        } catch (e) {
            return next(e);
        }
        updated.__v = undefined;
        res.json(success(messages.updated, updated));
    };

    const remove = async (req: Request, res: Response, next: NextFunction) => {
        const {id} = req.params;
        let removed;
        try {
            removed = await model.deleteOne(
                {
                    _id: id,
                },
            );
        } catch (e) {
            return next(e);
        }
        const message = removed.deletedCount > 0 ? messages.removed : messages.notFound;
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
