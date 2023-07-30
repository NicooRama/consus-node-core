export const addLookup = (lookup: {
    from?: string;
    let?: any;
    localField?: string;
    foreignField?: string;
    pipeline?: object[];
    as: string;
}, {singleElement} = {singleElement: true}) => {
    return (req, res, next) => {
        const field = lookup.as;
        const aggregation: any[] = [
            {
                $lookup: lookup
            }
        ]
        if (singleElement) {
            aggregation.push({
                $unwind: `$${field}`
            })
        }
        req.mongoParams.lookup = aggregation;
        next();
    };
};

export const addForeignLookupWithStringField = (from: string, field: string, finalFieldName?: string, foreignField = '_id') => {
    return addLookup({
        from: from,
        let: { [field]: { $toObjectId: `$${field}` } },
        pipeline: [
            {
                $match: {
                    $expr: {
                        $eq: [`$${foreignField}`, `$$${field}`]
                    }
                }
            },
        ],
        as: finalFieldName || field
    }, {singleElement: true})
}
