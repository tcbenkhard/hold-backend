# Welcome to your CDK TypeScript project

This is a blank project for CDK development with TypeScript.

The `cdk.json` file tells the CDK Toolkit how to execute your app.

## Useful commands

* `npm run build`   compile typescript to js
* `npm run watch`   watch for changes and compile
* `npm run test`    perform the jest unit tests
* `npx cdk deploy`  deploy this stack to your default AWS account/region
* `npx cdk diff`    compare deployed stack with current state
* `npx cdk synth`   emits the synthesized CloudFormation template

To connect using websocket:
```
wscat -c wss://d6gy93ut6i.execute-api.eu-central-1.amazonaws.com/prod?boardId=5eacbc00-784d-42df-b5c4-d5dad8234315&name=Timo
```