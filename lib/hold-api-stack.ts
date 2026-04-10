import * as cdk from 'aws-cdk-lib';
import {Construct} from 'constructs';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import {NodejsFunction} from "aws-cdk-lib/aws-lambda-nodejs";
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as apigatewayv2 from 'aws-cdk-lib/aws-apigatewayv2';
import * as apigatewayv2Integrations from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as iam from 'aws-cdk-lib/aws-iam';
import {StringParameter} from "aws-cdk-lib/aws-ssm";
import {Queue} from "aws-cdk-lib/aws-sqs";
import {SqsEventSource} from "aws-cdk-lib/aws-lambda-event-sources";

export class HoldApiStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const boardsDb = new dynamodb.Table(this, 'HoldsBoardTable', {
      tableName: 'holds-boards',
      partitionKey: {
        name: 'id',
        type: dynamodb.AttributeType.STRING
      }
    })

    const wsDb = new dynamodb.Table(this, 'HoldsWsTable', {
      tableName: 'holds-ws',
      partitionKey: {
        name: 'primary',
        type: dynamodb.AttributeType.STRING
      },
      sortKey: {
        name: 'secondary',
        type: dynamodb.AttributeType.STRING
      },
      timeToLiveAttribute: 'ttl',
    })

    const lambdaRole = new iam.Role(this, 'HoldsApiLambdaRole', {
      assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSLambdaBasicExecutionRole')
      ]
    })
    lambdaRole.addToPolicy(new iam.PolicyStatement({
      actions: ['ssm:GetParameter', 'execute-api:ManageConnections'],
      resources: ['*']
    }))

    const broadcastQueue = new Queue(this, 'BroadcastQueue', {
      queueName: 'holds-api-broadcast'
    })

    boardsDb.grantReadWriteData(lambdaRole)
    wsDb.grantReadWriteData(lambdaRole)

    const wsEndpointParamName = '/hold-api/ws-api-endpoint'
    const wsStageName = 'prod'

    const environment = {
      'WS_TABLE_NAME': wsDb.tableName,
      'WS_API_ENDPOINT_PARAM_NAME': wsEndpointParamName,
      'WS_STAGE': wsStageName,
      'BOARDS_TABLE_NAME': boardsDb.tableName,
      'BROADCAST_QUEUE_NAME': broadcastQueue.queueUrl
    }

    const wsConnectHandler = new NodejsFunction(this, 'WsConnectHandler', {
      entry: 'src/ws/connect-handler.ts',
      functionName: 'holds-api-ws-connect-handler',
      memorySize: 256,
      runtime: cdk.aws_lambda.Runtime.NODEJS_22_X,
      environment: environment,
      role: lambdaRole,
    })

    const wsDisconnectHandler = new NodejsFunction(this, 'WsDisconnectHandler', {
      entry: 'src/ws/disconnect-handler.ts',
      functionName: 'holds-api-ws-disconnect-handler',
      memorySize: 256,
      runtime: cdk.aws_lambda.Runtime.NODEJS_22_X,
      environment: environment,
      role: lambdaRole,
    })

    const wsApi = new apigatewayv2.WebSocketApi(this, 'HoldsWsApi', {
      apiName: 'Holds WebSocket API',
      description: 'WebSocket API for holds boards',
      connectRouteOptions: {
        integration: new apigatewayv2Integrations.WebSocketLambdaIntegration('ConnectIntegration', wsConnectHandler),
      },
      disconnectRouteOptions: {
        integration: new apigatewayv2Integrations.WebSocketLambdaIntegration('DisconnectIntegration', wsDisconnectHandler),
      },
    })

    const wsStage = new apigatewayv2.WebSocketStage(this, 'mystage', {
      webSocketApi: wsApi,
      stageName: wsStageName,
      autoDeploy: true,
    });

    const wsApiDomainNameParam = new StringParameter(this, 'WsApiDomainName', {
      parameterName: wsEndpointParamName,
      stringValue: wsApi.apiEndpoint
    })

    wsApiDomainNameParam.grantRead(lambdaRole)

    const resolveHandler = new NodejsFunction(this, 'ResolveHandler', {
      entry: 'src/resolve.ts',
      functionName: 'holds-api-resolve-handler',
      memorySize: 256,
      runtime: cdk.aws_lambda.Runtime.NODEJS_22_X,
      environment,
      role: lambdaRole,
    })

    const createBoardHandler = new NodejsFunction(this, 'CreateBoardHandler', {
      entry: 'src/create-board.ts',
      functionName: 'holds-api-create-board-handler',
      memorySize: 256,
      runtime: cdk.aws_lambda.Runtime.NODEJS_22_X,
      environment,
      role: lambdaRole,
    })

    const setRouteHandler = new NodejsFunction(this, 'SetRouteHandler', {
      entry: 'src/set-route.ts',
      functionName: 'holds-api-set-route-handler',
      memorySize: 256,
      runtime: cdk.aws_lambda.Runtime.NODEJS_22_X,
      environment,
      role: lambdaRole,
    })

    const broadcastHandler = new NodejsFunction(this, 'BroadcastHandler', {
      entry: 'src/broadcast.ts',
      functionName: 'holds-api-broadcast-handler',
      memorySize: 256,
      runtime: cdk.aws_lambda.Runtime.NODEJS_22_X,
      environment,
      role: lambdaRole,
    })
    broadcastQueue.grantConsumeMessages(lambdaRole)
    broadcastQueue.grantSendMessages(lambdaRole)
    broadcastHandler.addEventSource(new SqsEventSource(broadcastQueue))

    const api = new apigateway.RestApi(this, 'HoldsApi', {
      restApiName: 'Holds API',
      description: 'API for holds boards',
      defaultCorsPreflightOptions: {
        allowOrigins: apigateway.Cors.ALL_ORIGINS,
        allowMethods: apigateway.Cors.ALL_METHODS,
      },
    })
    
    

    const resolveResource = api.root.addResource('resolve')
    resolveResource.addMethod('GET', new apigateway.LambdaIntegration(resolveHandler))

    const boardResource = api.root.addResource('board')
    boardResource.addMethod('POST', new apigateway.LambdaIntegration(createBoardHandler))

    const boardDetailResource = boardResource.addResource('{boardId}')
    const boardDetailRouteResource = boardDetailResource.addResource('route')
    boardDetailRouteResource.addMethod('POST', new apigateway.LambdaIntegration(setRouteHandler))

  }
}
