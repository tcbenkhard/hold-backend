import {ApiGatewayHandler} from "./util/util";
import {z} from "zod";
import {APIGatewayProxyEvent, Context} from "aws-lambda";
import {BoardService} from "./service/board-service";
import {BoardsClient} from "./client/boards-client";
import {DynamoDB} from "aws-sdk";

const BaseBoardRequestSchema = z.object({
    bleId: z.string().nonempty(),
    displayName: z.string().nonempty(),
    description: z.string().optional(),
})

const MoonboardCreateRequestSchema = BaseBoardRequestSchema.extend({
    brand: z.literal('MoonBoard'),
    angle: z.number().min(0).max(360),
    holdset: z.string().nonempty(),
})

export const CreateBoardRequestSchema = z.discriminatedUnion("brand", [
    MoonboardCreateRequestSchema,
]);

export type CreateBoardRequest = z.infer<typeof CreateBoardRequestSchema>

export class CreateBoardHandler extends ApiGatewayHandler<CreateBoardRequest> {

    constructor(private readonly service: BoardService) {
        super(CreateBoardRequestSchema, 201);
    }

    async handleRequest(request: CreateBoardRequest, event: APIGatewayProxyEvent) {
        return this.service.createBoard(request)
    }
}

const dynamoClient = new DynamoDB.DocumentClient()
const client = new BoardsClient(dynamoClient)
const service = new BoardService(client)
const createBoardHandlerInstance = new CreateBoardHandler(service)

export const handler =
    (event: APIGatewayProxyEvent, context: Context) => createBoardHandlerInstance.handle(event, context)