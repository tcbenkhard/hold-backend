import {Context, SQSEvent} from "aws-lambda";
import {DynamoDB} from "aws-sdk";
import {WsClient} from "./client/ws-client";
import {WsService} from "./service/ws-service";
import {BoardsClient} from "./client/boards-client";

export const handler = async (event: SQSEvent, context: Context) => {
    const dynamoClient = new DynamoDB.DocumentClient()
    const wsClient = new WsClient(dynamoClient)
    const boardsClient = new BoardsClient(dynamoClient)
    const wsService = new WsService(wsClient, boardsClient)

    for (const record of event.Records) {
        const recordBody = JSON.parse(record.body);
        await wsService.broadcast(recordBody.boardId, recordBody.message)
    }
}