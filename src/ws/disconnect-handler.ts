import {DynamoDB} from "aws-sdk";
import {WsClient} from "../client/ws-client";
import {WsService} from "../service/ws-service";

export const handler = async (event: any) => {
    const dynamoClient = new DynamoDB.DocumentClient()
    const wsClient = new WsClient(dynamoClient)
    const wsService = new WsService(wsClient)
    await wsService.disconnect(event.requestContext.connectionId)
    return { statusCode: 200 }
}