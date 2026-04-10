import {CreateBoardHandler} from "../src/create-board";
import {APIGatewayProxyEvent, Context} from "aws-lambda";
import {mockBoardService} from "./mocks";
import {expect, test, beforeEach, vi} from 'vitest'

const createRequest = {
    "bleId": "d969902c-b8c2-4b90-9b58-722de0d65922",
    "brand": "MoonBoard",
    "displayName": "My First Moonboard",
    "angle": 40,
    "holdset": "Masters 2019",
    "description": "This board was created through the API"
}

beforeEach(() => {
    vi.resetAllMocks()
})

test('Handler should call service', async () => {
    const handler = new CreateBoardHandler(mockBoardService)
    await handler.handle({body: JSON.stringify(createRequest)} as unknown as APIGatewayProxyEvent, {} as unknown as Context)
    expect(mockBoardService.createBoard).toHaveBeenCalledWith(createRequest)
})

test('Handler should return 400 on invalid request', async () => {
    const handler = new CreateBoardHandler(mockBoardService)
    const incorrectRequest = {...createRequest, angle: 'InvalidAngle'}
    const result = await handler.handle({body: JSON.stringify(incorrectRequest)} as unknown as APIGatewayProxyEvent, {} as unknown as Context)
    expect(result.statusCode).toBe(400)
    expect(mockBoardService.createBoard).not.toHaveBeenCalled()
})