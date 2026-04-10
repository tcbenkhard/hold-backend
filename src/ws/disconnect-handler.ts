import {DynamoDB} from "aws-sdk";
import {WsClient} from "../client/ws-client";
import {WsService} from "../service/ws-service";
import {BoardsClient} from "../client/boards-client";

export const handler = async (event: any) => {
    const dynamoClient = new DynamoDB.DocumentClient()
    const wsClient = new WsClient(dynamoClient)
    const boardsClient = new BoardsClient(dynamoClient)
    const wsService = new WsService(wsClient, boardsClient)
    await wsService.disconnect(event.requestContext.connectionId)
    return { statusCode: 200 }
}