import {DynamoDB} from "aws-sdk";
import {WsClient} from "../client/ws-client";
import {WsService} from "../service/ws-service";
import {BoardsClient} from "../client/boards-client";

export const handler = async (event: any) => {
    const dynamoClient = new DynamoDB.DocumentClient()
    const wsClient = new WsClient(dynamoClient)
    const boardsClient = new BoardsClient(dynamoClient)
    const wsService = new WsService(wsClient, boardsClient)

    console.log(event)

    const boardId = event.queryStringParameters?.boardId
    const name = event.queryStringParameters?.name
    if (!boardId) {
        return { statusCode: 400 }
    }
    await wsService.connect(boardId, event.requestContext.connectionId, name)
    return { statusCode: 200 }
}