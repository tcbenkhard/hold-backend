import {WsClient} from "../client/ws-client";
import {Logger} from "@aws-lambda-powertools/logger";
import {
    ApiGatewayManagementApiClient,
    ApiGatewayManagementApiServiceException,
    GoneException,
    PostToConnectionCommand
} from "@aws-sdk/client-apigatewaymanagementapi";
import {GetParameterCommand, SSMClient} from "@aws-sdk/client-ssm";
import {SQSClient, SendMessageCommand} from "@aws-sdk/client-sqs";
import {BoardsClient} from "../client/boards-client";

export class WsService {
    private logger: Logger;
    private ssmClient: SSMClient;
    private sqsClient: SQSClient;
    private boardsClient: BoardsClient;

    constructor(private readonly wsClient: WsClient, boardsClient: BoardsClient) {
        this.logger = new Logger({serviceName: this.constructor.name});
        this.ssmClient = new SSMClient({});
        this.sqsClient = new SQSClient({});
        this.boardsClient = boardsClient;
    }

    async connect(boardId: string, connectionId: string, name: string = "Anonymous") {
        this.logger.info(`Connecting ${connectionId} (${name}) to board ${boardId}`)
        await this.wsClient.storeConnection(boardId, connectionId, name)
        await this.broadcastUserJoined(boardId, name)
        const currentRoute = await this.boardsClient.getRoute(boardId)
        if (currentRoute) {
            await this.broadcastSetRoute(boardId, currentRoute.routeId, currentRoute.setBy)
        }
    }

    async disconnect(connectionId: string) {
        const originalConnections = await this.wsClient.getConnectionForClient(connectionId)
        await this.wsClient.removeConnections(connectionId)
        await this.broadcastUserDisconnected(originalConnections)
        for (const originalConnection of originalConnections) {
            const connections = await this.wsClient.getConnections(originalConnection.boardId)
            if (connections.length === 0) {
                await this.boardsClient.unsetRoute(originalConnection.boardId)
            }
        }
    }

    private async getWsApiEndpoint(): Promise<string> {
        const paramName = process.env["WS_API_ENDPOINT_PARAM_NAME"];
        if (!paramName) {
            throw new Error("WS_API_ENDPOINT_PARAM_NAME environment variable is not set");
        }

        const command = new GetParameterCommand({
            Name: paramName,
            WithDecryption: true
        });

        const response = await this.ssmClient.send(command);
        if (!response.Parameter?.Value) {
            throw new Error(`Parameter ${paramName} not found in Parameter Store`);
        }

        return response.Parameter.Value;
    }

    async broadcast(boardId: string, message: string) {
        const connections = await this.wsClient.getConnections(boardId)
        console.log("Connections: ", connections.length)
        const wsEndpoint = await this.getWsApiEndpoint();
        const endpoint = 'https://' + wsEndpoint.split("://")[1].split("/")[0] + '/' + process.env["WS_STAGE"]
        console.log("Endpoint: ", endpoint)

        const callbackAPI = new ApiGatewayManagementApiClient({
            apiVersion: '2018-11-29',
            endpoint: endpoint,
        });
        const gone: Record<string, string>[] = []
        const sendMessages = connections.map(async (connection) => {
            try {
                console.log(`Sending message ${message} to ${connection.connectionId}`);
                await callbackAPI.send(new PostToConnectionCommand(
                    { ConnectionId: connection.connectionId, Data: message, }
                ));
            } catch (e) {
                if (e instanceof GoneException || (e instanceof ApiGatewayManagementApiServiceException && e.$metadata.httpStatusCode === 410)) {
                    gone.push(connection)
                } else {
                    console.log(e);
                }
            }
        });
        await Promise.all(sendMessages)

        for (const connection of gone) {
            this.logger.info(`Clean up stale connection ${connection.connectionId} (${connection.name})`)
            await this.wsClient.removeConnections(connection.connectionId)
        }
        if (gone.length > 0) {
            await this.broadcastUserDisconnected(gone.map(connection => ({...connection, boardId})))
        }
    }

    async queueBroadcast(boardId: string, message: string) {
        const queueUrl = process.env["BROADCAST_QUEUE_NAME"];
        if (!queueUrl) {
            throw new Error("BROADCAST_QUEUE_NAME environment variable is not set");
        }

        const command = new SendMessageCommand({
            QueueUrl: queueUrl,
            MessageBody: JSON.stringify({
                boardId: boardId,
                message: message
            })
        });

        await this.sqsClient.send(command);
        this.logger.info(`Message queued for broadcast to board ${boardId}`);
    }

    async broadcastSetRoute(boardId: string, routeId: string, setBy: string = "Anonymous") {
        const message = JSON.stringify({
            action: 'ROUTE_SET',
            routeId: routeId,
            setBy: setBy,
        })
        await this.queueBroadcast(boardId, message)
    }

    async broadcastUserJoined(boardId: string, name: string = "Anonymous") {
        const connections = await this.wsClient.getConnections(boardId)
        const message = JSON.stringify({
            action: 'USER_JOINED',
            name: name,
            users: connections.map(connection => connection.name)
        })
        await this.queueBroadcast(boardId, message)
    }

    async broadcastUserDisconnected(originalConnections: Record<string, string>[]) {
        for (const originalConnection of originalConnections) {
            const boardConnections = await this.wsClient.getConnections(originalConnection.boardId)
            const message = JSON.stringify({
                action: 'USER_DISCONNECTED',
                name: originalConnection.name,
                users: boardConnections.map(connection => connection.name)
            })
            await this.queueBroadcast(originalConnection.boardId, message)
        }
    }
}
