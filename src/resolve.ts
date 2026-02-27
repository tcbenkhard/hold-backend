import {ApiGatewayHandler} from "./util/util";
import {z} from "zod";
import {APIGatewayProxyEvent, Context} from "aws-lambda";
import {BoardService} from "./service/board-service";
import {BoardsClient} from "./client/boards-client";
import {DynamoDB} from "aws-sdk";

const ResolveRequestSchema = z.object({
    bleId: z.string().nonempty(),
})
type ResolveRequest = z.infer<typeof ResolveRequestSchema>
class ResolveHandler extends ApiGatewayHandler<ResolveRequest> {

    constructor(private readonly service: BoardService) {
        super(ResolveRequestSchema);
    }

    async handleRequest(request: ResolveRequest, event: APIGatewayProxyEvent) {
        return await this.service.resolve(request.bleId)
    }
}

const dynamoClient = new DynamoDB.DocumentClient()
const client = new BoardsClient(dynamoClient)
const service = new BoardService(client)
const resolveHandlerInstance = new ResolveHandler(service)

export const handler =
    (event: APIGatewayProxyEvent, context: Context) => resolveHandlerInstance.handle(event, context)