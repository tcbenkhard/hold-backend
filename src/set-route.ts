import {ApiGatewayHandler} from "./util/util";
import {z} from "zod";
import {APIGatewayProxyEvent, Context} from "aws-lambda";
import {BoardService} from "./service/board-service";
import {BoardsClient} from "./client/boards-client";
import {DynamoDB} from "aws-sdk";
import {WsClient} from "./client/ws-client";
import {WsService} from "./service/ws-service";

const SetRouteRequestSchema = z.object({
    boardId: z.string().nonempty(),
    routeId: z.string().nonempty(),
    setBy: z.string().optional(),
})

export type SetRouteRequest = z.infer<typeof SetRouteRequestSchema>

class SetRouteHandler extends ApiGatewayHandler<SetRouteRequest> {

    constructor(private readonly service: BoardService, private readonly wsService: WsService) {
        super(SetRouteRequestSchema, 204);
    }

    async handleRequest(request: SetRouteRequest, event: APIGatewayProxyEvent) {
        await this.service.setRoute(request)
        await this.wsService.broadcastSetRoute(request.boardId, request.routeId, request.setBy)
    }
}

const dynamoClient = new DynamoDB.DocumentClient()
const client = new BoardsClient(dynamoClient)
const wsClient = new WsClient(dynamoClient)
const service = new BoardService(client)
const wsService = new WsService(wsClient, client)
const setRouteHandlerInstance = new SetRouteHandler(service, wsService)

export const handler =
    (event: APIGatewayProxyEvent, context: Context) => setRouteHandlerInstance.handle(event, context)