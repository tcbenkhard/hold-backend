import {DynamoDB} from "aws-sdk";
import {WsClient} from "../client/ws-client";
import {WsService} from "../service/ws-service";

export const handler = async (event: any) => {
    const dynamoClient = new DynamoDB.DocumentClient()
    const wsClient = new WsClient(dynamoClient)
    const wsService = new WsService(wsClient)

    console.log(event)

    const boardId = event.queryStringParameters?.boardId
    const name = event.queryStringParameters?.name
    if (!boardId) {
        return { statusCode: 400 }
    }
    await wsService.connect(boardId, event.requestContext.connectionId, name)
    return { statusCode: 200 }
}