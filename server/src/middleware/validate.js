const { ValidationError } = require('../utils/errors');

function formatZodIssues(issues) {
  return issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));
}

function validate(schemas = {}) {
  return (req, _res, next) => {
    try {
      if (schemas.params) {
        const result = schemas.params.safeParse(req.params);
        if (!result.success) {
          throw new ValidationError('Invalid route parameters', formatZodIssues(result.error.issues));
        }
        req.params = result.data;
      }

      if (schemas.query) {
        const result = schemas.query.safeParse(req.query);
        if (!result.success) {
          throw new ValidationError('Invalid query parameters', formatZodIssues(result.error.issues));
        }
        req.query = result.data;
      }

      if (schemas.body) {
        const result = schemas.body.safeParse(req.body);
        if (!result.success) {
          throw new ValidationError('Invalid request body', formatZodIssues(result.error.issues));
        }
        req.body = result.data;
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = validate;
