import {ApiGatewayHandler} from '../src/util/util';
import {z} from 'zod/v3';
import {APIGatewayProxyEvent, Context} from 'aws-lambda';
import {ApiError, ValidationError} from '../src/util/errors';

// Mock Logger
jest.mock('@aws-lambda-powertools/logger', () => ({
    Logger: jest.fn().mockImplementation(() => ({
        info: jest.fn(),
        error: jest.fn(),
    })),
}));

// Test schema
const testSchema = z.object({
    body: z.string().transform((str) => JSON.parse(str)),
    headers: z.record(z.string()).optional(),
});

type TestSchema = z.infer<typeof testSchema>;

// Concrete implementation for testing
class TestHandler extends ApiGatewayHandler<typeof testSchema> {
    async handleRequest(request: TestSchema): Promise<any> {
        return { success: true, data: request };
    }
}

// Helper to create mock API Gateway event
function createMockEvent(overrides: Partial<APIGatewayProxyEvent> = {}): APIGatewayProxyEvent {
    return {
        body: null,
        headers: {},
        multiValueHeaders: {},
        httpMethod: 'GET',
        isBase64Encoded: false,
        path: '/test',
        pathParameters: null,
        queryStringParameters: null,
        multiValueQueryStringParameters: null,
        stageVariables: null,
        requestContext: {
            accountId: '123456789012',
            apiId: 'test-api',
            protocol: 'HTTP/1.1',
            httpMethod: 'GET',
            path: '/test',
            stage: 'test',
            requestId: 'test-request-id',
            requestTime: '01/Jan/2026:00:00:00 +0000',
            requestTimeEpoch: 1735689600000,
            identity: {
                cognitoIdentityPoolId: null,
                accountId: null,
                cognitoIdentityId: null,
                caller: null,
                sourceIp: '127.0.0.1',
                principalOrgId: null,
                accessKey: null,
                cognitoAuthenticationType: null,
                cognitoAuthenticationProvider: null,
                userArn: null,
                userAgent: 'test-agent',
                user: null,
                apiKey: null,
                apiKeyId: null,
                clientCert: null,
            },
            authorizer: null,
            resourceId: 'test-resource',
            resourcePath: '/test',
        },
        resource: '/test',
        ...overrides,
    };
}

// Mock context
const mockContext: Context = {
    callbackWaitsForEmptyEventLoop: false,
    functionName: 'test-function',
    functionVersion: '1',
    invokedFunctionArn: 'arn:aws:lambda:us-east-1:123456789012:function:test-function',
    memoryLimitInMB: '128',
    awsRequestId: 'test-request-id',
    logGroupName: '/aws/lambda/test-function',
    logStreamName: '2026/01/01/[$LATEST]test',
    getRemainingTimeInMillis: () => 30000,
    done: () => {},
    fail: () => {},
    succeed: () => {},
};

describe('ApiGatewayHandler', () => {
    describe('parseEvent', () => {
        const handler = new TestHandler(testSchema);

        it('should successfully parse valid event', async () => {
            const event = createMockEvent({
                body: '{"test": "data"}',
            });

            const result = await handler.parseEvent(event);
            expect(result.body).toEqual({ test: 'data' });
        });

        it('should throw ApiError on Zod validation failure', async () => {
            const event = createMockEvent({
                body: 'invalid json',
            });

            await expect(handler.parseEvent(event)).rejects.toThrow(ApiError);
        });

        it('should throw ApiError on unexpected parsing errors', async () => {
            const schemaWithError = z.object({}).transform(() => {
                throw new Error('Unexpected error');
            });
            const handlerWithError = new class extends ApiGatewayHandler<typeof schemaWithError> {
                constructor() {
                    super(schemaWithError);
                }
                async handleRequest(): Promise<any> {
                    return {};
                }
            }();
            const event = createMockEvent();

            await expect(handlerWithError.parseEvent(event)).rejects.toThrow(ApiError);
        });
    });

    describe('handler', () => {
        it('should return 200 with JSON body on success', async () => {
            class TestHandler extends ApiGatewayHandler<typeof testSchema> {
                async handleRequest(request: TestSchema): Promise<any> {
                    return { success: true, data: request };
                }
            }
            const event = createMockEvent({
                body: '{"test": "data"}',
            });
            const handler = new TestHandler(testSchema);
            const result = await handler.handle(event, mockContext);

            expect(result.statusCode).toBe(200);
            expect(JSON.parse(result.body)).toEqual({
                success: true,
                data: {
                    body: { test: 'data' },
                    headers: {},
                },
            });
        });

        it('should return custom status code on success when specified', async () => {
            const handler = new TestHandler(testSchema, 201);
            const event = createMockEvent({
                body: '{"test": "data"}',
            });

            const result = await handler.handle(event, mockContext);

            expect(result.statusCode).toBe(201);
        });

        it('should return ApiError status and message for client errors (< 500)', async () => {
            const handler = new TestHandler(testSchema);
            const event = createMockEvent({
                body: 'invalid json',
            });

            const result = await handler.handle(event, mockContext);

            expect(result.statusCode).toBe(400);
            const body = JSON.parse(result.body);
            expect(body.statusCode).toBe(400);
            expect(body.message).toBeDefined();
        });

        it('should return 500 with generic message for server errors', async () => {
            class ErrorHandler extends ApiGatewayHandler<typeof testSchema> {
                async handleRequest(): Promise<any> {
                    throw ApiError.serverError('Internal error');
                }
            }

            const handler = new ErrorHandler(testSchema);
            const event = createMockEvent({
                body: '{"test": "data"}',
            });

            const result = await handler.handle(event, mockContext);

            expect(result.statusCode).toBe(500);
            expect(JSON.parse(result.body)).toEqual({
                statusCode: 500,
                message: 'An unexpected error occurred.',
            });
        });

        it('should return 500 for unexpected errors', async () => {
            class ErrorHandler extends ApiGatewayHandler<typeof testSchema> {
                async handleRequest(): Promise<any> {
                    throw new Error('Unexpected error');
                }
            }

            const handler = new ErrorHandler(testSchema);
            const event = createMockEvent({
                body: '{"test": "data"}',
            });

            const result = await handler.handle(event, mockContext);

            expect(result.statusCode).toBe(500);
            expect(JSON.parse(result.body)).toEqual({
                statusCode: 500,
                message: 'An unexpected error occurred.',
            });
        });

        it('should return custom ApiError status for non-500 errors', async () => {
            class NotFoundHandler extends ApiGatewayHandler<typeof testSchema> {
                async handleRequest(): Promise<any> {
                    throw new ApiError('Resource not found', 404);
                }
            }

            const handler = new NotFoundHandler(testSchema);
            const event = createMockEvent({
                body: '{"test": "data"}',
            });

            const result = await handler.handle(event, mockContext);

            expect(result.statusCode).toBe(404);
            const body = JSON.parse(result.body);
            expect(body.statusCode).toBe(404);
            expect(body.message).toBe('Resource not found');
        });
    });

    describe('constructor', () => {
        it('should use default status code 200 when not specified', async () => {
            const handler = new TestHandler(testSchema);
            const event = createMockEvent({
                body: '{"test": "data"}',
            });

            const result = await handler.handle(event, mockContext);
            expect(result.statusCode).toBe(200);
        });

        it('should use custom status code when specified', async () => {
            const handler = new TestHandler(testSchema, 201);
            const event = createMockEvent({
                body: '{"test": "data"}',
            });

            const result = await handler.handle(event, mockContext);
            expect(result.statusCode).toBe(201);
        });
    });
});
