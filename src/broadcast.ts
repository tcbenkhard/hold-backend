import {Context, SQSEvent} from "aws-lambda";
import {DynamoDB} from "aws-sdk";
import {WsClient} from "./client/ws-client";
import {WsService} from "./service/ws-service";

export const handler = (event: SQSEvent, context: Context) => {
    const dynamoClient = new DynamoDB.DocumentClient()
    const wsClient = new WsClient(dynamoClient)
    const wsService = new WsService(wsClient)

    for (const record of event.Records) {
        const message = JSON.parse(record.body);
        wsService.broadcast(message.boardId, message.message)
    }
}