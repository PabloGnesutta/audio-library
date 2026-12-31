const BusinessError = require('../exception/BusinessError');

exports.get404 = (req, res, next) => {
    res.status(404).json({ message: 'Page not found' });
};

exports.erorHandler = (error, req, res, next) => {
    // express.json()'s parse error carries the raw body, and quotes part of it
    // in its message: neither may be logged or sent back (could be a password).
    if (error.type === 'entity.parse.failed') error = new BusinessError('Invalid JSON in request body');

    console.log(error);
    res.status(error.status).json(error.message);
};
