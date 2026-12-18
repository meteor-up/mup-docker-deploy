const joi = require('joi');

const schema = joi.object().keys({
  name: joi.string().min(1).required(),
  path: joi.string().min(1),
  image: joi.string(),
  type: joi.string().required(),
  servers: joi.object().required().pattern(
    /[\s\S]*/,
    joi.object().keys({
      env: joi.object().pattern(/[\s\S]*/, [joi.string(), joi.number(), joi.bool()]),
      volumes: joi.object().pattern(/[\s\S]*/, joi.string()),
      bind: joi.string().trim().ip({ cidr: 'forbidden' }),
    }).unknown(),
  ),
  env: joi.object().pattern(/[\s\S]*/, [joi.string(), joi.number(), joi.bool()]),
  docker: joi.object().keys({
    args: joi.array().items(joi.string()),
    networks: joi.array().items(joi.string()),
    imagePort: joi.number(),
    bind: joi.string().trim().ip({ cidr: 'forbidden' }),
  }),
  volumes: joi.object(),
  noPort: joi.bool(),
});

function validate(config, utils) {
  let details = [];

  details = utils.combineErrorDetails(
    details,
    schema.validate(config.app, utils.VALIDATE_OPTIONS),
  );

  details = utils.combineErrorDetails(
    details,
    utils.serversExist(config.servers, config.app.servers),
  );

  // Other servers' nginx instances need to reach the published port
  if (config.app.noPort && config.proxy && config.proxy.loadBalancing) {
    details.push({
      message: 'cannot be used when proxy.loadBalancing is enabled',
      path: 'noPort',
    });
  }

  return utils.addLocation(details, 'app');
}

module.exports = validate;
module.exports.schema = schema;
