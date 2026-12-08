const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  UpdateCommand,
  ScanCommand,
  QueryCommand,
  ExecuteStatementCommand,
} = require('@aws-sdk/lib-dynamodb');
const cfg = require('./config');

const clientOpts = { region: cfg.AWS_REGION };
if (cfg.DYNAMODB_ENDPOINT) {
  clientOpts.endpoint = cfg.DYNAMODB_ENDPOINT;
  clientOpts.credentials = {
    accessKeyId: cfg.AWS_ACCESS_KEY_ID,
    secretAccessKey: cfg.AWS_SECRET_ACCESS_KEY,
  };
}

const doc = DynamoDBDocumentClient.from(new DynamoDBClient(clientOpts), {
  marshallOptions: { removeUndefinedValues: true },
});

module.exports = {
  T: cfg.TABLES,
  get: (TableName, Key) => doc.send(new GetCommand({ TableName, Key })).then((r) => r.Item),
  put: (TableName, Item) => doc.send(new PutCommand({ TableName, Item })),
  update: (params) => doc.send(new UpdateCommand(params)),
  scan: (params) => doc.send(new ScanCommand(params)).then((r) => r.Items || []),
  query: (params) => doc.send(new QueryCommand(params)).then((r) => r.Items || []),
  partiql: (Statement, Parameters) =>
    doc.send(new ExecuteStatementCommand({ Statement, Parameters })).then((r) => r.Items || []),
};
